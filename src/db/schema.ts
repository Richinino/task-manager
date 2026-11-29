import {
  pgTable,
  pgEnum,
  text,
  integer,
  boolean,
  date,
  time,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
  primaryKey,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";

/* ═══════════════════════════════════════════════════════════════════════════
   ENUMY
   ═══════════════════════════════════════════════════════════════════════════ */

/** inbox → todo → doing → waiting → done | dropped */
export const taskStatus = pgEnum("task_status", [
  "inbox",
  "todo",
  "doing",
  "waiting",
  "done",
  "dropped",
]);

/** Na ktorý horizont úloha patrí. */
export const horizon = pgEnum("horizon", ["day", "week", "month", "someday"]);

/** Koľko energie si úloha vyžaduje. */
export const energy = pgEnum("energy", ["low", "mid", "high"]);

/**
 * Aký druh školskej práce úloha je.
 *
 * Líšia sa tým, ako skoro sa majú ukázať a koľko práce znamenajú:
 *
 * - `homework` — domáca úloha na najbližšiu hodinu
 * - `exam` — písomka; treba ju vidieť dlho dopredu, lebo sa na ňu učí postupne
 * - `study` — **učiť sa**: nová látka, ktorú treba pochopiť
 * - `review` — **zopakovať**: látka, ktorú už vieš a len si ju pre istotu
 *   prebehneš
 *
 * Rozdiel medzi poslednými dvomi je zámerný a nie je kozmetický. „Naučiť sa
 * kapitolu" a „prebehnúť si kapitolu" sú dve rôzne dĺžky večera a keby ich
 * appka miešala, plánovanie by klamalo v oboch smeroch.
 */
export const schoolItemKind = pgEnum("school_item_kind", [
  "homework",
  "exam",
  "study",
  "review",
]);

export const projectStatus = pgEnum("project_status", [
  "active",
  "on_hold",
  "done",
  "dropped",
]);

/** raw → incubating → promoted | rejected | faded */
export const ideaStage = pgEnum("idea_stage", [
  "raw",
  "incubating",
  "promoted",
  "rejected",
  "faded",
]);

export const reviewType = pgEnum("review_type", [
  "daily_plan",
  "daily_shutdown",
  "weekly",
  "monthly",
]);

/** Audit log úloh — poháňa štatistiky, archív aj počítadlo odkladov. */
export const taskEventType = pgEnum("task_event_type", [
  "created",
  "status_changed",
  "postponed",
  "rescheduled",
  "completed",
  "reopened",
  "edited",
  "deleted",
  "started",
]);

/**
 * Udalosť sa STANE, deadline sa musí STIHNÚŤ.
 *
 * Rozdiel nie je v tom, či je v kalendári, ale čo s ním človek robí: na
 * písomke je, referát odovzdá. Preto sa inak správajú v rozpočte času aj po
 * tom, čo prejdú. Podrobne v `docs/UDALOSTI.md`.
 */
export const agendaKind = pgEnum("agenda_kind", ["event", "deadline"]);

/**
 * Druh udalosti. Školské sa správajú inak než ostatné: berú si čas
 * z rozvrhu, ponúkajú prípravu a po prebehnutí sa k nim zapisuje známka.
 *
 * - `exam` — písomka, test, previerka
 * - `oral` — ústne skúšanie
 * - `submit` — odovzdanie (pri deadline)
 * - `other` — všetko ostatné
 */
export const agendaType = pgEnum("agenda_type", ["exam", "oral", "submit", "other"]);

/** Na čo odkaz ukazuje — pre [[obojsmerné odkazy]] a tagy. */
export const entityType = pgEnum("entity_type", [
  "task",
  "idea",
  "project",
  "area",
  "journal",
]);

/* ═══════════════════════════════════════════════════════════════════════════
   POUŽÍVATEĽ
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * Systém je jednopoužívateľský, ale `userId` nesie každá tabuľka —
 * je to lacná poistka a robí dotazy explicitnými.
 */
export const users = pgTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name"),
  image: text("image"),
  /** Nastavenia: WIP limit, hodiny dňa, prahy odkladov… viď src/lib/settings.ts */
  settings: jsonb("settings").notNull().default(sql`'{}'::jsonb`),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * OAuth tokeny ku Google Kalendáru (M8).
 *
 * Prihlásenie beží na JWT session bez adaptéra, takže Auth.js sem nepíše
 * samo. Zapisuje `storeGoogleAccount` zo `src/server/google-tokens.ts` — len
 * vtedy, keď súhlas naozaj nesie kalendár. Refresh token v cookie nemá čo
 * robiť, preto žije tu.
 */
export const accounts = pgTable(
  "accounts",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    scope: text("scope"),
  },
  (t) => [primaryKey({ columns: [t.provider, t.providerAccountId] })],
);

/* ═══════════════════════════════════════════════════════════════════════════
   OBLASTI A PROJEKTY
   ═══════════════════════════════════════════════════════════════════════════ */

/** Dlhodobé okruhy života. Nemajú koniec, len sa udržiavajú. */
export const areas = pgTable(
  "areas",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color").notNull().default("slate"),
    icon: text("icon"),
    sort: integer("sort").notNull().default(0),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [index("areas_user_idx").on(t.userId)],
);

export const projects = pgTable(
  "projects",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    areaId: text("area_id").references(() => areas.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    goal: text("goal"),
    /** Kedy je projekt hotový — bez tohto sa projekty nikdy nezavrú. */
    definitionOfDone: text("definition_of_done"),
    status: projectStatus("status").notNull().default("active"),
    deadline: date("deadline"),
    sort: integer("sort").notNull().default(0),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    index("projects_user_idx").on(t.userId),
    index("projects_status_idx").on(t.userId, t.status),
  ],
);

/* ═══════════════════════════════════════════════════════════════════════════
   ÚLOHY
   ═══════════════════════════════════════════════════════════════════════════ */

