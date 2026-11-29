"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { useOutbox } from "@/components/pwa/outbox-provider";
import { settleAutoCompletes } from "@/server/actions/tasks";

/** Najkratší odstup dvoch kôl — `focus` a `visibilitychange` chodia v pároch. */
const MIN_GAP_MS = 60_000;
/** Kým je okno otvorené, skúsi to raz za toľkoto — tréning skončí aj vtedy, keď sa naň pozeráš. */
const INTERVAL_MS = 5 * 60_000;

/**
 * Odškrtne úlohy s „odškrtne sa samo", ktorým prešiel čas. Nič nevykresľuje.
 *
 * Beží po načítaní appky, po návrate do okna a raz za päť minút, kým je
 * okno vpredu. Keď sa niečo odškrtlo, obrazovka sa potichu dorovná
 * (`router.refresh()` — rozpísaný text ani otvorený panel to nezruší).
 *
 * Prečo z klienta a nie pri vykresľovaní stránky: zápis počas renderu
 * Next.js výslovne nechce. Server akcia je tá správna cesta — rovnako
 * ako dobiehanie opakovaných úloh v rannom pláne. Keď appka otvorená
 * nie je, postará sa o to cron pripomienok.
 */
export function AutoCompleteSweep(): null {
  const router = useRouter();
  const outbox = useOutbox();
  const online = outbox?.online ?? true;
  const lastRunRef = useRef(0);
  const runningRef = useRef(false);

  useEffect(() => {
    const sweep = (force: boolean): void => {
      if (!online || runningRef.current) return;
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (!force && now - lastRunRef.current < MIN_GAP_MS) return;
      lastRunRef.current = now;
      runningRef.current = true;
      settleAutoCompletes()
        .then((result) => {
          if (result.ok && result.data.completed > 0) router.refresh();
        })
        // Nevyšlo — skúsi sa pri ďalšom návrate. Nie je o čom hlásiť.
        .catch(() => {})
        .finally(() => {
          runningRef.current = false;
        });
    };

    sweep(lastRunRef.current === 0);

    const onReturn = (): void => sweep(false);
    const timer = window.setInterval(() => sweep(true), INTERVAL_MS);
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
    };
  }, [router, online]);

  return null;
}
