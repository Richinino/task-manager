import type { Metadata } from "next";

import { DayHeader } from "@/components/views/dnes/day-header";
import { DayProgress } from "@/components/views/dnes/day-progress";
import { DayList } from "@/components/views/dnes/day-list";
import { SchoolStrip } from "@/components/views/dnes/school-strip";
import { AreasToday } from "@/components/views/dnes/areas-today";
import { DayHabits } from "@/components/views/dnes/day-habits";
import { DayMeetings } from "@/components/views/dnes/day-meetings";
import { FamilyWeek } from "@/components/views/dnes/family-week";
import { familyReviewRange, reviewableEvents } from "@/lib/calendar-review";
import { LiveBudgetPanel } from "@/components/views/dnes/live-budget-panel";
import { DayFooter } from "@/components/views/dnes/day-footer";
import { DayRail } from "@/components/views/dnes/day-rail";
import { DayRituals } from "@/components/views/dnes/day-rituals";
import { DayPriorityCard } from "@/components/views/dnes/day-priority-card";
import { OverdueSection } from "@/components/views/dnes/overdue-section";
import { LiveTimeBudget } from "@/components/views/dnes/live-time-budget";
import { WhatNow } from "@/components/views/dnes/what-now";
import { DayAgenda, UpcomingAgenda } from "@/components/views/dnes/day-agenda";
import { RitualHost } from "@/components/rituals/ritual-host";
import { MediaSlot } from "@/components/views/dnes/mobile/media-slot";
import { MobileToday } from "@/components/views/dnes/mobile/mobile-today";
import { toTimelineInput } from "@/server/queries/day-timeline";
import {
  addDays,
  diffDays,
  minutesIn,
  parseIsoDate,
  startOfWeek,
  todayIn,
  toIsoDate,
} from "@/lib/dates";
import {
  agendaBlockingDay,
  agendaBusyMinutes,
  agendaShortTitle,
  assessmentsOnLessons,
  compareAgenda,
  isOnDay,
} from "@/lib/agenda";
import { getAgendaForRange } from "@/server/queries/agenda";
import { listHabits } from "@/server/queries/habits";
import { ritualPeriod } from "@/lib/rituals";
import { requireUser } from "@/server/auth-guard";
import {
  getActionableTasks,
  getOverdueTasks,
  getTasksForDay,
  listContexts,
} from "@/server/queries/tasks";
import { schoolBreakOn } from "@/lib/school";
import {
  getLessonsForDay,
  getSubjectTaskDays,
  listBreaks,
} from "@/server/queries/school";
import { getJournalEntry, getRitualState } from "@/server/queries/rituals";
import { getCalendarEvents, getDayEvents, meetingMinutes } from "@/server/queries/calendar";
import { getActiveFocus, getEstimateAccuracy } from "@/server/queries/focus";
import { getFocusDaySummary } from "@/server/queries/focus-stats";
import { focusDaySentence } from "@/lib/focus-summary";
import { estimateAccuracySentence } from "@/lib/focus";
import type { EveningFocus } from "@/components/rituals/evening-shutdown";

export const metadata: Metadata = {
  title: "Dnes",
};

/**
 * Karta v stĺpci obrazovky „Dnes" na počítači. Kreslí sa len vtedy, keď
 * v nej niečo je — sekcie vnútri samy vracajú `null`, keď nemajú čo ukázať.
 */
const DNES_KARTA =
  "hidden overflow-hidden rounded-lg border border-border bg-surface has-[>div>*]:block";

/**
 * Obrazovka „Dnes" — prvá vec, ktorú človek ráno vidí.
 *
 * Zhora nadol: dátum a rozpočet času → priorita dňa → čo horí (po termíne) →
 * dnešné úlohy. Poradie je zámerné: najprv záväzok, potom dlh, až potom zoznam.
 */
