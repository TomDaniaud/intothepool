import { describe, expect, it } from "vitest";
import { createQueue } from "../src/http/queue";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("createQueue", () => {
  it("ne dépasse jamais la concurrence demandée", async () => {
    const queue = createQueue({ concurrency: 2, minIntervalMs: 0 });
    let running = 0;
    let peak = 0;

    await Promise.all(
      Array.from({ length: 10 }, () =>
        queue.run(async () => {
          running++;
          peak = Math.max(peak, running);
          await sleep(5);
          running--;
        }),
      ),
    );

    expect(peak).toBe(2);
    expect(queue.active).toBe(0);
  });

  it("espace les démarrages d'au moins minIntervalMs", async () => {
    const queue = createQueue({ concurrency: 5, minIntervalMs: 30 });
    const starts: number[] = [];

    await Promise.all(
      Array.from({ length: 3 }, () => queue.run(async () => starts.push(Date.now()))),
    );

    const [a = 0, b = 0, c = 0] = starts;
    expect(b - a).toBeGreaterThanOrEqual(25);
    expect(c - b).toBeGreaterThanOrEqual(25);
  });

  it("libère la place quand une tâche échoue", async () => {
    const queue = createQueue({ concurrency: 1, minIntervalMs: 0 });
    await expect(queue.run(() => Promise.reject(new Error("boom")))).rejects.toThrow("boom");
    await expect(queue.run(async () => "ok")).resolves.toBe("ok");
  });
});

describe("createQueue — processus occupé", () => {
  it("garde l'écart réel même si la boucle d'événements a été bloquée", async () => {
    const queue = createQueue({ concurrency: 5, minIntervalMs: 30 });
    const starts: number[] = [];
    const tasks = Array.from({ length: 3 }, () => queue.run(async () => starts.push(Date.now())));
    // Bloque la boucle 100 ms : toutes les minuteries expirent pendant ce temps
    const until = Date.now() + 100;
    while (Date.now() < until) {
      // attente active volontaire
    }
    await Promise.all(tasks);
    const [a = 0, b = 0, c = 0] = starts;
    expect(b - a).toBeGreaterThanOrEqual(29);
    expect(c - b).toBeGreaterThanOrEqual(29);
  });
});
