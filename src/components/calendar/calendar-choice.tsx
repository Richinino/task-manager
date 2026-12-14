"use client";

import { useState, useTransition } from "react";
import { Check, X } from "lucide-react";

import { setCalendarEventChoice } from "@/server/actions/calendar";
import { cn } from "@/lib/utils";

/**
 * „Týka sa ma?" — dve tlačidlá pri udalosti z kalendára „pýtať sa".
 *
 * **Idem aj ja** započíta udalosť do času dňa, **Netýka sa ma** ju nechá
 * bokom a už sa nepýta. Opätovné ťuknutie na zvolené vráti udalosť na
 * „nerozhodnuté". Pri opakovanej udalosti sa dá rozhodnúť za celú sériu
 * („každú nedeľu obed") — jeden výskyt to potom vie ešte prebiť.
 *
 * Udalosť, ktorú si zapísal ty, má „Idem aj ja" zvolené samo (`mineAuto`).
 * „Netýka sa ma" ju z rozpočtu vyberie, ďalšie ťuknutie ju vráti späť.
 *
 * Stav sa prekreslí hneď; server akcia obnoví obrazovku (`revalidateViews`),
 * takže sa zmení aj rozpočet dňa.
 */
export interface CalendarChoiceProps {
  eventId: string;
  seriesKey: string | null;
  mine: boolean | null;
  mineForSeries: boolean;
  /** „Idem aj ja" platí samo — nikto nerozhodol a udalosť si zapísal ty. */
  mineAuto?: boolean;
  /** Udalosť si zapísal ty — bez rozhodnutia platí „idem aj ja". */
  createdBySelf?: boolean;
  /** Hustá verzia do stĺpca týždňa a karty na Dnes. */
  compact?: boolean;
  className?: string;
}

export function CalendarChoice({
  eventId,
  seriesKey,
  mine: initialMine,
  mineForSeries,
  mineAuto = false,
  createdBySelf = false,
  compact = false,
  className,
}: CalendarChoiceProps) {
  const [mine, setMine] = useState(initialMine);
  const [auto, setAuto] = useState(mineAuto);
  const [forSeries, setForSeries] = useState(mineForSeries);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function choose(next: boolean): void {
    const previous = mine;
    const previousAuto = auto;
    /*
      Ťuknutie na zvolené rozhodnutie zmaže. Pri vlastnej udalosti sa tým
      vráti na „idem" (samo), nie na „nerozhodnuté" — a ťuknutie na „Idem
      aj ja", ktoré už platí samo, ho len zapíše výslovne.
    */
    const value = previous === next && !auto ? null : next;
    const nextAuto = value === null && createdBySelf;
    setMine(nextAuto ? true : value);
    setAuto(nextAuto);
    setError(null);
    startTransition(async () => {
      const result = await setCalendarEventChoice({
        eventId,
        seriesKey,
        mine: value,
        forSeries: forSeries && seriesKey !== null,
      });
      if (!result.ok) {
        setMine(previous);
        setAuto(previousAuto);
        setError(result.error);
      }
    });
  }

  const button = (active: boolean) =>
    cn(
      "inline-flex items-center gap-1 rounded border px-2 transition-colors duration-100",
      compact ? "min-h-11 text-mini sm:min-h-0 sm:py-0.5" : "min-h-11 text-meta sm:min-h-0 sm:py-1",
      "disabled:opacity-45",
      active
        ? "border-accent bg-accent/10 text-fg"
        : "border-border text-fg-muted hover:border-border-strong hover:bg-surface-2",
    );

  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <div role="group" aria-label="Týka sa ťa táto udalosť?" className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          aria-pressed={mine === true}
          disabled={isPending}
          onClick={() => choose(true)}
          className={button(mine === true)}
        >
          <Check aria-hidden="true" size={compact ? 11 : 13} />
          Idem aj ja
        </button>
        <button
          type="button"
          aria-pressed={mine === false}
          disabled={isPending}
          onClick={() => choose(false)}
          className={button(mine === false)}
        >
          <X aria-hidden="true" size={compact ? 11 : 13} />
          Netýka sa ma
        </button>
        {seriesKey !== null ? (
          <label
            className={cn(
              "inline-flex min-h-11 items-center gap-1.5 text-fg-subtle sm:min-h-0",
              compact ? "text-mini" : "text-meta",
            )}
          >
            <input
              type="checkbox"
              checked={forSeries}
              disabled={isPending}
              onChange={(e) => setForSeries(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            celá séria
          </label>
        ) : null}
      </div>
      {error !== null ? <p className="text-mini text-danger">{error}</p> : null}
    </div>
  );
}
