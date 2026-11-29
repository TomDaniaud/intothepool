import { describe, expect, it } from "vitest";
import { summarizeSyncRun } from "../src/admin";

const base = {
  id: "r1",
  startedAt: new Date("2026-11-28T13:00:00Z"),
  finishedAt: new Date("2026-11-28T13:04:30Z"),
  ok: true,
  trigger: "cron-job.org",
};

describe("summarizeSyncRun", () => {
  it("résume un rapport complet", () => {
    const s = summarizeSyncRun({
      ...base,
      report: {
        list: { live: 3, finished: 9, removed: 0, toArchive: ["a", "b", "c"] },
        indexed: [{ id: "x", swimmers: 10 }],
        archived: [{ id: "a" }],
        histories: 2,
        errors: [{ id: "y", step: "index", message: "boom" }],
        blocked: true,
        blockedAfterRequests: 97,
        requests: { liveffn: 98, extranat: 4 },
        deferred: 5,
        closed: ["z"],
      },
    });
    expect(s).toMatchObject({
      durationMs: 270_000,
      liveffnRequests: 98,
      extranatRequests: 4,
      indexed: 1,
      archived: 1,
      deferred: 5,
      closed: 1,
      errors: 1,
      firstError: "index · y · boom",
      blocked: true,
      blockedAfterRequests: 97,
      toArchive: 2,
    });
  });

  it("tolère un passage en cours sans rapport", () => {
    const s = summarizeSyncRun({ ...base, finishedAt: null, ok: null, report: null });
    expect(s).toMatchObject({
      durationMs: null,
      liveffnRequests: null,
      indexed: 0,
      errors: 0,
      firstError: null,
      blocked: false,
      toArchive: null,
    });
  });
});