export const tasks = pgTable(
  "tasks",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),

    title: text("title").notNull(),
    note: text("note"),

    status: taskStatus("status").notNull().default("inbox"),
    /** 1 = najvyššia, 3 = najnižšia. Zámerne len tri stupne. */
    priority: integer("priority").notNull().default(3),

    /** Dokedy MUSÍ byť hotová. */
    dueDate: date("due_date"),
    dueTime: time("due_time"),
    /** Ktorý deň to IDEM ROBIŤ. Toto je to, čo plní obrazovku „Dnes". */
    plannedDate: date("planned_date"),
    plannedTime: time("planned_time"),

    horizon: horizon("horizon").notNull().default("week"),
    /** Odhad v minútach: 5 / 15 / 30 / 60 / 120 / 240 */
    estimateMin: integer("estimate_min"),
    energy: energy("energy"),
    /** @pocitac, @telefon, @mesto, @doma */
    context: text("context"),

    projectId: text("project_id").references(() => projects.id, { onDelete: "set null" }),
    areaId: text("area_id").references(() => areas.id, { onDelete: "set null" }),
    /** Podúlohy — self reference. */
    parentTaskId: text("parent_task_id"),

    /**
     * Jedna najdôležitejšia vec dňa. Max jedna na deň.
     *
     * V rozhraní sa tomu hovorí „priorita dňa"; názvy `is_frog`/`isFrog`
     * ostávajú z pôvodného „eat the frog", aby sa kvôli popisku nerobila
     * migrácia.
     */
    isFrog: boolean("is_frog").notNull().default(false),

    /** RRULE pre opakovanie (M7). */
    recurrenceRule: text("recurrence_rule"),
    recurrenceParentId: text("recurrence_parent_id"),

    /**
     * Lekcia — úloha, ktorá je zároveň učením.
     *
     * Pilier je povinný na to, aby úloha bola lekciou; zručnosť nie.
     * Učenie sa totiž nezačína pomenovanou zručnosťou, ale tým, že si
     * o niečom hodinu čítal. Zručnosť sa dá priradiť aj spätne.
     *
     * `set null` pri zmazaní: keď pilier zanikne, úloha ostáva úlohou —
     * len prestane byť lekciou. Zmazať pilier nesmie zmazať prácu.
     */
    lessonPillarId: text("lesson_pillar_id").references(() => learningPillars.id, {
      onDelete: "set null",
    }),
    lessonSkillId: text("lesson_skill_id").references(() => skills.id, {
      onDelete: "set null",
    }),

    /**
     * Pri rozdelenej úlohe: čo z nej bolo v tomto zázname naozaj spravené.
     *
     * Názov ostáva pôvodný — ten si zvolil človek a nemá sa meniť pod rukami.
     * Toto je riadok pod ním, malým: „Napísať referát o Štefánikovi" a pod
     * tým „úvod a osnova".
     *
     * Vlastný stĺpec, nie poznámka: poznámka je na čokoľvek a v zozname sa
     * nekreslí. Toto sa kreslí vždy a znamená vždy to isté.
     */
    completedPart: text("completed_part"),

    /**
     * Školský predmet, ku ktorému úloha patrí.
     *
     * Vďaka nemu si vie úloha nájsť termín sama: „domáca úloha na matiku"
     * pozrie do rozvrhu, nájde najbližšiu hodinu MAT a dátum PONÚKNE. Je to
     * ponuka, nie príkaz — dá sa prepísať.
     */
    subjectId: text("subject_id").references(() => schoolSubjects.id, {
      onDelete: "set null",
    }),

    /**
     * Domáca úloha, alebo písomka?
     *
     * Rozlišuje sa preto, že sa inak ukazujú v čase: úloha je na najbližšiu
     * hodinu, písomka sa musí objaviť skôr, lebo sa na ňu človek učí
     * postupne. `null` znamená bežnú úlohu, ktorá so školou nesúvisí.
     */
    schoolKind: schoolItemKind("school_kind"),

    /**
     * Úloha, ktorá zároveň plní návyk.
     *
     * Tá istá myšlienka ako pri lekcii, len o vrstvu ďalej: deň sa návyku
     * zaráta tým, že je úloha dokončená — nezapisuje sa nikam druhýkrát.
     * `habit_entries` a dokončené úlohy sa v mriežke iba zlúčia, takže sa
     * nemajú ako rozísť a od-dokončenie deň zase odoberie.
     *
     * **Neporušuje to pravidlo „návyk nezapĺňa deň".** To hovorí, že návyk
     * NEVYRÁBA úlohy. Toto je opačný smer: úlohu si napísal ty, lebo si ju
     * v ten deň naozaj chcel mať v pláne, a návyk si za ňu len prevezme
     * kredit. Žiadny riadok v dni navyše nepribudne.
     */
    habitId: text("habit_id").references(() => habits.id, {
      onDelete: "set null",
    }),

    /**
     * Úloha zaberie celý deň.
     *
     * Sťahovanie, výlet, celodenná návšteva. Nemá hodinu a v rozpočte
     * nezaberá svoj odhad, ale celé okno dňa — takže sa na ten deň už nič
     * iné neplánuje. Presne to je jej zmysel: nie „trvá dlho", ale
     * „tento deň je zabraný".
     *
     * Odhad si napriek tomu môže niesť. Nepoužije sa na rozpočet, ale ostáva
     * ako údaj o tom, koľko z toho dňa je naozaj práca.
     */
    allDay: boolean("all_day").notNull().default(false),

    /**
     * Úloha patrí svojmu dňu a nikam sa nepresúva.
     *
     * Tréning je buď v utorok, alebo nebol. Keď sa nespravil, nemá zmysel,
     * aby sa ďalší týždeň vliekol v „po termíne" — tam patria veci, ktoré
     * sa ešte dajú dobehnúť. Takto označená úloha ostáva vo svojom dni
     * (nájdeš ju, keď sa naň pozrieš), ale prepadnutá nikdy nie je.
     *
     * Nemaže sa a nezahadzuje: záznam, že sa vec nestala, je informácia.
     */
    staysOnDay: boolean("stays_on_day").notNull().default(false),

    /**
     * Úloha sa odškrtne sama, keď jej čas prejde.
     *
     * Tréning sa stane — vždy. Odškrtávať ho ručne je len daň za to, že
     * appka nevie, čo je samozrejmé, a keď sa raz zabudne, štatistika aj
     * návyk tvrdia, že nebol. Takže naopak: predpoklad je „bolo", a ručne
     * sa rieši len výnimka (odškrtnutie späť, alebo zahodiť, keď odpadol).
     *
     * Kedy presne: s hodinou na konci svojho bloku (hodina + odhad), bez
     * hodiny na konci svojho dňa. `completed_at` dostane práve ten okamih,
     * nie čas, keď to appka zbadala — inak by sa včerajší tréning zarátal
     * návyku dnes. Rozhoduje `src/lib/auto-complete.ts`.
     *
     * Kto úlohu po automatickom odškrtnutí vráti, tomu sa tento výskyt
     * prepne na ručný — inak by ju ďalšie kolo odškrtlo znova.
     */
    autoComplete: boolean("auto_complete").notNull().default(false),

    /**
     * Udalosť alebo deadline, ku ktorému úloha patrí.
     *
     * Pri písomke je to príprava („učiť sa", „zopakovať"), pri deadline
     * kroky, ktoré ho treba stihnúť. Úloha ostáva úlohou — zaberá čas dňa,
     * presúva sa a odškrtáva ako každá iná. Väzba len hovorí, na čo je.
     *
     * `set null` pri zmazaní udalosti: práca, ktorú si naplánoval, nemá
     * zmiznúť len preto, že písomka odpadla.
     */
    agendaItemId: text("agenda_item_id").references(() => agendaItems.id, {
      onDelete: "set null",
    }),

    /** Koľkokrát bola úloha odložená. Pohon anti-prokrastinácie. */
    postponeCount: integer("postpone_count").notNull().default(0),

    sort: integer("sort").notNull().default(0),

    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    index("tasks_user_idx").on(t.userId),
    index("tasks_planned_idx").on(t.userId, t.plannedDate),
    index("tasks_due_idx").on(t.userId, t.dueDate),
    index("tasks_status_idx").on(t.userId, t.status),
    index("tasks_project_idx").on(t.projectId),
    index("tasks_parent_idx").on(t.parentTaskId),
    index("tasks_agenda_idx").on(t.agendaItemId),
  ],
);

