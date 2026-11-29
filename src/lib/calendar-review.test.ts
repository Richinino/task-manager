import { describe, expect, it } from "vitest";

import { familyReviewRange } from "./calendar-review";

describe("familyReviewRange", () => {
  // 29. 11. 2026 je nedeľa, 30. 11. pondelok.
  it("v nedeľu: od dneška do konca budúceho týždňa", () => {
    expect(familyReviewRange("2026-11-29", 1)).toEqual({ from: "2026-11-29", to: "2026-12-06" });
  });

  it("v pondelok: do nedele", () => {
    expect(familyReviewRange("2026-11-30", 1)).toEqual({ from: "2026-11-30", to: "2026-12-06" });
  });

  it("v utorok až sobotu sa nepýta", () => {
    for (const day of ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"]) {
      expect(familyReviewRange(day, 1)).toBeNull();
    }
  });

  it("týždeň od nedele: v sobotu a v nedeľu", () => {
    expect(familyReviewRange("2026-11-28", 0)).toEqual({ from: "2026-11-28", to: "2026-12-05" });
    expect(familyReviewRange("2026-11-29", 0)).toEqual({ from: "2026-11-29", to: "2026-12-05" });
    expect(familyReviewRange("2026-11-30", 0)).toBeNull();
  });
});
