import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Browsers must always revalidate the service worker to pick up new versions.
  headers: async () => [
    {
      source: "/sw.js",
      headers: [
        {
          key: "Content-Type",
          value: "application/javascript; charset=utf-8",
        },
        {
          key: "Cache-Control",
          value: "no-cache, no-store, must-revalidate",
        },
      ],
    },
  ],
  turbopack: {
    // The app imports the shared SDK from ../sdk, outside this directory.
    root: path.join(__dirname, ".."),
    resolveAlias: {
      // ../sdk has no node_modules of its own here, and the bundle must hold a
      // single copy of each library: resolve its imports from the app.
      "@solana/web3.js": "./node_modules/@solana/web3.js",
      "@solana/spl-token": "./node_modules/@solana/spl-token",
      tweetnacl: "./node_modules/tweetnacl",
      // The Buffer polyfill bundled with Next.js has no writeBigUInt64LE, which
      // the SDK uses to encode vouchers and PDA seeds.
      "next/dist/compiled/buffer": "./node_modules/buffer",
      // Anchor's browser bundle requires "fs" in a Node-only helper that the
      // app never calls.
      fs: { browser: "./turbopack/empty-module.cjs" },
    },
    rules: {
      // sdk/package.json says "commonjs" (for its own test runner) but the
      // sources are ES modules. Treating them as .mts resolves the conflict.
      "*.ts": {
        condition: { path: /(^|\/)sdk\/[^/]+\.ts$/ },
        loaders: [path.join(__dirname, "turbopack/passthrough-loader.cjs")],
        as: "*.mts",
      },
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
