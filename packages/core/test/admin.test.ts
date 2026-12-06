import { describe, expect, it } from "vitest";
import { assessLiveFfn, collectSyncErrors, summarizeSyncRun } from "../src/admin";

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

describe("assessLiveFfn", () => {
  const now = new Date("2026-12-06T20:30:00Z");
  const run = (h: number, extra: Partial<ReturnType<typeof summarizeSyncRun>> = {}) => ({
    ...summarizeSyncRun({
      id: `r${h}`,
      startedAt: new Date(now.getTime() - h * 3600_000 - 300_000),
      finishedAt: new Date(now.getTime() - h * 3600_000),
      ok: true,
      trigger: "cron",
      report: { requests: { liveffn: 121 } },
    }),
    ...extra,
  });

  it("OK quand le dernier passage est récent et complet", () => {
    const h = assessLiveFfn([run(0.2), run(1.2)], now);
    expect(h).toMatchObject({ tone: "ok", missedRuns: 0, lastRequests: 121, budget: 120 });
  });

  it("saturé quand le passage a dû reporter des compétitions", () => {
    const h = assessLiveFfn([run(0.2, { deferred: 1 }), run(1.2, { deferred: 1 }), run(2.2)], now);
    expect(h).toMatchObject({ tone: "saturated", lastDeferred: 1, saturatedRuns24h: 2 });
  });

  it("en retard quand aucun passage n'a fini depuis plus de 75 min", () => {
    const h = assessLiveFfn([run(2.5)], now);
    expect(h).toMatchObject({ tone: "late", missedRuns: 2 });
  });

  it("bloqué l'emporte, et le dernier succès reste connu", () => {
    const h = assessLiveFfn([run(0.2, { blocked: true, ok: false }), run(1.2)], now);
    expect(h.tone).toBe("blocked");
    expect(h.lastSuccessAt).toEqual(new Date(now.getTime() - 1.2 * 3600_000));
  });
});

describe("collectSyncErrors", () => {
  it("aplatit les erreurs des passages, plus récentes d'abord, dans la limite", () => {
    const at = new Date("2026-12-06T10:00:00Z");
    const errors = collectSyncErrors(
      [
        { startedAt: at, report: { errors: [{ id: "1", step: "index", message: "a" }] } },
        { startedAt: at, report: null },
        { startedAt: at, report: { errors: [{ message: "b" }, { message: "c" }] } },
      ],
      2,
    );
    expect(errors.map((e) => e.message)).toEqual(["a", "b"]);
    expect(errors[1]).toMatchObject({ step: null, id: null });
  });
});
