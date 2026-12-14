import { Users } from "lucide-react";

import { CalendarChoice } from "@/components/calendar/calendar-choice";
import { CalendarDot } from "@/components/calendar/calendar-dot";
import { calendarTimeLabel } from "@/components/calendar/calendar-event-item";
import { groupByStartDate } from "@/lib/calendar-review";
import { formatLongSk } from "@/lib/dates";
import { needsCalendarChoice, type CalendarEvent } from "@/lib/google-calendar";
import { pluralSk } from "@/lib/sk";
import { cn } from "@/lib/utils";

/**
 * „Týka sa ťa?" — týždenný prehľad kalendárov v režime „pýtať sa".
 *
 * V nedeľu a v pondelok (`familyReviewRange`) ukáže Dnes všetky udalosti
 * rodinného kalendára na najbližší týždeň a pri každej dve tlačidlá: idem aj
 * ja / netýka sa ma. Čo si označil, ide do rozpočtu svojho dňa.
 *
 * Kreslí sa len vtedy, keď niečo ešte čaká na rozhodnutie — rozhodnuté
 * udalosti sú v zozname tiež (zmeniť sa dá aj tu), ale samy kartu nedržia.
 * Posledným rozhodnutím karta zmizne: týždeň je naklikaný.
 */
export function FamilyWeek({
  events,
  todayIso,
  className,
}: {
  /** Udalosti z kalendárov „pýtať sa", ktoré zaberajú čas (`reviewableEvents`). */
  events: readonly CalendarEvent[];
  todayIso: string;
  className?: string;
}) {
  const waiting = events.filter(needsCalendarChoice).length;
  if (waiting === 0) return null;

  return (
    <section
      aria-labelledby="dnes-tyka-sa"
      className={cn("rounded-lg border border-border bg-surface", className)}
    >
      <div className="flex items-baseline justify-between gap-3 px-4 pb-1 pt-3">
        <h2 id="dnes-tyka-sa" className="label flex items-center gap-2 text-fg-muted">
          <Users aria-hidden="true" size={13} className="shrink-0" />
          Týka sa ťa?
        </h2>
        <span className="text-meta text-fg-subtle">
          {waiting} {pluralSk(waiting, "čaká", "čakajú", "čaká")}
        </span>
      </div>
      <p className="px-4 pb-2 text-meta text-fg-subtle">
        Rodinný kalendár na tento týždeň. Kam ideš aj ty, to sa zaráta do času tvojho dňa.
      </p>

      <ol className="flex flex-col border-t border-border">
        {groupByStartDate(events).map((day) => (
          <li key={day.date} className="border-b border-border last:border-b-0">
            <p className="px-4 pb-1 pt-2 text-meta font-medium text-fg-muted">
              {day.date === todayIso ? `Dnes · ${formatLongSk(day.date)}` : formatLongSk(day.date)}
            </p>
            <ul className="flex flex-col">
              {day.events.map((event) => (
                <li key={event.id} className="flex flex-col gap-1.5 px-4 pb-2.5 pt-1">
                  <div className="flex min-w-0 items-start gap-2">
                    <CalendarDot color={event.color} className="mt-1.5" />
                    <span className="shrink-0 font-mono text-xs tabular-nums text-fg-muted">
                      {calendarTimeLabel(event)}
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="min-w-0 text-sm text-fg">{event.title}</span>
                      <span className="min-w-0 truncate text-meta text-fg-subtle">
                        {[event.calendarName, event.location, event.createdBy && `pridal ${event.createdBy}`]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                  </div>
                  <CalendarChoice
                    eventId={event.id}
                    seriesKey={event.seriesKey}
                    mine={event.mine}
                    mineForSeries={event.mineForSeries}
                    mineAuto={event.mineAuto}
                    createdBySelf={event.createdBySelf}
                    compact
                    className="pl-4"
                  />
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
}