/** Audit log. Nič sa nemaže — odtiaľto sa počítajú štatistiky aj archív. */
export const taskEvents = pgTable(
  "task_events",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    taskId: text("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    type: taskEventType("type").notNull(),
    fromValue: text("from_value"),
    toValue: text("to_value"),
    /**
     * Voľný text od používateľa. Zatiaľ jediný pisateľ je blok pri odkladoch:
     * dôvod, prečo sa úloha odkladá znova.
     *
     * Vlastný stĺpec preto, že `fromValue`/`toValue` držia hodnoty, ktoré sa
     * menili (tu dátumy). Veta napchatá do `toValue` by znamenala, že revízie
     * v M6 aj štatistiky v M7 musia hádať, čo v stĺpci vlastne je.
     */
    note: text("note"),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("task_events_task_idx").on(t.taskId),
    index("task_events_user_at_idx").on(t.userId, t.at),
  ],
);

/* ═══════════════════════════════════════════════════════════════════════════
   FOKUS
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * Jeden súvislý úsek práce na úlohe. Pozastavenie = ukončenie riadku,
 * pokračovanie = nový riadok — takže súčet úsekov je skutočne odpracovaný
 * čas a pauza sa don nikdy nezapočíta.
 *
 * Čas sa drží na minúty, nie na sekundy: appka nemá merať človeka, len
 * povedať, koľko to trvalo oproti odhadu.
 */
export const focusSessions = pgTable(
  "focus_sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    taskId: text("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    /** Kedy sa odhad minie. „+15 min" ho posúva. */
    plannedEndAt: timestamp("planned_end_at", { withTimezone: true }).notNull(),
    /** `null` = úsek práve beží. */
    endedAt: timestamp("ended_at", { withTimezone: true }),
    /**
     * done | paused | switched | dropped | stuck. Text, nie enum — dôvod sa
     * môže rozšíriť bez migrácie; platné hodnoty drží `src/lib/focus.ts`.
     */
    endReason: text("end_reason"),
    /**
     * Kedy odišla notifikácia „čas vypršal". Pri posune `plannedEndAt` sa
     * vracia na `null`, inak by sa po predĺžení už nikdy neozvala.
     */
    notifiedAt: timestamp("notified_at", { withTimezone: true }),
  },
  (t) => [
    index("focus_sessions_user_task_idx").on(t.userId, t.taskId),
    /* Najviac jeden bežiaci úsek na človeka — drží to databáza, nie kód. */
    uniqueIndex("focus_sessions_one_active_idx")
      .on(t.userId)
      .where(sql`${t.endedAt} is null`),
    /* Cron hľadá úseky, ktorým vypršal čas a ešte sa o tom nevedelo. */
    index("focus_sessions_due_idx")
      .on(t.plannedEndAt)
      .where(sql`${t.endedAt} is null and ${t.notifiedAt} is null`),
  ],
);

/* ═══════════════════════════════════════════════════════════════════════════
   NÁPADY
   ═══════════════════════════════════════════════════════════════════════════ */

export const ideas = pgTable(
  "ideas",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    areaId: text("area_id").references(() => areas.id, { onDelete: "set null" }),

    title: text("title").notNull(),
    body: text("body"),
    stage: ideaStage("stage").notNull().default("raw"),
    /** 1–5, ako veľmi ma to ťahá. Váži výber v inkubátore. */
    spark: integer("spark").notNull().default(3),
    /** Najmenší možný ďalší krok. */
    nextStep: text("next_step"),

    /** Pohon inkubátora (30 dní) aj automatického zhnitia (6 mesiacov). */
    lastTouchedAt: timestamp("last_touched_at", { withTimezone: true }).notNull().defaultNow(),
    promotedProjectId: text("promoted_project_id").references(() => projects.id, {
      onDelete: "set null",
    }),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    index("ideas_user_idx").on(t.userId),
    index("ideas_stage_idx").on(t.userId, t.stage),
    index("ideas_touched_idx").on(t.userId, t.lastTouchedAt),
  ],
);

