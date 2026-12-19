import type { NextConfig } from "next";

// The Content-Security-Policy is set per request by src/proxy.ts (pages need a fresh nonce, see src/lib/csp.ts).
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(self)" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  // A self-contained server (.next/standalone) for the Windows installer and the Docker image: no node_modules to install.
  output: "standalone",
  // Migrations are read at start (src/server/bootstrap.ts), not imported, so the tracer would not find them.
  outputFileTracingIncludes: { "/**": ["./drizzle/**/*"] },

  // Every app page is session-gated and fully dynamic; Cache Components/PPR add complexity without benefit here.
  cacheComponents: false,
  devIndicators: false,
  // exceljs: its zip reader (unzipper) mentions the AWS SDK in a function Razes never calls; bundling would try to resolve it.
  serverExternalPackages: ["@electric-sql/pglite", "exceljs"],
  experimental: {
    // The proxy buffers request bodies only up to this size (default 10 MB; beyond it the route gets a truncated body).
    // Uploads go up to 15 MB per archive document and 60 MB for a member list import.
    proxyClientMaxBodySize: "64mb",
  },
  async headers() {
    const noStore = [{ key: "Cache-Control", value: "private, no-store, max-age=0" }];
    return [
      { source: "/:path*", headers: securityHeaders },
      // A Răzeș installation is private: no page of it belongs in search results.
      { source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      { source: "/app/:path*", headers: noStore },
      { source: "/print/:path*", headers: noStore },
      { source: "/api/export", headers: noStore },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
