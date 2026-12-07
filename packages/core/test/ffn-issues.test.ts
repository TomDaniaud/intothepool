import { FfnError } from "@intothepool/ffn";
import { describe, expect, it, vi } from "vitest";
import type { Database } from "../src/db/client";
import {
  createFfnIssueRecorder,
  FFN_ISSUE_KINDS,
  findRoundGap,
  issueFromError,
  ROUND_MISSING_AFTER_MS,
} from "../src/ffn-issues";

const URL =
  "https://www.liveffn.com/cgi-bin/resultats.php?competition=95411&langue=fra&go=epreuve&epreuve=12";

describe("issueFromError", () => {
  it("reprend code, statut, message et URL d'une FfnError", () => {
    const issue = issueFromError({
      source: "liveffn",
      operation: "getResults",
      url: URL,
      error: new FfnError("HTTP", "Réponse HTTP 502", { url: URL, status: 502 }),
    });
    expect(issue).toEqual({
      source: "liveffn",
      kind: "HTTP",
      resource: URL,
      operation: "getResults",
      message: "Réponse HTTP 502",
      status: 502,
    });
  });

  it("regroupe les refus du disjoncteur sous une seule ressource", () => {
    const issue = issueFromError({
      source: "liveffn",
      operation: "getHeats",
      url: URL,
      error: new FfnError("BLOCKED", "Source en pause", { url: URL }),
    });
    expect(issue.resource).toBe("liveffn:disjoncteur");
    // Un vrai 403 garde son URL
    const real = issueFromError({
      source: "liveffn",
      operation: "getHeats",
      url: URL,
      error: new FfnError("BLOCKED", "Accès refusé", { url: URL, status: 403 }),
    });
    expect(real.resource).toBe(URL);
  });

  it("classe une exception quelconque en UNKNOWN, et sans URL sous l'opération", () => {
    const issue = issueFromError({
      source: "extranat",
      operation: "getPerformances",
      url: undefined,
      error: new TypeError("x is undefined"),
    });
    expect(issue).toMatchObject({
      kind: "UNKNOWN",
      resource: "extranat:getPerformances",
      message: "x is undefined",
      status: null,
    });
  });

  it("couvre tous les codes d'erreur du client FFN", () => {
    for (const code of [
      "NETWORK",
      "TIMEOUT",
      "HTTP",
      "BLOCKED",
      "NOT_FOUND",
      "COMPETITION_CLOSED",
      "SOURCE_CHANGED",
    ] as const) {
      expect(FFN_ISSUE_KINDS[code]).toBeDefined();
    }
  });
});

describe("findRoundGap", () => {
  const race = { distance: 50, stroke: "BRASSE", gender: "M", relayLegs: null };
  const now = new Date("2026-12-06T18:00:00Z");
  const event = {
    race,
    round: "Finale directe",
    category: null,
    label: "50 Brasse Messieurs Finale directe",
    startsAt: new Date("2026-12-06T17:30:00Z"),
  };
  const group = (category: string | null, results = 3) => ({
    race,
    round: "Finale directe",
    category,
    label: `50 Brasse Messieurs - Finale directe${category ? ` ${category}` : ""}`,
    results: Array.from({ length: results }),
  });

  it("ne signale rien quand le tour est trouvé", () => {
    expect(findRoundGap(event, [group(null)], URL, now)).toBeNull();
  });

  it("signale un tour publié sous d'autres catégories (Maîtres : C1, C2…), même tout juste passé", () => {
    const gap = findRoundGap(event, [group("C1"), group("C2"), group("C3", 0)], URL, now);
    expect(gap).toMatchObject({
      source: "liveffn",
      kind: "ROUND_MISMATCH",
      resource: `${URL}#50 Brasse Messieurs Finale directe`,
      operation: "getResults",
    });
    expect(gap?.message).toContain("C1");
    expect(gap?.message).toContain("C2");
    expect(gap?.details).toMatchObject({ published: expect.arrayContaining([group("C1").label]) });
  });

  it("ne confond pas un autre tour de la même nage avec un rapprochement raté", () => {
    const finale = { ...event, round: "Finale A", label: "50 Brasse Messieurs Finale A" };
    const series = { ...group(null), round: "Séries" };
    expect(findRoundGap(finale, [series], URL, now)).toBeNull();
  });

  it("signale un tour toujours absent longtemps après son départ", () => {
    const old = { ...event, startsAt: new Date(now.getTime() - ROUND_MISSING_AFTER_MS - 60_000) };
    const other = { ...group(null), race: { ...race, stroke: "DOS" } };
    expect(findRoundGap(old, [other], URL, now)).toMatchObject({ kind: "ROUND_MISSING" });
    // Tout juste passé : simplement pas encore publié
    expect(findRoundGap(event, [other], URL, now)).toBeNull();
    // Sans heure de départ connue : rien à conclure
    expect(findRoundGap({ ...old, startsAt: null }, [other], URL, now)).toBeNull();
  });
});

/** Base factice : capture les lignes passées à insert().values().onConflictDoUpdate() */
function fakeDb(fail = false) {
  const inserted: unknown[][] = [];
  const db = {
    insert: () => ({
      values: (rows: unknown[]) => ({
        onConflictDoUpdate: async () => {
          if (fail) throw new Error("base indisponible");
          inserted.push(rows);
        },
      }),
    }),
  };
  return { db: db as unknown as Database, inserted };
}

describe("createFfnIssueRecorder", () => {
  const issue = {
    source: "liveffn" as const,
    kind: "TIMEOUT" as const,
    resource: URL,
    operation: "getResults",
    message: "Délai dépassé",
  };

  it("regroupe les répétitions et écrit une ligne par ressource", async () => {
    const { db, inserted } = fakeDb();
    const recorder = createFfnIssueRecorder(db, "sync");
    recorder.record(issue);
    recorder.record(issue);
    recorder.record({ ...issue, resource: `${URL}0` });
    await recorder.flush();
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toHaveLength(2);
    expect(inserted[0]?.[0]).toMatchObject({
      source: "liveffn",
      kind: "TIMEOUT",
      resource: URL,
      context: "sync",
      count: 2,
    });
    // Tampon vidé : un second flush n'écrit rien
    await recorder.flush();
    expect(inserted).toHaveLength(1);
  });

  it("n'écrit rien sans échec et ne lève jamais", async () => {
    const empty = fakeDb();
    await createFfnIssueRecorder(empty.db, "web").flush();
    expect(empty.inserted).toHaveLength(0);

    const onFlushError = vi.fn();
    const failing = createFfnIssueRecorder(fakeDb(true).db, "web", onFlushError);
    failing.record(issue);
    await expect(failing.flush()).resolves.toBeUndefined();
    expect(onFlushError).toHaveBeenCalledOnce();
  });
});
