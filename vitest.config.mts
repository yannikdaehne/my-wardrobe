import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    // Live-Tests (echtes Netzwerk) nur mit LIVE=1 – siehe `npm run test:live`
    include: process.env.LIVE ? ["tests/live/**/*.test.ts"] : ["src/**/*.test.ts", "tests/unit/**/*.test.ts"],
    environment: "node",
    // Parallele Worker blieben unter Node 26 auf dem Entwicklungsrechner hängen; die Suite ist klein
    // genug, um sequentiell in unter einer Sekunde zu laufen.
    fileParallelism: false,
    maxWorkers: 1,
    testTimeout: 15_000,
  },
});
