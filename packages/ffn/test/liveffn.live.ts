/**
 * Test de fumée contre le vrai LiveFFN : détecte un changement de structure des pages.
 * Peu de requêtes, espacées (file d'attente de la librairie). Lancer avec : pnpm test:live
 */
import { describe, expect, it } from "vitest";
import { createFfnClient } from "../src/client";

const { liveffn } = createFfnClient({
  userAgent: "ffn-client/0.1.0 (smoke test)",
  concurrency: 1,
  minIntervalMs: 1000,
});

describe("LiveFFN en direct", () => {
  it("parcourt une compétition de bout en bout", async () => {
    const live = await liveffn.listCompetitions();
    const finished = await liveffn.listFinishedCompetitions();
    expect(live.length + finished.length).toBeGreaterThan(0);

    // Une compétition terminée récente a un programme et des résultats complets
    const target = finished.find((c) => c.level !== "DEPARTEMENTAL") ?? finished[0];
    expect(target).toBeDefined();
    const id = target?.id ?? "";

    const [participants, programme, index] = await Promise.all([
      liveffn.getParticipants(id),
      liveffn.getProgramme(id),
      liveffn.getResultsIndex(id),
    ]);
    expect(participants.length).toBeGreaterThan(0);
    expect(programme.flatMap((s) => s.events).length).toBeGreaterThan(0);
    expect(index.length).toBeGreaterThan(0);

    const first = index[0];
    const results = await liveffn.getResults(id, first?.eventId ?? "");
    expect(results.groups.flatMap((g) => g.results).length).toBeGreaterThan(0);

    const published = programme.flatMap((s) => s.events).find((e) => e.heatsRef);
    if (published?.heatsRef) {
      const heats = await liveffn.getHeats(id, published.heatsRef);
      expect(heats.heats.length).toBeGreaterThan(0);
    }

    const swimmer = participants[0];
    const entries = await liveffn.getSwimmerEntries(id, swimmer?.iuf ?? "", {
      year: Number(target?.startDate.slice(0, 4)),
    });
    expect(entries.entries.length).toBeGreaterThan(0);
    console.log(
      `OK : compétition ${id}, ${participants.length} participants, ${index.length} épreuves`,
    );
  });
});
