import { defineProject } from "vitest/config";

// Les tests "live" interrogent vraiment LiveFFN : uniquement avec FFN_LIVE=1 (pnpm test:live)
const live = process.env.FFN_LIVE === "1";

export default defineProject({
  test: {
    name: "ffn",
    include: live ? ["test/**/*.live.ts"] : ["test/**/*.test.ts"],
    testTimeout: live ? 60_000 : 5_000,
  },
});
