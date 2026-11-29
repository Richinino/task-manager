import type { ReactNode } from "react";

import { signOut } from "@/auth";
import { CaptureProvider } from "@/components/capture/capture-provider";
import { FocusBar } from "@/components/focus/focus-bar";
import { FocusUi } from "@/components/focus/focus-ui";
import { FocusProvider } from "@/components/focus/focus-provider";
import { OfflineIndicator } from "@/components/pwa/offline-indicator";
import { OutboxProvider } from "@/components/pwa/outbox-provider";
import { RefreshOnReturn } from "@/components/pwa/refresh-on-return";
import { AutoCompleteSweep } from "@/components/pwa/auto-complete-sweep";
import { AppShell } from "@/components/shell/app-shell";
import { MobileNav } from "@/components/shell/mobile-nav";
import { PostponeGuardProvider } from "@/components/task/postpone-guard";
import { TaskDetailProvider } from "@/components/task/task-detail-provider";
import { AgendaDetailProvider } from "@/components/agenda/agenda-detail-provider";
import { addDays, todayIn } from "@/lib/dates";
import { requireUser } from "@/server/auth-guard";
import {
  getAreas,
  getCounts,
  getInboxTasks,
  getProjects,
  getTasksForRange,
  listContexts,
} from "@/server/queries/tasks";
import { listTags } from "@/server/queries/structure";
import { listPillars, listSkills } from "@/server/queries/learning";
import { listHabits } from "@/server/queries/habits";
import { listSubjects } from "@/server/queries/school";
import { getAgendaForPalette } from "@/server/queries/agenda";
import { getActiveFocus } from "@/server/queries/focus";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const todayIso = todayIn(user.settings.timezone);
  const [counts, activeFocus] = await Promise.all([
    getCounts(user.id, todayIso),
    // Bežiaci fokus patrí do layoutu: lišta „Teraz robíš" je na každej obrazovke.
    getActiveFocus(user.id),
  ]);

  // Zoznamy pre výbery v paneli s detailom úlohy a pre našepkávanie
  // v zachytení. Kontexty sa odvodzujú z úloh — vlastný zoznam nikdy nebol.
  const [
    areas,
    projects,
    contexts,
    tags,
    pillars,
    learningSkills,
    habitOptions,
    predmety,
  ] = await Promise.all([
    getAreas(user.id),
    getProjects(user.id),
    listContexts(user.id),
    listTags(user.id),
    listPillars(user.id),
    listSkills(user.id),
    /*
      Návyky do výberu v detaile úlohy. Okno je jediný deň a nikto z neho
      nečíta sériu — potrebné sú len názvy, takže kratšie okno by nič
      neušetrilo a `listHabits` je jediná cesta, ktorá stráži vlastníka.
    */
    listHabits(user.id, todayIso, todayIso, { todayIso }),
    listSubjects(user.id),
  ]);

  // Zásoba pre vyhľadávanie v Ctrl+K palete: naplánované okolo dneška + inbox,
  // udalosti v tom istom okne. Staršie nájde hľadanie v Archíve.
  const searchTasks = [
    ...(await getTasksForRange(user.id, addDays(todayIso, -60), addDays(todayIso, 180))),
    ...(await getInboxTasks(user.id)),
  ];
  const searchEvents = await getAgendaForPalette(
    user.id,
    addDays(todayIso, -60),
    addDays(todayIso, 180),
  );

  async function signOutAction(): Promise<void> {
    "use server";
    await signOut({ redirectTo: "/prihlasenie" });
  }

  return (
    <AppShell
      user={{ name: user.name, email: user.email }}
      counts={counts}
      signOutAction={signOutAction}
    >
      {/*
        Fronta musí obaliť zachytávanie — rýchle zachytenie aj pole v dni si
        z nej berú stav pripojenia. Preto je nad `CaptureProvider`.
      */}
      <OutboxProvider>
        <CaptureProvider
          tasks={searchTasks}
          events={searchEvents}
          weekStartsOn={user.settings.weekStartsOn}
          projectNames={projects.map((project) => project.name)}
          contexts={contexts}
          tags={tags.map((tag) => ({ name: tag.name, taskCount: tag.taskCount }))}
          autoTagRules={user.settings.autoTagRules}
          todayIso={todayIso}
        >
          {/*
            Fokus je NAD detailom úlohy: detail má vlastné „Začať fokus". Jeho
            okná (`FocusUi`) sú naopak pod detailom aj strážcom odkladov,
            lebo z nich detail otvárajú a odkladajú.
          */}
          <FocusProvider initial={activeFocus}>
          <TaskDetailProvider
            areas={areas}
            projects={projects}
            pillars={pillars.map((pillar) => ({ id: pillar.id, name: pillar.name }))}
            skills={learningSkills.map((skill) => ({
              id: skill.id,
              name: skill.name,
              pillarId: skill.pillarId,
            }))}
            habits={habitOptions.map((habit) => ({
              id: habit.id,
              title: habit.title,
            }))}
            subjects={predmety.map((s) => ({
              id: s.id,
              code: s.code,
              name: s.name,
            }))}
            todayIso={todayIso}
            postponeWarnAt={user.settings.postponeWarnAt}
            postponeBlockAt={user.settings.postponeBlockAt}
          >
            {/*
              Strážca odkladov je POD panelom detailu zámerne: jedno z jeho
              rozhodnutí („rozdeliť alebo zmenšiť") panel otvára, takže musí
              vidieť jeho kontext.
            */}
            {/*
              Detail udalosti vedľa detailu úlohy — rovnaký rám, iný obsah.
              Riadky udalostí sú na piatich obrazovkách a všetky ho otvárajú
              odtiaľto.
            */}
            <AgendaDetailProvider
              subjects={predmety.map((s) => ({ id: s.id, code: s.code, name: s.name, color: s.color }))}
              todayIso={todayIso}
            >
            <PostponeGuardProvider>
              {/*
                Pruh o pripojení patrí NAD obsah obrazovky, nie do rohu.
                Vyššie ho posadiť nevieme — čítať `OutboxProvider` musí a ten
                je až tu. Kým je pripojenie v poriadku, nekreslí sa vôbec,
                takže sa obrazovka nikam neposunie; keď zmizne sieť, obsah sa
                posunie o výšku pruhu a na počítači pribudne rolovanie. Je to
                lacnejšie než rozobrať poradie kontextov kvôli stavu, ktorý
                trvá minúty.
              */}
              <OfflineIndicator />
              {/* Zmeny z iných zariadení (fokus z telefónu) po návrate do okna. */}
              <RefreshOnReturn />
              {/* Tréning a iné „odškrtne sa samo" — keď ich čas prejde. */}
              <AutoCompleteSweep />
              <FocusBar />
              {children}
              <FocusUi todayIso={todayIso} />
            </PostponeGuardProvider>
            </AgendaDetailProvider>
          </TaskDetailProvider>
          </FocusProvider>
          {/* Lišta je vnútri `CaptureProvider`, lebo jej „+" otvára zachytenie. */}
          <MobileNav counts={counts} />
        </CaptureProvider>

      </OutboxProvider>
    </AppShell>
  );
}
