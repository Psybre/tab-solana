import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const fromApp = (relativePath: string) =>
  fileURLToPath(new URL(relativePath, import.meta.url));

export default defineConfig({
  resolve: {
    // Mirrors the aliases in tsconfig.json and next.config.ts.
    alias: {
      "@/": fromApp("./src/"),
      "@tab/sdk": fromApp("../sdk/index.ts"),
      "@tab/idl": fromApp("../sdk/idl/tab.json"),
    },
    // ../sdk has no node_modules of its own: resolve its imports from the app.
    dedupe: ["@solana/web3.js", "@solana/spl-token", "tweetnacl"],
  },
  test: { include: ["src/**/*.test.ts"] },
});