interface DnesPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * Zobrazovaný deň z `?den=RRRR-MM-DD`.
 *
 * Rovnaká kontrola ako v týždennom pohľade: `2026-02-31` prejde regulárnym
 * výrazom, ale po prevode tam a späť vyjde iný deň, takže sa zahodí.
 */
function readDay(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === undefined || raw === "") return null;
  const parsed = parseIsoDate(raw);
  return toIsoDate(parsed) === raw ? raw : null;
}

export default async function DnesPage({ searchParams }: DnesPageProps) {
  const user = await requireUser();
  const params = await searchParams;

  // Dnešok berieme z pásma používateľa, nie z pásma procesu — na Verceli (UTC)
  // by inak medzi polnocou a druhou v noci svietili včerajšie úlohy.
  const todayIso = todayIn(user.settings.timezone);
  const date = readDay(params["den"]) ?? todayIso;
  const isToday = date === todayIso;

  // Denné rituály zdieľajú obdobie — pre oba je to dnešok.
  const dailyPeriod = ritualPeriod("daily_shutdown", date, user.settings.weekStartsOn);

  /*
    Týždenný prehľad rodinného kalendára („Týka sa ťa?") — len v nedeľu
    a v pondelok, len pri pohľade na dnešok a len keď má niektorý kalendár
    zapnuté „pýtať sa". Inak sa Google kvôli tomu nevolá vôbec.
  */
  const reviewRange =
    isToday &&
    Object.values(user.settings.calendarPrefs).some((pref) => pref.ask === true)
      ? familyReviewRange(todayIso, user.settings.weekStartsOn)
      : null;

  const [
    planned,
    overdue,
    actionable,
    shutdown,
    morningState,
    journalToday,
    events,
    contexts,
    schoolLessons,
    schoolBreaks,
    skolskeUlohyNaDen,
    habits,
    agenda,
    familyEvents,
  ] = await Promise.all([
      getTasksForDay(user.id, date),
      /*
        `todayIso`, NIE `date`. „Po termíne" znamená „malo to byť hotové
        a nie je" — a to sa meria voči dnešku, nie voči dňu, na ktorý sa
        práve pozerám. S `date` sa pri prekliknutí na zajtrajšok zrazu celý
        dnešok tváril ako prepadnutý, hoci deň ešte ani neskončil.
      */
      getOverdueTasks(user.id, todayIso),
      // „Čo teraz?" siaha ďalej než dnešok — aj na prepadnuté a nenaplánované.
      // Práve to je jeho zmysel: keď sa dnešok minie, stále je čo robiť.
      getActionableTasks(user.id, date),
      getRitualState(user.id, "daily_shutdown", dailyPeriod),
      getRitualState(user.id, "daily_plan", dailyPeriod),
      getJournalEntry(user.id, date),
      // Kalendár je doplnok: keď nie je pripojený alebo Google zlyhá, vráti sa
      // prázdne pole a stránka sa načíta rovnako. Preto smie ísť do rovnakého
      // `Promise.all` ako všetko ostatné — nemá čo zhodiť.
      getDayEvents(user.id, user.settings, date),
      // Kontexty pre výber „kde si" v „Čo teraz?".
      listContexts(user.id),
      /*
        Hodiny sa ťahajú pre PRÁVE ZOBRAZENÝ deň, nie len pre dnešok. Rozvrh
        je fakt o tom dni — pri prezeraní zajtrajška má človek vidieť, čím mu
        bude zabratý, inak si naň naplánuje prácu na čas, keď sedí v triede.
      */
      getLessonsForDay(user.id, date),
      listBreaks(user.id),
      /*
        Na ktoré hodiny toho dňa niečo čaká — do bodky v pruhu. Rovnaký
        rozsah ako hodiny, teda zobrazený deň, nie dnešok.
      */
      getSubjectTaskDays(user.id, date, date),
      /*
        Návyky sa ťahajú len pre dnešok — na iný deň sa v prehľade nekreslia
        a odškrtávať návyk spätne v prehľade dňa je pomýlené.
      */
      isToday
        ? listHabits(
            user.id,
            startOfWeek(todayIso, user.settings.weekStartsOn),
            todayIso,
            {
              weekStartsOn: user.settings.weekStartsOn,
              todayIso,
              timeZone: user.settings.timezone,
            },
          )
        : Promise.resolve([]),
      /*
        Udalosti zobrazeného dňa a dvoch týždňov po ňom — do „Udalostí dňa"
        a „Blíži sa". Jeden dotaz na obe; delia sa až tu.
      */
      getAgendaForRange(user.id, date, addDays(date, 14)),
      reviewRange === null
        ? Promise.resolve([])
        : getCalendarEvents(user.id, user.settings, reviewRange.from, reviewRange.to).then(
            reviewableEvents,
          ),
    ]);

  // Zahodené úlohy do dnešného záväzku nepatria — v zozname by sa tvárili
  // ako nesplnené a kazili by aj počty.
  const dayTasks = planned.filter((task) => task.status !== "dropped");

  /*
    Prepadnuté sa merajú voči dnešku, takže pri prezeraní minulého dňa by sa
    tie isté úlohy objavili dvakrát — raz v dni, raz medzi prepadnutými.
    Sekcia „po termíne" má hovoriť o tom, čo NIE JE na obrazovke.
  */
  const naObrazovke = new Set(planned.map((task) => task.id));
  const overdueOffScreen = overdue.filter((task) => !naObrazovke.has(task.id));
  const openTasks = dayTasks.filter((task) => task.status !== "done");
  const doneCount = dayTasks.length - openTasks.length;

  const frog = dayTasks.find((task) => task.isFrog) ?? null;

  /*
    Rozpočet počíta len to, čo ešte treba spraviť — hotové už čas nezaberie.

    Celodenná úloha nezaberá svoj odhad, ale celé okno dňa. To je celý jej
    zmysel: nehovorí „trvá dlho", ale „tento deň je zabraný", takže po nej
    nesmie v rozpočte ostať voľné miesto na ďalšie plánovanie.
  */
  const oknoDna = Math.max(0, (user.settings.dayEndHour - user.settings.dayStartHour) * 60);
  const jeCelodenny = openTasks.some((task) => task.allDay);
  const plannedMin = openTasks.reduce(
    (sum, task) => sum + (task.allDay ? oknoDna : (task.estimateMin ?? 0)),
    0,
  );
  const withoutEstimate = openTasks.filter((task) => task.estimateMin === null).length;
  const availableMin = oknoDna;
  // Minúty porád idú do rozpočtu surové, hodiny dňa sa o ne neskracujú tu:
  // odpočet si robí `TimeBudget` sám, aby vedel ukázať aj to, koľko z dňa
  // porady zjedli. Celodenné udalosti sa do súčtu nerátajú.
  /*
    Udalosti dňa uberajú z času rovnako ako porady: zubár o 16:30 je pol
    hodina, ktorá na prácu neostane. Písomka na hodine sa neráta — je už
    v škole (`agendaBusyMinutes`).
  */
  const agendaDay = agenda.filter((item) => isOnDay(item, date)).sort(compareAgenda);
  const agendaUpcoming = agenda
    .filter((item) => item.date > date && diffDays(date, item.date) <= 14)
    .sort(compareAgenda);
  const eventMin = agendaBusyMinutes(agendaDay, date);
  /* Výlet či sústredenie zaberá celý deň — rozpočet sa vtedy neráta, len oznámi prečo. */
  const blokujuca = agendaBlockingDay(agendaDay, date)?.title ?? null;
  const meetingMin = meetingMinutes(events) + eventMin;
  /* Písomky a skúšania dňa podľa hodiny — do značky v školskom pruhu. */
  const agendaNaHodine = new Map(
    [...assessmentsOnLessons(agendaDay, schoolLessons)].map(([id, item]) => [id, agendaShortTitle(item, null)]),
  );

  /*
    Podklad pre rozpočet: hodiny dňa a čas zo servera.

    Vo voľne sa škola neráta vôbec — v ten deň sa nič z toho nedeje, takže by
    rozpočet ubral čas, ktorý máš celý k dispozícii.
  */
  const volnoDna = schoolBreakOn(date, schoolBreaks);
  const hodinyPreRozpocet = volnoDna !== null
    ? []
    : schoolLessons.map((lesson) => ({
        date: lesson.date,
        startTime: lesson.startTime,
        endTime: lesson.endTime,
        cancelled: lesson.cancelled,
      }));
  const nowMin = minutesIn(user.settings.timezone);

  /*
    Fokus vo večernom rituáli — len pre dnešok, rituál sa inde nespúšťa.
    Počíta sa mimo hlavného `Promise.all`, aby zlyhanie štatistiky nezhodilo
    celú obrazovku: veta o fokuse je doplnok, nie podklad dňa.
  */
  const eveningFocus: EveningFocus = { active: null, summary: null, accuracy: null };
  if (isToday) {
    try {
      const from = addDays(todayIso, -29);
      const [active, daySummary, accuracy] = await Promise.all([
        getActiveFocus(user.id),
        getFocusDaySummary(user.id, todayIso, user.settings.timezone),
        getEstimateAccuracy(user.id, from, todayIso, user.settings.timezone),
      ]);
      if (active) {
        eveningFocus.active = {
          taskId: active.taskId,
          title: active.task.title,
          spentMin: active.spentMin,
          plannedToday: active.task.plannedDate === todayIso,
        };
      }
      eveningFocus.summary = focusDaySentence(daySummary);
      if (accuracy) {
        eveningFocus.accuracy = {
          sentence: estimateAccuracySentence(accuracy),
          tasks: accuracy.tasks,
        };
      }
    } catch (error) {
      console.error("[dnes] fokus pre večerný rituál sa nepodarilo načítať", error);
    }
  }

  const showFrogCard = frog !== null || openTasks.length > 0;

  // Priorita dňa má na obrazovke jedno miesto — kartu nad zoznamom. V zozname
  // sa už neopakuje: dva riadky tej istej úlohy majú každý vlastný optimistický
  // stav, takže po odškrtnutí chvíľu svietia s opačným stavom. Do počtov
  // v hlavičke ani do rozpočtu času to nesiaha — tie stoja na
  // `dayTasks`/`openTasks`. Zo zoznamu ju vyberáme len vtedy, keď je karta
  // naozaj vykreslená, aby nemohla vypadnúť z oboch miest naraz.
  /*
    Lišta sa kreslí VŽDY (od `lg`), lebo rozpočet času aj rituály platia
    každý deň. Bola tu podmienka `events.length > 0 || …area !== null` —
    z čias, keď v lište boli len porady a oblasti a prázdna by zabrala
    svojich 280 px nadarmo. Odkedy do nej pribudol rozpočet a rituály,
    tá podmienka lištu skrývala aj vtedy, keď mala čo ukázať.
  */

  const frogInCard = showFrogCard && frog !== null;
  const listTasks = frogInCard
    ? dayTasks.filter((task) => task.id !== frog.id)
    : dayTasks;

  /*
    Akcie patria len dnešku. „Čo teraz?" je otázka o TERAZ a rituál je
    záväzok na dnešný deň — pri prezeraní včerajška by oboje ponúkalo
    rozhodnutia o čase, ktorý už prešiel. Rituál by sa navyše otvoril sám.
    Kreslí sa len raz, na šírke, ktorá je práve vidieť (viď `MediaSlot`).
  */
  const actionNode = isToday ? (
    <>
      <WhatNow
        tasks={actionable}
        todayIso={todayIso}
        contexts={contexts.map((item) => item.name)}
        places={user.settings.places}
      />
      <RitualHost
        period={dailyPeriod}
        dayStartHour={user.settings.dayStartHour}
        morningRitualAt={user.settings.morningRitualAt}
        eveningRitualAt={user.settings.eveningRitualAt}
        morning={{
          completed: morningState.completed,
          ...(morningState.review
            ? {
                initialPayload: morningState.review.payload as Record<
                  string,
                  unknown
                >,
              }
            : {}),
          overdue: overdueOffScreen,
          // Priorita dňa sa viaže na `plannedDate`, takže kandidáti musia
          // byť dnešné nevybavené úlohy — inak by sa označila úloha,
          // ktorá na obrazovke „Dnes" nikde nesvieti.
          candidates: openTasks,
          plannedMin,
          availableMin,
          // Rituál dostáva porady tiež — rozpočet aj rozsudok v ňom
          // musia stáť na tom istom dni ako pruh nad zoznamom.
          meetingMin,
          withoutEstimate,
          postponeWarnAt: user.settings.postponeWarnAt,
          postponeBlockAt: user.settings.postponeBlockAt,
        }}
        completed={shutdown.completed}
        {...(shutdown.review
          ? { initialPayload: shutdown.review.payload as Record<string, unknown> }
          : {})}
        {...(journalToday
          ? { initialJournal: { body: journalToday.body, mood: journalToday.mood } }
          : {})}
        tasks={dayTasks}
        todayIso={todayIso}
        focus={eveningFocus}
        timeZone={user.settings.timezone}
        dayEndHour={user.settings.dayEndHour}
        autoOpen={user.settings.ritualAutoOpen}
      />
    </>
  ) : null;

  /*
    Telefón: jedna karta, pravítko dňa a zoznam. Časová os sa skladá z údajov,
    ktoré stránka už má — Google ani databáza sa nevolajú druhýkrát.
  */
  const timeline = toTimelineInput({
    dateIso: date,
    dayStartHour: user.settings.dayStartHour,
    dayEndHour: user.settings.dayEndHour,
    lessons: schoolLessons,
    breaks: schoolBreaks,
    events,
    agenda,
    planned,
  });
  const mobileLessons = volnoDna !== null
    ? []
    : schoolLessons.map((lesson) => ({
        startTime: lesson.startTime,
        endTime: lesson.endTime,
        subjectCode: lesson.subjectCode,
        room: lesson.room,
        cancelled: lesson.cancelled,
      }));

  return (
    <>
    <div className="md:hidden">
      <MobileToday
        key={date}
        date={date}
        todayIso={todayIso}
        timeZone={user.settings.timezone}
        nowMin={nowMin}
        timeline={timeline}
        lessons={mobileLessons}
        openTasks={openTasks}
        doneTasks={dayTasks.filter((task) => task.status === "done")}
        overdueTasks={isToday ? overdueOffScreen : []}
        action={<MediaSlot on="phone">{actionNode}</MediaSlot>}
        agenda={
          <>
            <FamilyWeek events={familyEvents} todayIso={todayIso} />
            <DayAgenda items={agendaDay} todayIso={todayIso} />
            <UpcomingAgenda items={agendaUpcoming} todayIso={todayIso} />
          </>
        }
      />
    </div>
    {/*
      Smer A („Terminál, vyladený"): stĺpec má vzduch okolo seba a skladá sa
      z kariet — hlavička s veľkým dátumom, priebeh dňa, priorita a jeden
      orámovaný zoznam. Pravá lišta stojí vedľa a siaha cez celú výšku okna.
    */}
    <div className="hidden w-full items-stretch md:flex">
      <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-6 px-6 pb-8 pt-7 lg:px-8 xl:px-10">
      <DayHeader
        date={date}
        todayIso={todayIso}
        doneCount={doneCount}
        totalCount={dayTasks.length}
        plannedMin={plannedMin}
        /*
          Rozpočet je v návrhu na telefóne v hlavičke a na počítači v pravej
          lište. Od `lg:` sa tu preto skrýva — kreslí sa raz na každej šírke.
        */
        budget={
          <LiveTimeBudget
            plannedMin={plannedMin}
            allDay={jeCelodenny}
            blockedBy={blokujuca}
            dateIso={date}
            todayIso={todayIso}
            timeZone={user.settings.timezone}
            dayStartHour={user.settings.dayStartHour}
            dayEndHour={user.settings.dayEndHour}
            withoutEstimate={withoutEstimate}
            meetingMin={meetingMin}
            eventMin={eventMin}
            lessons={hodinyPreRozpocet}
            nowMin={nowMin}
          />
        }
        action={isToday ? <MediaSlot on="desktop">{actionNode}</MediaSlot> : null}
      />

      {/*
        Hlavný stĺpec nesie to, čo sa odškrtáva; pravá lišta to, na čo sa pri
        rozhodovaní pozeráš. Pod `lg` sa lišta nekreslí vôbec — podrobnosti
        v `DayRail`.
      */}
          {/*
            Priebeh dňa: celý deň na jeden pohľad, s čiarou „teraz". Pod
            hlavičkou, lebo odpovedá na prvú otázku pri pohľade na zoznam —
            zmestí sa to ešte?
          */}
          <DayProgress
            timeline={timeline}
            nowMin={nowMin}
            timeZone={user.settings.timezone}
            isToday={isToday}
          />

          {/*
            Porady sedia nad prioritou dňa: najprv čím je deň obsadený, až
            potom čo s tým zvyškom. Od `lg` ich prevezme pravá lišta, preto sú
            tu skryté. Je to ten istý komponent dvakrát v strome, ale kreslí
            iba značky a bez stavu — lacnejšie než ho na telefóne stratiť.
          */}
          <div className="empty:hidden lg:hidden">
            <DayMeetings events={events} />
          </div>

          {/* Nedeľa a pondelok: čo z rodinného kalendára sa ťa týka. */}
          <FamilyWeek events={familyEvents} todayIso={todayIso} />

          {showFrogCard ? (
            <DayPriorityCard
              frog={frog}
              candidates={openTasks}
              todayIso={todayIso}
              postponeWarnAt={user.settings.postponeWarnAt}
              postponeBlockAt={user.settings.postponeBlockAt}
            />
          ) : null}

          {/*
            Udalosti dňa hneď pod prioritou: čím je deň pevne daný. Nad
            školou, lebo písomka je dôvod, prečo sa na ten pruh pozeráš.
          */}
          {/*
            Udalosti dňa a škola v jednej karte — obe hovoria, čím je deň
            pevne daný. Keď nie je ani jedno, karta sa nekreslí vôbec
            (`has-[>div>*]`). Vnútorné `-mb-px` schová spodnú linku poslednej
            sekcie pod rám karty, aby nebola dvojitá.
          */}
          <div className={DNES_KARTA}>
          <div className="-mb-px">
          <DayAgenda items={agendaDay} todayIso={todayIso} />

          {/*
            Škola sedí MEDZI prioritou dňa a naplánovanými úlohami. Nie hore:
            priorita dňa ostáva prvá vec, ktorú človek ráno vidí, a rozvrh je
            kontext k nej — „toto chcem spraviť a takto mám zabratý deň".
          */}
          <SchoolStrip
            lessons={schoolLessons.map((lesson) => ({
              id: lesson.id,
              date: lesson.date,
              period: lesson.period,
              startTime: lesson.startTime,
              endTime: lesson.endTime,
              subjectCode: lesson.subjectCode,
              subjectName: lesson.subjectName,
              subjectColor: lesson.subjectColor,
              room: lesson.room,
              cancelled: lesson.cancelled,
              /* Poznámka, úloha aj písomka — tak ako v mriežke rozvrhu. */
              hasNote:
                lesson.note !== null ||
                lesson.subjectNote !== null ||
                skolskeUlohyNaDen.has(`${lesson.date}|${lesson.subjectId}`),
              agendaLabel: agendaNaHodine.get(lesson.id) ?? null,
            }))}
            /*
              SKUTOČNÝ dnešok, nie zobrazený deň. Stav hodiny sa odvodzuje
              z času, takže s `date` by sa pri prezeraní zajtrajška všetky
              hodiny tvárili ako odškrtnuté — deň by sa rovnal dnešku a večerná
              hodina by prebila každý čas. Je to tá istá pasca ako pri
              prepadnutých úlohách.
            */
            breakLabel={volnoDna?.label ?? null}
            todayIso={todayIso}
            nowMin={nowMin}
            timeZone={user.settings.timezone}
          />
          </div>
          </div>

          {/*
            Jeden orámovaný zoznam: po termíne, blíži sa a naplánované.
            V návrhu je to jedna tabuľka so sekciami, nie tri samostatné bloky.
          */}
          <div className={DNES_KARTA}>
          <div className="-mb-px">

          {/*
            Prepadnuté patria LEN k dnešku.

            Merajú sa voči dnešku, takže pri prezeraní zajtrajška by hore
            v stĺpci ostali visieť dnešné a staršie úlohy — človek prepne deň
            a vľavo mu naďalej svieti dnešok. Zajtrajšok je navyše plánovacia
            obrazovka: čo je po termíne, sa tam vybaviť nedá, len to zaberá
            miesto rozhodnutiu o zajtrajšku.
          */}
          {isToday ? (
            <OverdueSection
              tasks={overdueOffScreen}
              todayIso={todayIso}
              postponeWarnAt={user.settings.postponeWarnAt}
              postponeBlockAt={user.settings.postponeBlockAt}
            />
          ) : null}

          {/*
            Blíži sa — pred zoznamom úloh, lebo z neho sa rozhoduje, čo do
            dnešného zoznamu ešte pribudne (príprava na písomku o štyri dni).
          */}
          <UpcomingAgenda items={agendaUpcoming} todayIso={todayIso} />

          <DayList
            tasks={listTasks}
            frogInCard={frogInCard}
            openCount={openTasks.length}
            wipLimit={user.settings.wipLimit}
            todayIso={todayIso}
            postponeWarnAt={user.settings.postponeWarnAt}
            postponeBlockAt={user.settings.postponeBlockAt}
          />
          </div>
          </div>
        </div>

        {/* Stavový riadok na spodku stĺpca — v návrhu posledných 34 px. */}
        <DayFooter
          openCount={openTasks.length}
          doneCount={doneCount}
          overdueCount={isToday ? overdueOffScreen.length : 0}
        />
      </div>

      <div className="hidden lg:block">
          <DayRail
            budget={
              <LiveBudgetPanel
                tasks={dayTasks}
                plannedMin={plannedMin}
                allDay={jeCelodenny}
                blockedBy={blokujuca}
                dateIso={date}
                todayIso={todayIso}
                timeZone={user.settings.timezone}
                meetingMin={meetingMin}
                eventMin={eventMin}
                lessons={hodinyPreRozpocet}
                nowMin={nowMin}
                withoutEstimate={withoutEstimate}
                dayStartHour={user.settings.dayStartHour}
                dayEndHour={user.settings.dayEndHour}
              />
            }
            rituals={
              <DayRituals
                morningDone={morningState.completed}
                shutdownDone={shutdown.completed}
                dayStartHour={user.settings.dayStartHour}
                dayEndHour={user.settings.dayEndHour}
              />
            }
            meetings={events.length > 0 ? <DayMeetings events={events} flush /> : null}
            habits={
              habits.length > 0 ? (
                <DayHabits
                  habits={habits.map((h) => ({
                    id: h.id,
                    name: h.title,
                    targetPerWeek: h.targetPerWeek,
                    weekDone: h.weekDone,
                    doneToday: h.entries.includes(todayIso),
                  }))}
                  todayIso={todayIso}
                />
              ) : null
            }
            areas={<AreasToday tasks={dayTasks} />}
        />
      </div>
    </div>
    </>
  );
}
