import { defineProject } from "vitest/config";

export default defineProject({
  test: {
    name: "ffn",
    include: ["test/**/*.test.ts"],
  },
});
