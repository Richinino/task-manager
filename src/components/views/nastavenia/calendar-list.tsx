"use client";

import { useState, useTransition } from "react";

import { CalendarDot } from "@/components/calendar/calendar-dot";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { saveCalendarPref } from "@/server/actions/settings";

/**
 * Výber kalendárov — ktoré appka ukazuje a ktoré ráta do času dňa.
 *
 * Každý prepínač sa uloží hneď, ako ostatné nastavenia. Predvolené: ukazuje
 * sa, čo máš zapnuté v Google Kalendári, a do času dňa sa ráta len hlavný.
 */
export interface CalendarListRow {
  id: string;
  name: string;
  color: string | null;
  primary: boolean;
  show: boolean;
  budget: boolean;
  /** „Pýtať sa" — o každej udalosti rozhoduješ sám. */
  ask: boolean;
}

/** Čo z kalendára ide do času dňa. Tri stavy, uložené ako dve políčka. */
type BudgetMode = "all" | "none" | "ask";

const BUDGET_MODES: { value: BudgetMode; label: string }[] = [
  { value: "all", label: "Všetko" },
  { value: "ask", label: "Pýtať sa" },
  { value: "none", label: "Nič" },
];

function modeOf(calendar: { budget: boolean; ask: boolean }): BudgetMode {
  if (calendar.ask) return "ask";
  return calendar.budget ? "all" : "none";
}

function prefOf(mode: BudgetMode): { budget: boolean; ask: boolean } {
  return { budget: mode === "all", ask: mode === "ask" };
}

export function CalendarList({ calendars }: { calendars: readonly CalendarListRow[] }) {
  if (calendars.length === 0) {
    return (
      <p className="text-body text-fg-muted">
        Zoznam kalendárov sa teraz nepodarilo načítať. Skús obnoviť stránku.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-meta leading-relaxed text-fg-subtle">
        <strong className="font-medium text-fg-muted">Ukazovať</strong> — udalosti sú na Dnes, v
        Týždni, v Mesiaci aj pre Clauda. <strong className="font-medium text-fg-muted">Do času
        dňa</strong> — ich čas sa odráta z rozpočtu dňa. Rodinný či zdieľaný kalendár býva plný
        cudzích termínov, preto sa do času predvolene ráta len hlavný.{" "}
        <strong className="font-medium text-fg-muted">Pýtať sa</strong> — pri každej udalosti
        povieš, či ideš aj ty; v nedeľu a v pondelok ti Dnes ukáže celý týždeň na odkliknutie. Čo
        si do neho zapísal ty, sa ráta samo.
      </p>
      <ul className="flex flex-col divide-y divide-border rounded border border-border">
        {calendars.map((calendar) => (
          <CalendarRow key={calendar.id} calendar={calendar} />
        ))}
      </ul>
    </div>
  );
}

function CalendarRow({ calendar }: { calendar: CalendarListRow }) {
  const [show, setShow] = useState(calendar.show);
  const [mode, setMode] = useState<BudgetMode>(modeOf(calendar));
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function save(pref: { show?: boolean; budget?: boolean; ask?: boolean }, undo: () => void): void {
    setError(null);
    startTransition(async () => {
      const result = await saveCalendarPref(calendar.id, pref);
      if (!result.ok) {
        undo();
        setError(result.error);
      }
    });
  }

  const showId = `kalendar-ukazat-${calendar.id}`;
  const budgetId = `kalendar-cas-${calendar.id}`;

  return (
    <li className="flex flex-col gap-1.5 px-3 py-2.5">
      <div className="flex min-w-0 items-center gap-2">
        <CalendarDot color={calendar.color} />
        <span className="min-w-0 truncate text-body text-fg">{calendar.name}</span>
        {calendar.primary ? <span className="text-meta text-fg-subtle">· hlavný</span> : null}
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 pl-4">
        <label htmlFor={showId} className="flex min-h-11 items-center gap-2 text-body text-fg-muted sm:min-h-0">
          <Checkbox
            id={showId}
            checked={show}
            disabled={isPending}
            onCheckedChange={(value) => {
              const next = value === true;
              setShow(next);
              save({ show: next }, () => setShow(!next));
            }}
          />
          Ukazovať
        </label>
        <div
          role="radiogroup"
          aria-labelledby={budgetId}
          className="flex min-h-11 items-center gap-2 text-body text-fg-muted sm:min-h-0"
        >
          <span id={budgetId}>Do času dňa</span>
          <span className="inline-flex overflow-hidden rounded border border-border">
            {BUDGET_MODES.map((option) => {
              const active = mode === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={isPending || !show}
                  onClick={() => {
                    if (active) return;
                    const previous = mode;
                    setMode(option.value);
                    save(prefOf(option.value), () => setMode(previous));
                  }}
                  className={cn(
                    "min-h-11 px-2.5 text-meta transition-colors duration-100 sm:min-h-0 sm:py-1",
                    "border-l border-border first:border-l-0 disabled:opacity-45",
                    active ? "bg-surface-2 text-fg" : "text-fg-muted hover:bg-surface-2",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </span>
        </div>
      </div>
      {error ? <p className="pl-4 text-mini text-danger">{error}</p> : null}
    </li>
  );
}
