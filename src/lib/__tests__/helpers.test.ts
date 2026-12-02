import { hm, onDutyAmount, onDutyWhen } from "../on-duty";
import { describe, expect, it } from "vitest";
import { countWorkingDays } from "../working-days";
import { formatMinutes, workedMs } from "../attendance";
import { normalizeCode, newPasswordSchema } from "../auth/rules";
import { formatDate, hhmm } from "../dates";

const MON_SAT = [1, 2, 3, 4, 5, 6];

describe("countWorkingDays", () => {
  it("skips Sunday (2026-11-22 is a Sunday)", () => {
    expect(countWorkingDays("2026-11-21", "2026-11-23", MON_SAT, new Set())).toBe(2);
  });
  it("skips public holidays", () => {
    expect(countWorkingDays("2026-11-23", "2026-11-25", MON_SAT, new Set(["2026-11-24"]))).toBe(2);
  });
  it("returns 0 for end before start or bad input", () => {
    expect(countWorkingDays("2026-11-25", "2026-11-23", MON_SAT, new Set())).toBe(0);
    expect(countWorkingDays("bad", "2026-11-23", MON_SAT, new Set())).toBe(0);
  });
  it("counts a single working day", () => {
    expect(countWorkingDays("2026-11-23", "2026-11-23", MON_SAT, new Set())).toBe(1);
  });
});

describe("workedMs", () => {
  const at = (hm: string) => `2026-11-23T${hm}:00+05:30`;
  it("subtracts the gap between pairs (unpaid time)", () => {
    const ev = [
      { type: "check_in" as const, at: at("09:30") },
      { type: "check_out" as const, at: at("12:00") },
      { type: "check_in" as const, at: at("13:00") },
      { type: "check_out" as const, at: at("17:00") },
    ];
    expect(workedMs(ev, 0) / 60000).toBe(150 + 240);
  });
  it("counts an open check-in up to now", () => {
    const ev = [{ type: "check_in" as const, at: at("09:30") }];
    expect(workedMs(ev, Date.parse(at("10:00"))) / 60000).toBe(30);
  });
});

describe("formatting", () => {
  it("formats minutes", () => {
    expect(formatMinutes(450)).toBe("7h 30m");
    expect(formatMinutes(null)).toBe("—");
  });
  it("formats dates without timezone drift", () => {
    expect(formatDate("2026-11-01")).toBe("1 Nov 2026");
    expect(hhmm("09:40:00")).toBe("09:40");
  });
});

describe("login rules", () => {
  it("normalises short codes", () => {
    expect(normalizeCode(" mla-2 ")).toBe("MLA-0002");
    expect(normalizeCode("mle1")).toBe("MLE-0001");
  });
  it("enforces password rules", () => {
    expect(newPasswordSchema.safeParse("abcdefg1").success).toBe(true);
    expect(newPasswordSchema.safeParse("abcdefgh").success).toBe(false);
    expect(newPasswordSchema.safeParse("a1").success).toBe(false);
  });
});

import { lateDeduction } from "../month-summary";

describe("lateDeduction (3 lates = half a day, per month)", () => {
  it("follows 3-5 = 0.5, 6-8 = 1", () => {
    expect(lateDeduction(0, 3)).toEqual({ deductedDays: 0, untilNext: 3 });
    expect(lateDeduction(2, 3)).toEqual({ deductedDays: 0, untilNext: 1 });
    expect(lateDeduction(3, 3)).toEqual({ deductedDays: 0.5, untilNext: 3 });
    expect(lateDeduction(5, 3)).toEqual({ deductedDays: 0.5, untilNext: 1 });
    expect(lateDeduction(6, 3)).toEqual({ deductedDays: 1, untilNext: 3 });
  });
});

describe("on duty helpers", () => {
  it("formats times as 12-hour clock", () => {
    expect(hm("09:30:00")).toBe("9:30 am");
    expect(hm("12:05")).toBe("12:05 pm");
    expect(hm("00:15")).toBe("12:15 am");
    expect(hm(null)).toBe("—");
  });
  it("describes when", () => {
    expect(onDutyWhen({ unit: "hours", start_date: "2026-12-03", end_date: "2026-12-03", start_time: "10:00:00", end_time: "13:30:00" })).toBe(
      "3 Dec 2026, 10:00 am–1:30 pm",
    );
    expect(onDutyWhen({ unit: "days", start_date: "2026-12-03", end_date: "2026-12-03", start_time: null, end_time: null })).toBe("3 Dec 2026");
    expect(onDutyWhen({ unit: "days", start_date: "2026-12-03", end_date: "2026-12-05", start_time: null, end_time: null })).toBe("3 Dec 2026 – 5 Dec 2026");
  });
  it("describes the amount", () => {
    expect(onDutyAmount({ unit: "hours", days: null, minutes: 90 })).toBe("1h 30m");
    expect(onDutyAmount({ unit: "hours", days: null, minutes: 120 })).toBe("2h");
    expect(onDutyAmount({ unit: "days", days: 1, minutes: null })).toBe("1 day");
    expect(onDutyAmount({ unit: "days", days: 2.0, minutes: null })).toBe("2 days");
  });
});
