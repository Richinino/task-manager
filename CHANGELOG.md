<p align="right"><b>SK</b> · <a href="#changelog">EN</a></p>

# Zoznam zmien

Všetky podstatné zmeny v projekte. Formát podľa
[Keep a Changelog](https://keepachangelog.com/sk/1.1.0/), verzie podľa
[Semantic Versioning](https://semver.org/lang/sk/).

## [Nevydané]

### Pribudlo

- **Rodinný kalendár: čo zapíšeš ty, ráta sa samo** — udalosť, ktorú si
  do kalendára „Pýtať sa" zapísal ty, sa do času dňa ráta bez klikania
  a v karte „Týka sa ťa?" sa nepýta. Pod názvom má „zapísal si ty";
  „Netýka sa ma" ju z rozpočtu vyberie. Claude ju vidí ako
  `concernsYou: "yes (you created it)"` a `createdByYou`.
- **Rodinný kalendár: „Týka sa ťa?"** — kalendár môže mať pri „Do času
  dňa" voľbu *Pýtať sa*. Pri každej jeho udalosti sú tlačidlá **Idem aj ja**
  (ráta sa do rozpočtu dňa) a **Netýka sa ma**, pri opakovanej aj pre celú
  sériu. V nedeľu a v pondelok ukáže Dnes kartu so všetkými nerozhodnutými
  udalosťami na týždeň na odkliknutie; Claude to v rannom rituáli prejde
  s tebou (`calendarToDecide`, `decide_calendar_event`). Do Google sa nič
  nezapisuje — rozhodnutia sú v tabuľke `calendar_event_choices` (migrácia
  0017) a v zálohe.
- **Odškrtne sa samo** — úloha, ktorá sa vždy stane (tréning), sa po
  skončení odškrtne sama: s hodinou na konci svojho bloku (hodina + odhad,
  bez odhadu 30 min), bez hodiny na konci dňa. Zapíše sa čas, keď sa vec
  stala, takže návyk aj prehľady ju zarátajú do správneho dňa. Zapína sa
  v menu úlohy („Odškrtne sa samo"), v pravidlách slovom `samo`
  (`trening = samo`) a cez MCP (`update_task` → `auto_complete`). Pri
  opakovanej úlohe platí pre celý reťazec. Keď sa tréning nekonal,
  odškrtni ho späť — ostane otvorený, ďalší týždeň sa odškrtne znova.
  Odškrtáva appka (po otvorení, po návrate do okna a každých 5 minút),
  cron pripomienok, widget aj `get_day`. Medzi prepadnuté sa taká úloha
  nedostane.
- **Fokus režim — „Začať" konečne niečo robí** — tlačidlo pri priorite
  dňa, na karte v telefóne, pri ďalšom kroku projektu, v „Čo teraz?"
  aj v detaile úlohy spustí fokus: obrazovka s ďalším krokom (prvou
  podúlohou), odpočtom podľa odhadu po minútach, tlačidlami Hotovo · Pauza ·
  +15 min a lištou „Teraz robíš" na každej obrazovke. „Zasekol som sa"
  ponúkne rozdeliť úlohu, zapísať najbližší 2-minútový krok alebo odložiť
  s dôvodom. Naraz beží jediná úloha; čas sa ráta v úsekoch
  (`focus_sessions`).
- **Notifikácia, keď vyprší odhad** — jedna na každý odhad, s tlačidlami
  „+15 min" a „Hotovo". Keď je appka otvorená, ukáže ju sama a server
  potom druhú neposiela.
- **Odhad vs. realita** — večerný rituál sa spýta na rozbehnutú úlohu,
  ukáže, koľko si bol dnes sústredený, a z posledných 30 dní povie, o koľko
  sa mýlia tvoje odhady. Rovnaká veta je v týždennej revízii.
- **Fokus pre Claude a widget** — MCP nástroje `start_focus`, `stop_focus`,
  `extend_focus` a fokus v `get_day`; widget Dnes ukáže rozbehnutú úlohu
  (Android 1.5.0).
- **Telefón v novom dizajne „Jedna karta"** — na telefóne je Dnes kopa
  kariet v plnej farbe (priorita dňa, po termíne, ostatné), pod ňou pravítko
  dňa a prepínač Karta | Deň s celou časovou osou. Lišta Dnes · Plán · + ·
  Inbox · Knižnica; Plán (týždeň a mesiac), Inbox po jednej veci, Knižnica,
  projekt a detail úlohy ako spodný hárok. Zachytenie na celú obrazovku
  s náhľadom karty, osou dňa a diktovaním. Počítač ostal v dizajne
  „Terminál". Návrhy v [docs/dizajn-android/](docs/dizajn-android/).
- **Android appka** — `.apk` (TWA) v [android/](android/), podpis cez
  `android/podpisat.ps1`, prepojenie so stránkou cez `assetlinks.json`.
- **Widgety a dlaždica** — Pravítko 4×2 (celý deň na jednom páse), Zapísať
  1×1 a Dnes 4×3 s odškrtávaním; farby z palety Samsungu (Android 12+),
  inak svetlá/tmavá podľa systému. Dlaždica „Zapísať úlohu" v rýchlych
  nastaveniach. Pripojenie v Nastaveniach → Telefón.
- **Notifikácie s tlačidlami** — pripomienka úlohy má „Hotovo" a „O hodinu";
  zhrnutie dňa 15 minút po poslednej hodine; večer pred písomkou pripomenie
  prípravu. Všetko sa dá vypnúť v Nastaveniach → Pripomienky.
- **Zdieľanie do appky** — odkaz alebo text z inej appky otvorí zachytenie
  s predvyplneným textom; skratka „Zapísať" pri podržaní ikony.

- **Claude (MCP)** — appka má vlastný MCP server s prihlásením cez OAuth.
  Claude na počítači, webe aj v mobile prečíta deň (úlohy, rozvrh, porady,
  udalosti, rozpočet času) a urobí s tebou ranný rituál. Pripojenie
  v Nastaveniach → Pripojené aplikácie, návod v [docs/MCP.md](docs/MCP.md).
- **Claude vie upravovať** — nielen vytvoriť a odškrtnúť: pri úlohe zmení
  názov, poznámku, termín, čas, odhad, prioritu, energiu, kontext, projekt,
  oblasť, predmet aj štítky; hotovú či zahodenú vráti späť. Udalosti, písomky
  a deadliny vytvorí aj upraví (deň, čas, miesto, zrušenie, známka).

- **Prezývky predmetov** — v Nastaveniach → Predmety si ku každému predmetu
  dopíšeš, ako mu hovoríš („matika", „nj"), a zachytenie ho podľa toho
  priradí. Bežné meno jazyka („nemčina", „angličtina", „slovenčina") appka
  pozná sama, s diakritikou aj bez nej, v každom páde.

- **Celý Google Kalendár** — appka číta všetky tvoje kalendáre, nielen
  hlavný: rodinný, zdieľané aj sviatky. Udalosti sú na Dnes, v Týždni aj
  v Mesiaci (viacdňové ako pruh) a Claude ich vidí cez `get_day`
  a `get_upcoming`. Pri každej je kalendár a farba (aj vlastná farba
  udalosti ako kategória), miesto, popis, druh (narodeniny, z Gmailu…),
  voľný či obsadený čas, kto ju pridal, hostia s odpoveďami, opakovanie,
  pripomienky a odkaz do Google aj na videohovor. V Nastaveniach si pri
  každom kalendári vyberieš, či sa ukazuje a či sa ráta do času dňa;
  predvolene sa ráta len hlavný. Popis v [docs/KALENDAR.md](docs/KALENDAR.md).

### Zmenené

- **Rozvrh cez víkend** — od soboty sa otvorí už týždeň, ktorý príde, nie
  ten, čo práve skončil. Šípka späť ho stále ukáže.
- **Písomka ide za svojou hodinou** — keď sa v rozvrhu hodina predmetu
  presunie (suplovanie), stiahnutie rozvrhu posunie aj písomku, a s ňou aj
  učebňu, ak miesto písomky bolo učebňou hodiny.

### Opravené

- **Projekt s viacslovným menom v zachytení** — `+3D tlaciaren` zaradilo
  úlohu do projektu „3D", lebo značka končila na prvej medzere. Teraz sa za
  `+` hľadá celé meno existujúceho projektu, bez ohľadu na diakritiku
  a veľkosť písmen; medzera, spojovník aj podčiarkovník platia rovnako
  a pri projektoch „3D" aj „3D tlačiareň" vyhrá dlhší, ak je celý napísaný.
- **Úprava písomky ju odpájala od hodiny** — stačilo ju v detaile
  premenovať a ostala s pevným časom: rozvrh ju už neposúval a rozpočet dňa
  ju rátal dvakrát (ako školu aj ako udalosť). Teraz ostáva na hodine, kým
  sa jej čas ručne nezmení.
- **Prečo zlyhalo stiahnutie rozvrhu** — pri chybe `502` je dôvod v logu
  aj v odpovedi cronu (chyba spojenia, stav a hlavičky odpovede, čo prišlo
  namiesto kalendára). Keď EduPage pošle HTML stránku namiesto kalendára,
  hláška to povie rovno, nie „v odbere nie je ani jedna hodina".

## [1.0.0] - 2026-09-27

Prvé verejné vydanie. Appka sa od augusta 2026 denne používa; toto je stav,
v ktorom si ju môže nasadiť aj niekto iný.

### Pribudlo

- **Úlohy s dvoma dátumami** — *naplánované na* (kedy to idem robiť) a *termín*
  (dokedy to musí byť hotové). Priorita, odhad času, energia, kontext, štítky,
  podúlohy, rozdelenie rozrobenej úlohy na hotové a zvyšok.
- **Dnes · Týždeň · Mesiac** — plán dňa s prioritou dňa, WIP limitom
  a rozpočtom času (úlohy, porady, škola a udalosti proti dostupným hodinám);
  týždeň s presúvaním a záťažou dní; mesiac ako súvislá mriežka s viacdňovými
  udalosťami ako pásmi.
- **Rýchle zachytenie** so slovenským parsovaním (`v piatok` vs. `do piatku`,
  čas, `!1`, `@kontext`, `#štítok`, `+projekt`, odhad, energia, školské slová),
  pravidlá, ktoré úlohe doplnia štítky, kontext či oblasť, a klávesnica
  s command paletou.
- **Inbox** ako triedička na jedno rozhodnutie naraz.
- **Projekty, oblasti, „Čaká sa na", „Niekedy"** — štruktúra nad úlohami.
- **Anti-prokrastinácia** — počítadlo odkladov s blokujúcim rozhodnutím,
  „Čo teraz?", ktoré ponúkne jednu úlohu podľa času a energie.
- **Rituály** — ranný plán, večerný shutdown s denníkom, týždenná a mesačná
  revízia so štatistikami a prehľadom dokončeného.
- **Návyky** so sériami na týždne a **opakované úlohy** (denne, dni v týždni,
  deň v mesiaci).
- **Nápady** — kanban zrenia, inkubátor, automatické zhnitie, povýšenie na
  projekt.
- **Učenie** — piliere, zručnosti, míľniky a lekcia z dokončenej úlohy.
- **Šablóny**, obojsmerné odkazy `[[…]]`, **archív** s vrátením
  a fulltextovým vyhľadávaním bez ohľadu na diakritiku, **export** všetkých
  dát do jedného JSON.
- **Školský rozvrh** — import z EduPage (Webcal), výber skupín, suplovanie
  z odberu aj ručne, prázdniny a štátne sviatky, úlohy a domáce úlohy pri
  hodinách, škola v rozpočte dňa.
- **Udalosti a deadliny** — písomky, skúšania, termíny, viacdňové udalosti;
  čas z rozvrhu, známka, návrh plánu prípravy na písomku, posun prípravy
  s udalosťou. Udalosti sú aj v exporte a vo vyhľadávaní.
- **Pripomienky** cez Web Push — úlohy s hodinou, udalosti (večer vopred,
  ráno, hodinu vopred) a dni prípravy; plánovač volá externý cron.
- **Google Kalendár** (len čítanie) — porady v pláne dňa a v rozpočte času.
- **Miesta** — kontext spojený s adresou; „som tu" podľa polohy nájde
  najbližšie miesto a jeho kontext. Poloha sa číta len na požiadanie.
- **PWA** — inštalácia na telefón, offline zachytenie cez frontu v prehliadači,
  naposledy načítané obrazovky bez signálu; voliteľné `.apk` (TWA).
- **Prihlásenie cez Google** so zoznamom povolených e-mailov
  (`ALLOWED_EMAILS`); viac ľudí na jednom nasadení, každý s vlastnými dátami.
- **Nasadenie** na Vercel + Neon + cron-job.org v bezplatných plánoch;
  migrácie dobehnú samy pri produkčnom nasadení a brána nepustí von kód,
  ktorému chýba migrácia. Návod v [docs/NASADENIE.md](docs/NASADENIE.md)
  a [docs/DEPLOY.md](docs/DEPLOY.md).
- **Licencia MIT.**

### Známe obmedzenia

- Rozhranie je len po slovensky.
- Stavané pre jedného človeka alebo pár ľudí zo zoznamu povolených e-mailov,
  nie ako verejná služba s registráciou.
- Automatická synchronizácia rozvrhu zvláda jedného človeka na nasadenie.
- Offline sa dá len zachytávať nové úlohy a prezerať naposledy načítané
  obrazovky; úpravy potrebujú pripojenie.

---

<p align="right"><a href="#zoznam-zmien">SK</a> · <b>EN</b></p>

# Changelog

All notable changes to this project. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- **Family calendar: "Does this concern you?"** — a calendar's time-budget
  setting can be *Ask*. Each of its events gets **I'm going too** (counts in
  the day's budget) and **Not mine**, also for a whole recurring series. On
  Sunday and Monday the Today screen lists the week's undecided events; the
  MCP morning ritual covers them too (`calendarToDecide`,
  `decide_calendar_event`). Nothing is written to Google; choices live in
  `calendar_event_choices` (migration 0017) and in the export.
- **Checks itself off** — a task that always happens (training) is marked
  done automatically once it is over: at the end of its block (time +
  estimate, 30 min without one), or at the end of its day without a time.
  `completed_at` gets the moment it happened, so habits and reviews count
  the right day. Toggle in the task menu, the `samo` rule token, or MCP
  `update_task` → `auto_complete`; for recurring tasks it applies to the
  whole chain. Uncheck it when it did not happen — it then stays open.
- **Focus mode — „Začať" finally does something** — the Start button
  (priority of the day, phone card, project next step, „Čo teraz?", task
  detail) starts a focus: a screen with the next step, a minute-based
  countdown from the estimate, Done · Pause · +15 min, a „Teraz robíš" bar
  on every screen, and a „stuck" flow (split, 2-minute first step,
  postpone with a reason). One task at a time, time kept in sessions.
- **Notification when the estimate runs out** — one per estimate, with
  „+15 min" and „Hotovo" buttons; no duplicate when the open app already
  showed it.
- **Estimate vs reality** — the evening shutdown asks about a running
  focus, shows today's focused time and how far off your estimates were
  over the last 30 days; the weekly review shows the same sentence.
- **Focus for Claude and the widget** — MCP tools `start_focus`,
  `stop_focus`, `extend_focus`, focus in `get_day`; the Today widget shows
  the running task (Android 1.5.0).
- **Claude (MCP)** — the app has its own MCP server with OAuth sign-in.
  Claude on desktop, web and mobile reads your day (tasks, timetable,
  meetings, events, time budget) and runs the morning routine with you.
  Connect under Nastavenia → Pripojené aplikácie; details in
  [docs/MCP.md](docs/MCP.md) (Slovak).
- **Claude can edit** — not just create and tick off: it changes a task's
  title, note, due date, time, estimate, priority, energy, context, project,
  area, subject and tags, and reopens done or dropped tasks. It creates and
  edits events, exams and deadlines (day, time, place, cancel, grade).

- **Subject nicknames** — under Nastavenia → Predmety you add what you call
  each subject ("matika", "nj") and quick capture assigns it. The everyday
  name of a language subject ("nemčina", "angličtina", "slovenčina") is
  recognised out of the box, with or without diacritics, in any case form.

- **All of Google Calendar** — the app reads all your calendars, not just
  the primary one: family, shared and holidays. Events show in Today, Week
  and Month (multi-day ones as bars) and Claude sees them via `get_day` and
  `get_upcoming`. Each carries its calendar and colour (an event's own
  colour as a category), place, description, kind (birthday, from Gmail…),
  free or busy, who added it, guests with their replies, recurrence,
  reminders and links to Google and the video call. In Settings you choose
  per calendar whether it is shown and whether it counts toward the day's
  time; by default only the primary one counts. Details in
  [docs/KALENDAR.md](docs/KALENDAR.md) (Slovak).

### Changed

- **Timetable on weekends** — from Saturday on, the timetable opens on the
  coming week instead of the one that just ended. The back arrow still
  shows it.
- **Exams follow their lesson** — when a subject's lesson moves in the
  timetable (a substitution), syncing the timetable moves the exam too,
  along with the classroom when the exam's place was the lesson's room.

### Fixed

- **Multi-word project names in quick capture** — `+3D tlaciaren` filed the
  task under a project called "3D" because the marker stopped at the first
  space. The text after `+` is now matched against the full names of
  existing projects, ignoring diacritics and case; a space, hyphen or
  underscore all count as the same separator, and with both "3D" and
  "3D tlačiareň" the longer one wins when it is written out in full.
- **Editing an exam detached it from its lesson** — just renaming it left
  it with a fixed time: the timetable no longer moved it and the day's time
  budget counted it twice (as school and as an event). It now stays on the
  lesson until its time is changed by hand.
- **Why the timetable download failed** — on a `502` the reason is in the
  log and in the cron response (connection error, response status and
  headers, what came instead of a calendar). When EduPage sends an HTML
  page instead of a calendar, the message says so instead of "no lessons
  in the feed".

## [1.0.0] - 2026-09-27

First public release. The app has been in daily use since August 2026; this
is the state in which someone else can deploy it too.

### Added

- **Tasks with two dates** — *planned for* (when I'll work on it) and *due*
  (when it must be done). Priority, time estimate, energy, context, tags,
  subtasks, splitting a half-done task into the done part and the rest.
- **Today · Week · Month** — a day plan with a priority of the day, a WIP
  limit and a time budget (tasks, meetings, school and events against the
  available hours); a week with drag & drop and daily load; a month grid with
  multi-day events as bars.
- **Quick capture** with Slovak natural-language parsing (`v piatok` vs.
  `do piatku`, time, `!1`, `@context`, `#tag`, `+project`, estimate, energy,
  school words), rules that fill in tags, context or area, and a
  keyboard-first UI with a command palette.
- **Inbox** as a one-decision-at-a-time triage.
- **Projects, areas, waiting for, someday.**
- **Anti-procrastination** — a postpone counter with a blocking decision, and
  "What now?", which offers a single task for your time and energy.
- **Rituals** — morning plan, evening shutdown with a journal, weekly and
  monthly reviews with statistics and a list of what got done.
- **Habits** with week-based streaks and **recurring tasks** (daily, weekdays,
  day of month).
- **Ideas** — a maturity kanban, an incubator, automatic fading, promotion to
  a project.
- **Learning** — pillars, skills, milestones and a lesson from a finished
  task.
- **Templates**, two-way `[[links]]`, an **archive** with restore and
  accent-insensitive full-text search, and a full **JSON export**.
- **School timetable** — EduPage (Webcal) import, class-group selection,
  substitutions from the feed or by hand, holidays and public holidays,
  homework attached to lessons, school time in the day budget.
- **Events and deadlines** — exams, oral exams, deadlines, multi-day events;
  times from the timetable, grades, a suggested exam-prep plan that moves with
  the event. Events are included in export and search.
- **Reminders** via Web Push — timed tasks, events (evening before, morning,
  an hour before) and prep days; the scheduler is called by an external cron.
- **Google Calendar** (read-only) — meetings in the day plan and time budget.
- **Places** — a context linked to an address; "I'm here" uses your location
  to find the nearest place and its context. Location is read only on request.
- **PWA** — installable on a phone, offline capture through an in-browser
  queue, recently loaded screens without signal; optional `.apk` (TWA).
- **Google sign-in** with an email allowlist (`ALLOWED_EMAILS`); several
  people per deployment, each with their own data.
- **Deployment** on Vercel + Neon + cron-job.org free tiers; migrations run
  automatically on production deploys and a gate blocks code whose migration
  hasn't been applied. Guides: [docs/DEPLOY.md](docs/DEPLOY.md) (English),
  [docs/NASADENIE.md](docs/NASADENIE.md) (Slovak).
- **MIT license.**

### Known limitations

- The UI is Slovak only.
- Built for one person or a few people on an allowlist, not as a public
  service with sign-up.
- Automatic timetable sync supports one person per deployment.
- Offline you can only capture new tasks and view recently loaded screens;
  edits need a connection.

[Nevydané]: https://github.com/Richinino/task-manager/compare/v1.0.0...HEAD
[Unreleased]: https://github.com/Richinino/task-manager/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/Richinino/task-manager/releases/tag/v1.0.0