/* ═══════════════════════════════════════════════════════════════════════════
   TAGY A ODKAZY
   ═══════════════════════════════════════════════════════════════════════════ */

export const tags = pgTable(
  "tags",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color").notNull().default("slate"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("tags_user_name_idx").on(t.userId, t.name)],
);

export const taggables = pgTable(
  "taggables",
  {
    tagId: text("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
    entityType: entityType("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.tagId, t.entityType, t.entityId] }),
    index("taggables_entity_idx").on(t.entityType, t.entityId),
  ],
);

/** Obojsmerné odkazy [[názov]] medzi ľubovoľnými entitami. */
export const links = pgTable(
  "links",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    fromType: entityType("from_type").notNull(),
    fromId: text("from_id").notNull(),
    toType: entityType("to_type").notNull(),
    toId: text("to_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("links_unique_idx").on(t.fromType, t.fromId, t.toType, t.toId),
    index("links_to_idx").on(t.toType, t.toId),
  ],
);

/* ═══════════════════════════════════════════════════════════════════════════
   NÁVYKY, DENNÍK, REVÍZIE
   ═══════════════════════════════════════════════════════════════════════════ */

/* ═══════════════════════════════════════════════════════════════════════════
   UČENIE

   Tri vrstvy nad sebou a jedno rozhodnutie, ktoré celok drží pohromade.

   **Pilier** je doména — Ruky, Hudba, Technika, Telo. Zámerne NIE oblasť:
   oblasť odpovedá na „do ktorej časti života to patrí", takže by sa všetko
   učenie zlialo do jednej. Pilier odpovedá na „v čom rastiem" a až vďaka
   tomu má rozdelenie zmysel.

   **Zručnosť** je konkrétna vec v pilieri — lockpicking, píšťalka, SQL.
   Keby boli piliere a zručnosti to isté, dostali by sme zoznam zručností
   napísaný dvakrát a analýza by nepovedala nič.

   **Lekcia NEMÁ vlastnú tabuľku.** Je to dokončená úloha, ktorá má pilier.
   To nie je šetrenie miestom, ale zásadné rozhodnutie: lekcia sa nemôže
   rozísť s úlohou, z ktorej vznikla. Od-dokončenie, presun aj zmazanie
   fungujú samy od seba a niet čo synchronizovať — teda ani čo pokaziť.
   Zároveň to znamená, že učenie zaberá rozpočet dňa ako každá iná úloha,
   čo je presne zámer: učenie fyzicky zaberá čas.
   ═══════════════════════════════════════════════════════════════════════════ */

export const learningPillars = pgTable(
  "learning_pillars",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color").notNull().default("slate"),
    sort: integer("sort").notNull().default(0),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [index("learning_pillars_user_idx").on(t.userId)],
);

export const skills = pgTable(
  "skills",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /*
      Zručnosť bez piliera nedáva zmysel — pilier je jej doména. Pri zmazaní
      piliera sa preto zmažú aj jeho zručnosti; nemali by kam patriť.
    */
    pillarId: text("pillar_id")
      .notNull()
      .references(() => learningPillars.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Jedna veta o tom, prečo sa to učíš. Prežije aj to, keď sa míľniky zmenia. */
    note: text("note"),
    sort: integer("sort").notNull().default(0),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    index("skills_user_idx").on(t.userId),
    index("skills_pillar_idx").on(t.pillarId),
  ],
);

export const skillMilestones = pgTable(
  "skill_milestones",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    skillId: text("skill_id")
      .notNull()
      .references(() => skills.id, { onDelete: "cascade" }),
    /**
     * Overiteľná veta, nie číslo úrovne.
     *
     * „Otvoriť zámok s dvomi bezpečnostnými pinmi", nie „level 3". Je to tá
     * istá myšlienka ako „definícia hotovo" pri projekte: musí sa to dať
     * overiť, nie len cítiť.
     */
    title: text("title").notNull(),
    sort: integer("sort").notNull().default(0),
    /** `null`, kým míľnik nie je dosiahnutý. */
    reachedAt: timestamp("reached_at", { withTimezone: true }),
    /**
     * Jedna veta „ako to vieš". Pýta sa až pri odškrtnutí.
     *
     * O rok je z toho čitateľná história namiesto radu odškrtnutých políčok.
     */
    evidence: text("evidence"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("skill_milestones_user_idx").on(t.userId),
    index("skill_milestones_skill_idx").on(t.skillId),
  ],
);

/* ═══════════════════════════════════════════════════════════════════════════
   ŠKOLSKÝ ROZVRH

   Hodiny sa ukladajú PO JEDNEJ NA DÁTUM, nie ako opakujúci sa vzor. Vyzerá to
   plytvo (~400 riadkov za štvrťrok), ale má to jednu veľkú výhodu:
   **suplovanie nie je zvláštny prípad, je to len zmenený riadok.** Žiadna
   druhá tabuľka výnimiek, žiadne skladanie „vzor plus odchýlky".

   Zvonenia nemajú vlastnú tabuľku — čas od–do nesie každá hodina, lebo ho tak
   dodáva aj zdroj. Samostatná tabuľka by bola druhé miesto s tou istou
   pravdou a raz by sa rozišli.

   A **hotová hodina sa nikde neukladá.** Odvodí sa z toho, či jej koniec už
   prešiel. Podrobne v `docs/ROZVRH.md`.
   ═══════════════════════════════════════════════════════════════════════════ */

export const schoolSubjects = pgTable(
  "school_subjects",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Skratka z rozvrhu, napr. `ANJ`. Celé názvy zdroj nedodáva. */
    code: text("code").notNull(),
    /** Celý názov, doplnený ručne. `null`, kým sa nedoplní. */
    name: text("name"),
    color: text("color").notNull().default("slate"),
    /** Poznámka, ktorá platí stále — „vždy skúša z definícií". */
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("school_subjects_user_code_idx").on(t.userId, t.code)],
);

export const schoolTeachers = pgTable(
  "school_teachers",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Skratka z rozvrhu, napr. `NOV`. */
    code: text("code").notNull(),
    name: text("name"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("school_teachers_user_code_idx").on(t.userId, t.code)],
);

export const schoolLessons = pgTable(
  "school_lessons",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    /** Poradie hodiny. Nula je nultá — na tejto škole začína o 7:05. */
    period: integer("period").notNull(),
    /** Miestny čas, nie okamih — zvonenie je „o ôsmej", nech je leto či zima. */
    startTime: time("start_time").notNull(),
    endTime: time("end_time").notNull(),
    subjectId: text("subject_id")
      .notNull()
      .references(() => schoolSubjects.id, { onDelete: "cascade" }),
    teacherId: text("teacher_id").references(() => schoolTeachers.id, {
      onDelete: "set null",
    }),
    room: text("room"),
    /** Skupina zo zdroja, napr. `2B j1.sk`. Podľa nej sa filtruje delenie. */
    groupName: text("group_name"),
    /** Poznámka k tejto jednej hodine — „doniesť zošit". */
    note: text("note"),
    /** Hodina odpadla. Ostáva v rozvrhu prečiarknutá, nemaže sa. */
    cancelled: boolean("cancelled").notNull().default(false),
    /**
     * Riadku sa dotkol človek — suplovanie alebo poznámka.
     *
     * Import ho preto nechá tak. Bez toho by prvá synchronizácia zmazala
     * každú výnimku, ktorú si zapísal, a rozvrh by sa nedal opraviť.
     */
    manual: boolean("manual").notNull().default(false),
    /**
     * Suplovanie: čo tu malo byť podľa rozvrhu.
     *
     * Jeden stĺpec namiesto troch („náhradný predmet, náhradný učiteľ,
     * náhradná učebňa"). `subjectId`, `teacherId` a `room` vždy hovoria, čo sa
     * v ten deň NAOZAJ deje — takže mriežka, pruh na „Dnes" aj rozpočet
     * ukazujú skutočnosť bez jediného riadku navyše. Toto pole len pamätá,
     * čo tam bolo predtým, aby sa dalo povedať „namiesto fyziky".
     *
     * `null` znamená hodinu podľa rozvrhu.
     */
    originalSubjectId: text("original_subject_id").references(
      () => schoolSubjects.id,
      { onDelete: "set null" },
    ),

    /** `UID` zo zdroja — podľa neho sa riadok pri ďalšom importe nájde. */
    sourceUid: text("source_uid"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("school_lessons_user_date_idx").on(t.userId, t.date),
    index("school_lessons_subject_idx").on(t.subjectId),
    uniqueIndex("school_lessons_slot_idx").on(t.userId, t.date, t.period, t.subjectId),
  ],
);

export const schoolBreaks = pgTable(
  "school_breaks",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Rozsah vrátane oboch krajných dní. */
    fromDate: date("from_date").notNull(),
    toDate: date("to_date").notNull(),
    /** „Jesenné prázdniny", „riaditeľské voľno". */
    label: text("label").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("school_breaks_user_idx").on(t.userId, t.fromDate)],
);

