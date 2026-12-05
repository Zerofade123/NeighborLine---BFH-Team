import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Database drivers stay out of the bundle: PGlite loads its WebAssembly files from its own
  // folder, and `postgres` opens raw sockets.
  serverExternalPackages: ["@electric-sql/pglite", "postgres"],
  // Local review through 127.0.0.1 (screenshots, tests) keeps hot reload working.
  allowedDevOrigins: ["127.0.0.1"],
  async rewrites() {
    return {
      beforeFiles: [],
      // The current interface is plain HTML authored in frontend/ and copied to public/ by
      // scripts/sync-assets.mjs. "afterFiles" means a real page at "/" (the redesign) takes
      // over automatically as soon as it exists.
      afterFiles: [{ source: "/", destination: "/index.html" }],
      fallback: [],
    };
  },
  async headers() {
    return [
      // The HTML shell must never be cached: it is the same file for signed-in and signed-out visitors.
      { source: "/", headers: [{ key: "Cache-Control", value: "no-store" }] },
      { source: "/index.html", headers: [{ key: "Cache-Control", value: "no-store" }] },
    ];
  },
};

export default nextConfig;
