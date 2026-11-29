import { describe, expect, it } from "vitest";

import { autoCompleteLabel, autoCompleteMoment, isAutoCompleteDue } from "./auto-complete";

const TZ = "Europe/Bratislava";

const task = (over: Partial<Parameters<typeof autoCompleteMoment>[0]> = {}) => ({
  plannedDate: "2026-11-24",
  plannedTime: null,
  estimateMin: null,
  allDay: false,
  ...over,
});

describe("autoCompleteMoment", () => {
  it("bez dňa nemá kedy", () => {
    expect(autoCompleteMoment(task({ plannedDate: null }), TZ)).toBeNull();
  });

  it("s hodinou a odhadom: na konci bloku, v pásme používateľa", () => {
    // 17:00 + 90 min = 18:30 miestneho času = 17:30 UTC v novembri.
    const m = autoCompleteMoment(task({ plannedTime: "17:00:00", estimateMin: 90 }), TZ);
    expect(m?.dueAt.toISOString()).toBe("2026-11-24T17:30:00.000Z");
    expect(m?.completedAt.toISOString()).toBe("2026-11-24T17:30:00.000Z");
  });

  it("s hodinou bez odhadu: dĺžka ako na osi dňa (30 min)", () => {
    const m = autoCompleteMoment(task({ plannedTime: "17:00" }), TZ);
    expect(m?.dueAt.toISOString()).toBe("2026-11-24T16:30:00.000Z");
  });

  it("letný čas sa počíta správne", () => {
    const m = autoCompleteMoment(
      task({ plannedDate: "2026-07-14", plannedTime: "17:00", estimateMin: 60 }),
      TZ,
    );
    expect(m?.dueAt.toISOString()).toBe("2026-07-14T16:00:00.000Z");
  });

  it("bez hodiny: koniec dňa, zapíše sa posledná sekunda toho dňa", () => {
    const m = autoCompleteMoment(task(), TZ);
    expect(m?.dueAt.toISOString()).toBe("2026-11-24T23:00:00.000Z");
    expect(m?.completedAt.toISOString()).toBe("2026-11-24T22:59:59.000Z");
  });

  it("celodenná ignoruje hodinu a končí s dňom", () => {
    const m = autoCompleteMoment(task({ allDay: true, plannedTime: "10:00" }), TZ);
    expect(m?.dueAt.toISOString()).toBe("2026-11-24T23:00:00.000Z");
  });

  it("blok cez polnoc sa zarazí na konci svojho dňa", () => {
    const m = autoCompleteMoment(task({ plannedTime: "23:30", estimateMin: 120 }), TZ);
    expect(m?.dueAt.toISOString()).toBe("2026-11-24T23:00:00.000Z");
  });
});

describe("isAutoCompleteDue", () => {
  const trening = task({ plannedTime: "17:00", estimateMin: 90 });

  it("počas tréningu ešte nie", () => {
    expect(isAutoCompleteDue(trening, TZ, new Date("2026-11-24T17:29:59Z"))).toBe(false);
  });

  it("na konci bloku áno", () => {
    expect(isAutoCompleteDue(trening, TZ, new Date("2026-11-24T17:30:00Z"))).toBe(true);
  });

  it("úloha bez hodiny čaká do polnoci", () => {
    expect(isAutoCompleteDue(task(), TZ, new Date("2026-11-24T22:00:00Z"))).toBe(false);
    expect(isAutoCompleteDue(task(), TZ, new Date("2026-11-25T06:00:00Z"))).toBe(true);
  });

  it("bez dňa nikdy", () => {
    expect(isAutoCompleteDue(task({ plannedDate: null }), TZ, new Date("2030-01-01"))).toBe(false);
  });
});

describe("autoCompleteLabel", () => {
  it("povie, kedy sa to stane", () => {
    expect(autoCompleteLabel(task({ plannedTime: "17:00:00", estimateMin: 90 }))).toBe("o 18:30");
    expect(autoCompleteLabel(task())).toBe("na konci dňa");
    expect(autoCompleteLabel(task({ allDay: true, plannedTime: "10:00" }))).toBe("na konci dňa");
  });
});
