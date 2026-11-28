import { readFileSync } from "node:fs";
import { join } from "node:path";

/** Charge une fixture LiveFFN anonymisée */
export function fixture(name: string): string {
  return readFileSync(join(import.meta.dirname, "fixtures/liveffn", name), "utf8");
}

/** Charge une fixture Extranat anonymisée */
export function extranatFixture(name: string): string {
  return readFileSync(join(import.meta.dirname, "fixtures/extranat", name), "utf8");
}