/* ═══════════════════════════════════════════════════════════════════════════
   UDALOSTI A DEADLINY

   Písomka, lekár, výlet, odovzdanie referátu. Nie je to úloha: nedá sa
   odškrtnúť a keď prejde, nie je „po termíne" — je prebehnutá. Stav sa
   odvodí z dátumu, rovnako ako hotová hodina v rozvrhu. Viac v
   `docs/UDALOSTI.md`.

   Tabuľka sa nevolá `events`, lebo `task_events` je auditný log úloh a dve
   rôzne „udalosti" v kóde by sa plietli pri každom čítaní.
   ═══════════════════════════════════════════════════════════════════════════ */

export const agendaItems = pgTable(
  "agenda_items",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: agendaKind("kind").notNull().default("event"),
    type: agendaType("type").notNull().default("other"),
    title: text("title").notNull(),
    note: text("note"),

    /** Deň udalosti; pri viacdňovej prvý deň. */
    date: date("date").notNull(),
    /** Posledný deň viacdňovej udalosti vrátane. `null` = jednodňová. */
    endDate: date("end_date"),
    /** Začiatok. `null` = celý deň. Deadline ho nemá. */
    startTime: time("start_time"),
    /** Pri udalosti koniec, pri deadline hodina „do". */
    endTime: time("end_time"),
    /**
     * Poradie hodiny, keď je udalosť na vyučovaní.
     *
     * Podľa neho ju rozvrh aj pruh na „Dnes" nakreslia priamo v okienku
     * hodiny a rozpočet ju neodráta druhýkrát — už je v „škole".
     */
    period: integer("period"),
    place: text("place"),

    subjectId: text("subject_id").references(() => schoolSubjects.id, {
      onDelete: "set null",
    }),
    areaId: text("area_id").references(() => areas.id, { onDelete: "set null" }),
    projectId: text("project_id").references(() => projects.id, { onDelete: "set null" }),

    /**
     * Udalosť zaberá celý deň — výlet, sústredenie.
     *
     * Tá istá myšlienka ako `tasks.allDay`: nie „trvá dlho", ale „tento
     * deň je zabraný". Narodeniny sú celodenné, ale deň nezaberú.
     */
    blocksDay: boolean("blocks_day").notNull().default(false),

    /** Kedy pripomenúť: `eve` deň vopred o 19:00, `morn` ráno o 7:00, `hour` hodinu vopred. */
    remind: text("remind"),

    /** Známka 1–5 po písomke alebo skúšaní. */
    grade: integer("grade"),
    gradeNote: text("grade_note"),

    /** Zrušená udalosť ostáva v zozname prečiarknutá — nemaže sa. */
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    index("agenda_items_user_date_idx").on(t.userId, t.date),
    index("agenda_items_subject_idx").on(t.subjectId),
  ],
);

