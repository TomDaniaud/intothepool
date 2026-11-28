import { describe, expect, it, vi } from "vitest";
import { createDeduper } from "../src/http/dedupe";

describe("createDeduper", () => {
  it("fusionne les appels simultanés sur la même clé", async () => {
    const deduper = createDeduper();
    const task = vi.fn(async () => "page");

    const results = await Promise.all(Array.from({ length: 50 }, () => deduper.run("u", task)));

    expect(task).toHaveBeenCalledTimes(1);
    expect(new Set(results)).toEqual(new Set(["page"]));
    expect(deduper.size).toBe(0);
  });

  it("relance la tâche une fois la précédente terminée", async () => {
    const deduper = createDeduper();
    const task = vi.fn(async () => 1);
    await deduper.run("u", task);
    await deduper.run("u", task);
    expect(task).toHaveBeenCalledTimes(2);
  });

  it("partage aussi les erreurs, puis oublie la clé", async () => {
    const deduper = createDeduper();
    const task = vi.fn(async () => {
      throw new Error("down");
    });
    const all = Promise.allSettled([deduper.run("u", task), deduper.run("u", task)]);
    expect((await all).every((r) => r.status === "rejected")).toBe(true);
    expect(task).toHaveBeenCalledTimes(1);
    expect(deduper.size).toBe(0);
  });
});
