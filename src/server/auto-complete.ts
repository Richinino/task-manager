import "server-only";

import { and, eq, inArray, isNotNull, isNull, lte } from "drizzle-orm";

import type { Database } from "@/db";
import { tasks } from "@/db/schema";
import { autoCompleteMoment } from "@/lib/auto-complete";
import { todayIn } from "@/lib/dates";
import { completeTaskInTx, lockFor } from "@/server/task-write";

/**
 * Poznámka pri automatickom odškrtnutí v `task_events`.
 *
 * Podľa nej sa v histórii rozozná od ručného — a vďaka nej sa dá raz
 * spočítať, koľko tréningov sa „stalo samo" a koľko ich človek vrátil.
 */
export const AUTO_COMPLETE_NOTE = "automaticky";

/**
 * Koľko kôl najviac. Odškrtnutie opakovanej úlohy založí ďalší výskyt, a ten
 * môže byť tiež už za sebou (dobiehanie po dlhšej pauze) — vtedy ho odškrtne
 * ďalšie kolo. Strop je poistka, nie bežný stav: `catchUpOccurrence` zakladá
 * najviac jeden výskyt, ktorý je práve na rade.
 */
const MAX_KOL = 3;

/**
 * Odškrtne úlohy s `autoComplete`, ktorým už prešiel čas. Vráti, koľko ich bolo.
 *
 * Volá sa z viacerých miest — z appky po načítaní a návrate do okna, z cronu
 * pripomienok, z MCP pri pohľade na deň a z widgetu — takže je idempotentné:
 * hotová úloha sa už nevyberie a zámok na používateľa zoradí dve súbežné
 * kolá za seba, aby jednu úlohu neodškrtli dvakrát.
 *
 * Berú sa len otvorené úlohy s dňom (`todo`, `doing`). Zahodená úloha je
 * vedomé „tentoraz nebol" a čakajúca na niekoho nie je hotová len preto,
 * že prešiel čas.
 */
export async function settleAutoCompletesFor(
  db: Database,
  userId: string,
  timeZone: string,
  now: Date = new Date(),
): Promise<number> {
  const todayIso = todayIn(timeZone, now);

  return db.transaction(async (tx) => {
    await lockFor(tx, "auto-complete", userId);

    let completed = 0;
    for (let kolo = 0; kolo < MAX_KOL; kolo += 1) {
      const candidates = await tx
        .select()
        .from(tasks)
        .where(
          and(
            eq(tasks.userId, userId),
            eq(tasks.autoComplete, true),
            isNull(tasks.deletedAt),
            inArray(tasks.status, ["todo", "doing"]),
            isNotNull(tasks.plannedDate),
            lte(tasks.plannedDate, todayIso),
          ),
        );

      let vKole = 0;
      for (const task of candidates) {
        const moment = autoCompleteMoment(task, timeZone);
        if (moment === null || moment.dueAt.getTime() > now.getTime()) continue;
        await completeTaskInTx(tx, userId, task, todayIso, {
          completedAt: moment.completedAt,
          note: AUTO_COMPLETE_NOTE,
        });
        vKole += 1;
      }

      completed += vKole;
      if (vKole === 0) break;
    }
    return completed;
  });
}