export const habits = pgTable(
  "habits",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    areaId: text("area_id").references(() => areas.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    /** Cieľ „X× do týždňa" — jedno vynechanie nezhodí sériu. */
    targetPerWeek: integer("target_per_week").notNull().default(7),
    color: text("color").notNull().default("emerald"),
    sort: integer("sort").notNull().default(0),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("habits_user_idx").on(t.userId)],
);

export const habitEntries = pgTable(
  "habit_entries",
  {
    habitId: text("habit_id")
      .notNull()
      .references(() => habits.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    done: boolean("done").notNull().default(true),
  },
  (t) => [primaryKey({ columns: [t.habitId, t.date] })],
);

export const journal = pgTable(
  "journal",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    body: text("body"),
    /** 1–5 */
    mood: integer("mood"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("journal_user_date_idx").on(t.userId, t.date)],
);

export const reviews = pgTable(
  "reviews",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: reviewType("type").notNull(),
    periodStart: date("period_start").notNull(),
    periodEnd: date("period_end").notNull(),
    /** Odpovede zo sprievodcu — tvar sa líši podľa typu revízie. */
    payload: jsonb("payload").notNull().default(sql`'{}'::jsonb`),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("reviews_user_type_period_idx").on(t.userId, t.type, t.periodStart)],
);

/** Šablóny opakujúcich sa postupov (M9). */
export const templates = pgTable(
  "templates",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    /** Pole definícií úloh, ktoré sa pri použití vytvoria. */
    payload: jsonb("payload").notNull().default(sql`'[]'::jsonb`),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("templates_user_idx").on(t.userId)],
);

/* ═══════════════════════════════════════════════════════════════════════════
   PRIPOMIENKY

   Dve tabuľky, ktoré spolu tvoria Web Push: KAM sa posiela a ČO sa posiela.

   Sú tu skôr, než ich niekto začne používať. Pridanie tabuľky je bezpečné
   (nič existujúce sa nemení), takže migrácia môže dobehnúť samostatne —
   a kým nie sú nastavené kľúče VAPID, appka sa ich ani nespýta.
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * Kam posielať — jeden riadok na jeden prehliadač, nie na jedného človeka.
 *
 * Kľúčom je `endpoint`, lebo presne ten prehliadač vydá a presne on
 * identifikuje cieľ. Ten istý človek má bežne tri: telefón, notebook, prácu.
 *
 * `p256dh` a `auth` sú šifrovacie kľúče prehliadača. Bez nich sa správa
 * nedá zašifrovať a push službe je odovzdaná len ako prázdne „zobuď sa".
 * Ukladajú sa v podobe, v akej ich vydá `PushSubscription.toJSON()`.
 *
 * **Prihlásenie sa zruší aj bez nás.** Keď človek odinštaluje appku alebo
 * zmaže dáta stránky, endpoint prestane platiť a push služba odpovie 404
 * alebo 410. Vtedy riadok patrí von — inak by sa doň tlačilo donekonečna.
 */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    endpoint: text("endpoint").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    /** Aby sa v nastaveniach dalo rozoznať, ktoré zariadenie je ktoré. */
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    /** Posledné úspešné doručenie — podľa toho sa poznajú mŕtve zariadenia. */
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
  },
  (t) => [index("push_subscriptions_user_idx").on(t.userId)],
);

/**
 * Čo poslať a kedy.
 *
 * `sentAt` je jediná ochrana pred dvojitým odoslaním: plánovač beží
 * opakovane a bez nej by tú istú pripomienku poslal pri každom behu.
 *
 * `at` je okamih, nie deň — pripomienka bez hodiny nemá zmysel. Ukladá sa
 * s pásmom, takže presun do iného časového pásma nič neposunie.
 *
 * **Prečo vlastná tabuľka a nie výpočet z úlohy:** úloha sa dá presunúť aj
 * po odoslaní pripomienky. Keby sa čas počítal z nej, appka by nemala kde
 * zapísať, že už raz zazvonila, a po presune by zazvonila znova.
 */
export const reminders = pgTable(
  "reminders",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    taskId: text("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    at: timestamp("at", { withTimezone: true }).notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("reminders_user_idx").on(t.userId),
    /* Dopyt plánovača znie „neodoslané, ktoré už dozreli" — presne v tomto
       poradí, takže index musí začínať `sentAt`. */
    index("reminders_due_idx").on(t.sentAt, t.at),
    /* Jedna pripomienka na úlohu a okamih. Dvojklik na „pripomeň mi" tak
       nevytvorí dve. */
    uniqueIndex("reminders_task_at_idx").on(t.taskId, t.at),
  ],
);

/**
 * Odoslané pripomienky udalostí — rovnaký vzor ako `reminders` pri úlohách.
 *
 * Nie je to fronta, ale **záznam o odoslanom**: čas sa počíta z udalosti pri
 * každom behu plánovača a riadok vznikne až vo chvíli, keď notifikácia
 * odíde. Keď sa udalosť presunie, zmení sa `at` — nová dvojica (udalosť,
 * okamih) v tabuľke nie je, takže pripomienka na nový čas príde.
 *
 * Vlastná tabuľka, lebo `reminders.task_id` je povinný odkaz na úlohu
 * a udalosť úlohou nie je.
 */
export const agendaReminders = pgTable(
  "agenda_reminders",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    agendaItemId: text("agenda_item_id")
      .notNull()
      .references(() => agendaItems.id, { onDelete: "cascade" }),
    at: timestamp("at", { withTimezone: true }).notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("agenda_reminders_user_idx").on(t.userId),
    /* Poistka proti dvom behom plánovača naraz — jedna pripomienka na udalosť a okamih. */
    uniqueIndex("agenda_reminders_item_at_idx").on(t.agendaItemId, t.at),
  ],
);

/**
 * Notifikácie, ktoré idú najviac raz za deň — zhrnutie po škole, upozornenie
 * večer pred písomkou. `key` rozlišuje druh a predmet („po-skole",
 * „pred-pisomkou:<agendaItemId>"); jedinečný index (používateľ, deň, kľúč) je
 * poistka proti dvom behom plánovača naraz, rovnako ako pri `reminders`.
 */
