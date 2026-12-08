import { describe, expect, it } from "vitest";
import { commuterTrains } from "@delay-pool/rail-resolver";
import { coverWindow, hm, laterSlots } from "./schedule";

describe("cover opening times", () => {
  it("matches the job's commuter windows", () => {
    // Monday 7 Dec 2026 and Saturday 5 Dec 2026, every 10 minutes.
    for (const [date, weekday] of [["2026-12-07", true], ["2026-12-05", false]] as const) {
      for (const dir of ["up", "down"] as const) {
        const route = dir === "up" ? { from: "WHI", to: "VIC" } : { from: "VIC", to: "WHI" };
        const [a, b] = coverWindow(dir, weekday);
        for (let m = 0; m < 1440; m += 10) {
          if (m === b) continue; // the job also takes a train at exactly the window's end
          expect(commuterTrains(route, `${date}T${hm(m)}`), `${date} ${dir} ${hm(m)}`).toBe(m >= a && m < b);
        }
      }
    }
  });

  it("lists homebound hours with their opening time on a weekday morning", () => {
    const slots = laterSlots("down", { minutes: 9 * 60 + 15, weekday: true, tomorrowWeekday: true }, new Set());
    expect(slots.map((s) => `${hm(s.from)}-${hm(s.to)} opens ${hm(s.opensAt)}-${hm(s.opensBy)}`)).toEqual([
      "16:00-16:59 opens 12:00-13:00",
      "17:00-17:59 opens 13:00-14:00",
      "18:00-18:59 opens 14:00-15:00",
      "19:00-19:59 opens 15:00-16:00",
      "20:00-20:59 opens 16:00-17:00",
    ]);
  });

  it("keeps an hour listed until its last train could have opened (8 Dec: 13:05, the 17:00 hour not yet open)", () => {
    const slots = laterSlots("down", { minutes: 13 * 60 + 5, weekday: true, tomorrowWeekday: true }, new Set([16]));
    expect(slots[0]).toMatchObject({ from: 17 * 60, opensAt: 13 * 60, opensBy: 14 * 60 });
  });

  it("drops hours that already have cover, and hours whose opening passed long ago", () => {
    const slots = laterSlots("down", { minutes: 14 * 60 + 10, weekday: true, tomorrowWeekday: true }, new Set([16, 17]));
    expect(slots.map((s) => hm(s.from))).toEqual(["18:00", "19:00", "20:00"]);
  });

  it("points to tomorrow when today's window is over", () => {
    const [s] = laterSlots("up", { minutes: 11 * 60, weekday: true, tomorrowWeekday: false }, new Set());
    expect(s).toMatchObject({ day: "tomorrow", from: 8 * 60, opensAt: 4 * 60 });
  });
});
