"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import { signIn } from "@/auth";
import { getDb } from "@/db";
import { calendarEventChoices } from "@/db/schema";
import { CALENDAR_SCOPE_REQUEST } from "@/lib/google-scopes";
import type { ActionResult } from "@/server/action-result";
import { requireUser } from "@/server/auth-guard";
import { disconnectCalendar as forgetCalendar } from "@/server/google-tokens";
import { revalidateViews } from "@/server/revalidate";

/* ═══════════════════════════════════════════════════════════════════════════
   PREPOJENIE S GOOGLE KALENDÁROM

   Kalendár je doplnok, nie podmienka vstupu. Prihlásenie preto pýta len
   identitu a o kalendár sa človek prihlási sám, odtiaľto.
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * Pošle používateľa ku Googlu po súhlas s čítaním kalendára.
 *
 * Ide to cez ten **istý** poskytovateľ `google` ako bežné prihlásenie, len
 * s inými parametrami autorizácie — tretí argument `signIn`. Vďaka tomu sa
 * použije aj tá istá callback adresa a v Google Console netreba pridávať nič.
 *
 * `access_type: "offline"` kvôli refresh tokenu (bez neho by prístup vypršal
 * o hodinu) a `prompt: "consent"`, lebo Google refresh token pošle **iba pri
 * skutočnom súhlase** — bez toho by sa pri druhom pokuse vrátil prázdny.
 * `include_granted_scopes` udrží už udelené oprávnenia, aby sa prihlásenie
 * nezúžilo len na kalendár.
 */
export async function connectCalendar(): Promise<void> {
  await requireUser();
  await signIn(
    "google",
    { redirectTo: "/nastavenia" },
    {
      scope: CALENDAR_SCOPE_REQUEST,
      access_type: "offline",
      prompt: "consent",
      include_granted_scopes: "true",
    },
  );
}

/** Odvolá súhlas u Googlu a zabudne uložené tokeny. */
export async function disconnectCalendar(): Promise<void> {
  const user = await requireUser();
  await forgetCalendar(user.id);

  // Porady z kalendára sa kreslia na „Dnes" — bez tohto by tam ostali visieť
  // až do ďalšieho načítania.
  revalidatePath("/nastavenia");
  revalidatePath("/dnes");
}

/* ═══════════════════════════════════════════════════════════════════════════
   TÝKA SA MA?

   Pri kalendári v režime „pýtať sa" (rodinný) rozhoduješ o každej udalosti:
   idem aj ja → ráta sa do času dňa, netýka sa ma → nie. Do Google sa nič
   nezapisuje, rozhodnutie žije v appke (`calendar_event_choices`).
   ═══════════════════════════════════════════════════════════════════════════ */

/** Id udalosti v appke je `kalendár:udalosť` — bez dvojbodky to nie je ono. */
const keySchema = z.string().min(3).max(700).includes(":");

const choiceSchema = z.object({
  eventId: keySchema,
  seriesKey: keySchema.nullable(),
  /** `null` = vrátiť na „ešte nerozhodnuté". */
  mine: z.boolean().nullable(),
  /** Platí pre celú opakovanú sériu, nie len pre tento výskyt. */
  forSeries: z.boolean(),
});

export type CalendarChoiceInput = z.infer<typeof choiceSchema>;

/**
 * Uloží „týka sa ma?" pre udalosť alebo celú sériu.
 *
 * Pri sérii sa rozhodnutie o tomto výskyte zmaže — inak by ho prebilo
 * a „celá séria" by práve na udalosti, na ktorú si klikol, neplatila.
 */
export async function setCalendarEventChoice(
  input: CalendarChoiceInput,
): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = choiceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Udalosť sa nepodarilo rozpoznať." };
  const { eventId, seriesKey, mine, forSeries } = parsed.data;
  if (forSeries && seriesKey === null) {
    return { ok: false, error: "Táto udalosť sa neopakuje." };
  }

  try {
    const db = await getDb();
    const key = forSeries && seriesKey !== null ? seriesKey : eventId;
    const clear = forSeries ? [eventId, key] : [key];

    await db.transaction(async (tx) => {
      await tx
        .delete(calendarEventChoices)
        .where(
          and(eq(calendarEventChoices.userId, user.id), inArray(calendarEventChoices.key, clear)),
        );
      if (mine !== null) {
        await tx.insert(calendarEventChoices).values({ userId: user.id, key, mine });
      }
    });

    revalidateViews();
    return { ok: true };
  } catch (error) {
    console.error("[calendar] Rozhodnutie sa nepodarilo uložiť:", error);
    return { ok: false, error: "Nepodarilo sa uložiť. Skús to znova." };
  }
}