export const dailyPushes = pgTable(
  "daily_pushes",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Deň v pásme používateľa, ku ktorému notifikácia patrí. */
    date: date("date").notNull(),
    key: text("key").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("daily_pushes_user_date_key_idx").on(t.userId, t.date, t.key)],
);

/**
 * „Týka sa ma?" pri udalostiach z kalendára v režime „pýtať sa".
 *
 * Rodinný kalendár nie je ani celý tvoj, ani celý cudzí — koncert, ktorý
 * zapísal niekto iný, sa ťa týka, keď ideš aj ty. Udalosť sa do rozpočtu
 * dňa ráta, až keď tu má `mine = true`.
 *
 * `key` je id udalosti z appky (`kalendár:udalosť`, jeden výskyt), alebo
 * kľúč série (`kalendár:series:id`) — rozhodnutie pre každý výskyt naraz.
 * Udalosti samotné sa neukladajú: žijú v Google a appka ich číta pri každom
 * načítaní. Rozhodnutie o udalosti, ktorá v Google zanikne, len nikto
 * neprečíta.
 */
export const calendarEventChoices = pgTable(
  "calendar_event_choices",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    /** `true` = idem aj ja (ráta sa do času dňa), `false` = netýka sa ma. */
    mine: boolean("mine").notNull(),
    decidedAt: timestamp("decided_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.key] })],
);

/**
 * Dlhodobý token zariadenia — widget na ploche a dlaždica v Androide.
 *
 * Widget nevidí prihlásenie z Chromu, preto má vlastný kľúč. Vznikne
 * jedným ťuknutím v Nastaveniach, appka ho odovzdá natívnej časti a ukladá
 * sa len jeho odtlačok (SHA-256), rovnako ako pri OAuth. Zrušiť sa dá
 * v Nastaveniach (`revokedAt`), bez vypršania — widget sa nemá odhlasovať sám.
 */
export const deviceTokens = pgTable(
  "device_tokens",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Pomenovanie pre človeka, napr. „Widget v telefóne". */
    name: text("name").notNull(),
    tokenHash: text("token_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [
    index("device_tokens_user_idx").on(t.userId),
    uniqueIndex("device_tokens_hash_idx").on(t.tokenHash),
  ],
);

/* ═══════════════════════════════════════════════════════════════════════════
   OAUTH PRE MCP (docs/MCP.md)

   Appka je sama sebe autorizačným serverom: Claude (alebo iný MCP klient) sa
   zaregistruje, človek v appke odklikne súhlas a klient dostane token na
   `/api/mcp`. Prihlásenie pri súhlase je to isté ako do appky — Google,
   zoznam povolených e-mailov.

   **Z tokenov sa ukladá len odtlačok (SHA-256).** Unikutá databáza tak
   nikomu nedá prístup; token pozná iba klient, ktorý ho dostal.
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * Zaregistrovaný klient (RFC 7591). Registrácia je otvorená — klient sám
 * nič nesmie, kým mu prihlásený človek nedá súhlas.
 */
export const oauthClients = pgTable("oauth_clients", {
  /** `client_id` — náhodný, vydaný pri registrácii. */
  id: text("id").primaryKey(),
  /** Meno, ktoré klient o sebe tvrdí. Na obrazovke súhlasu sa ukazuje ako cudzí text. */
  name: text("name").notNull(),
  /** Presné adresy, kam sa smie vrátiť kód — iné sa odmietnu. */
  redirectUris: jsonb("redirect_uris").$type<string[]>().notNull(),
  /** `none` (verejný klient, len PKCE), `client_secret_post` alebo `client_secret_basic`. */
  authMethod: text("auth_method").notNull().default("none"),
  /** Odtlačok tajomstva — len pri dôverných klientoch. */
  secretHash: text("secret_hash"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Jednorazový autorizačný kód. Žije desať minút a po výmene za token sa
 * označí ako použitý — druhý pokus s tým istým kódom neprejde.
 */
export const oauthCodes = pgTable(
  "oauth_codes",
  {
    codeHash: text("code_hash").primaryKey(),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClients.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    redirectUri: text("redirect_uri").notNull(),
    /** PKCE, vždy S256 — bez neho sa kód nevydá. */
    codeChallenge: text("code_challenge").notNull(),
    scope: text("scope").notNull(),
    /** Adresa MCP servera, pre ktorý klient žiadal (RFC 8707). */
    resource: text("resource"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("oauth_codes_user_idx").on(t.userId)],
);

/**
 * Udelený prístup — jeden riadok na jedno pripojenie klienta.
 *
 * Prístupový token žije hodinu, obnovovací dva mesiace a pri každom obnovení
 * sa vymenia oba (rotácia). Odpojenie v nastaveniach vyplní `revokedAt`
 * a oba tokeny prestanú platiť v tej istej chvíli.
 */
export const oauthGrants = pgTable(
  "oauth_grants",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClients.id, { onDelete: "cascade" }),
    scope: text("scope").notNull(),
    resource: text("resource"),
    accessHash: text("access_hash").notNull(),
    accessExpiresAt: timestamp("access_expires_at", { withTimezone: true }).notNull(),
    refreshHash: text("refresh_hash").notNull(),
    refreshExpiresAt: timestamp("refresh_expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    /** Posledné použitie tokenu — v nastaveniach podľa neho spoznáš mŕtve pripojenie. */
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [
    index("oauth_grants_user_idx").on(t.userId),
    uniqueIndex("oauth_grants_access_idx").on(t.accessHash),
    uniqueIndex("oauth_grants_refresh_idx").on(t.refreshHash),
  ],
);

/* ═══════════════════════════════════════════════════════════════════════════
   RELÁCIE
   ═══════════════════════════════════════════════════════════════════════════ */

export const areasRelations = relations(areas, ({ many }) => ({
  projects: many(projects),
  tasks: many(tasks),
  ideas: many(ideas),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  area: one(areas, { fields: [projects.areaId], references: [areas.id] }),
  tasks: many(tasks),
}));

export const tasksRelations = relations(tasks, ({ one, many }) => ({
  project: one(projects, { fields: [tasks.projectId], references: [projects.id] }),
  area: one(areas, { fields: [tasks.areaId], references: [areas.id] }),
  /* Úloha s pilierom JE lekcia — samostatná tabuľka lekcií neexistuje. */
  lessonPillar: one(learningPillars, {
    fields: [tasks.lessonPillarId],
    references: [learningPillars.id],
  }),
  lessonSkill: one(skills, {
    fields: [tasks.lessonSkillId],
    references: [skills.id],
  }),
  /* Dokončená úloha s návykom zaráta svoj deň do mriežky. */
  habit: one(habits, { fields: [tasks.habitId], references: [habits.id] }),
  /* Predmet, ku ktorému úloha patrí — z neho si berie aj termín. */
  subject: one(schoolSubjects, {
    fields: [tasks.subjectId],
    references: [schoolSubjects.id],
  }),
  parent: one(tasks, {
    fields: [tasks.parentTaskId],
    references: [tasks.id],
    relationName: "subtasks",
  }),
  subtasks: many(tasks, { relationName: "subtasks" }),
  events: many(taskEvents),
  focusSessions: many(focusSessions),
  /* Písomka alebo deadline, na ktorý úloha je. */
  agendaItem: one(agendaItems, {
    fields: [tasks.agendaItemId],
    references: [agendaItems.id],
  }),
}));

export const agendaItemsRelations = relations(agendaItems, ({ one, many }) => ({
  subject: one(schoolSubjects, {
    fields: [agendaItems.subjectId],
    references: [schoolSubjects.id],
  }),
  area: one(areas, { fields: [agendaItems.areaId], references: [areas.id] }),
  project: one(projects, { fields: [agendaItems.projectId], references: [projects.id] }),
  /* Príprava k písomke, kroky k deadlinu. */
  tasks: many(tasks),
}));

export const focusSessionsRelations = relations(focusSessions, ({ one }) => ({
  task: one(tasks, { fields: [focusSessions.taskId], references: [tasks.id] }),
  user: one(users, { fields: [focusSessions.userId], references: [users.id] }),
}));

export const taskEventsRelations = relations(taskEvents, ({ one }) => ({
  task: one(tasks, { fields: [taskEvents.taskId], references: [tasks.id] }),
}));

export const ideasRelations = relations(ideas, ({ one }) => ({
  area: one(areas, { fields: [ideas.areaId], references: [areas.id] }),
  promotedProject: one(projects, {
    fields: [ideas.promotedProjectId],
    references: [projects.id],
  }),
}));

export const learningPillarsRelations = relations(learningPillars, ({ many }) => ({
  skills: many(skills),
  /* Lekcie nie sú vlastná tabuľka — sú to dokončené úlohy s pilierom. */
  lessons: many(tasks),
}));

export const skillsRelations = relations(skills, ({ one, many }) => ({
  pillar: one(learningPillars, {
    fields: [skills.pillarId],
    references: [learningPillars.id],
  }),
  milestones: many(skillMilestones),
  lessons: many(tasks),
}));

export const skillMilestonesRelations = relations(skillMilestones, ({ one }) => ({
  skill: one(skills, { fields: [skillMilestones.skillId], references: [skills.id] }),
}));

export const schoolSubjectsRelations = relations(schoolSubjects, ({ many }) => ({
  lessons: many(schoolLessons),
  tasks: many(tasks),
}));

export const schoolTeachersRelations = relations(schoolTeachers, ({ many }) => ({
  lessons: many(schoolLessons),
}));

export const schoolLessonsRelations = relations(schoolLessons, ({ one }) => ({
  subject: one(schoolSubjects, {
    fields: [schoolLessons.subjectId],
    references: [schoolSubjects.id],
  }),
  teacher: one(schoolTeachers, {
    fields: [schoolLessons.teacherId],
    references: [schoolTeachers.id],
  }),
}));

export const habitsRelations = relations(habits, ({ one, many }) => ({
  area: one(areas, { fields: [habits.areaId], references: [areas.id] }),
  entries: many(habitEntries),
  /* Úlohy, ktoré návyk plnia. Splnený deň môže prísť z oboch strán. */
  tasks: many(tasks),
}));

export const habitEntriesRelations = relations(habitEntries, ({ one }) => ({
  habit: one(habits, { fields: [habitEntries.habitId], references: [habits.id] }),
}));

/* ═══════════════════════════════════════════════════════════════════════════
   TYPY
   ═══════════════════════════════════════════════════════════════════════════ */

export type Task = typeof tasks.$inferSelect;
export type NewTask = typeof tasks.$inferInsert;
export type Project = typeof projects.$inferSelect;
export type NewProject = typeof projects.$inferInsert;
export type Area = typeof areas.$inferSelect;
export type NewArea = typeof areas.$inferInsert;
export type Idea = typeof ideas.$inferSelect;
export type NewIdea = typeof ideas.$inferInsert;
export type Habit = typeof habits.$inferSelect;
export type LearningPillar = typeof learningPillars.$inferSelect;
export type SchoolSubject = typeof schoolSubjects.$inferSelect;
export type SchoolTeacher = typeof schoolTeachers.$inferSelect;
export type SchoolLesson = typeof schoolLessons.$inferSelect;
export type SchoolBreak = typeof schoolBreaks.$inferSelect;
export type Skill = typeof skills.$inferSelect;
export type SkillMilestone = typeof skillMilestones.$inferSelect;
export type JournalEntry = typeof journal.$inferSelect;
export type Review = typeof reviews.$inferSelect;
export type TaskEvent = typeof taskEvents.$inferSelect;
export type FocusSession = typeof focusSessions.$inferSelect;
export type AgendaItem = typeof agendaItems.$inferSelect;
export type NewAgendaItem = typeof agendaItems.$inferInsert;
export type AgendaKind = AgendaItem["kind"];
export type AgendaType = AgendaItem["type"];
export type User = typeof users.$inferSelect;

export type TaskStatus = Task["status"];
export type Horizon = Task["horizon"];
export type Energy = NonNullable<Task["energy"]>;
export type IdeaStage = Idea["stage"];
