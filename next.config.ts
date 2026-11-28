import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: process.env.CLOUDFLARE_BUILD ? "export" : "standalone",
  poweredByHeader: false,
  agentRules: false,
  experimental: { reactDebugChannel: false },
  ...(process.env.CLOUDFLARE_BUILD ? {} : {
    async rewrites() {
      const upstream = process.env.API_UPSTREAM ||
        (process.env.NODE_ENV === "development" ? "http://127.0.0.1:8000" : "");
      return upstream
        ? [{ source: "/api/:path*", destination: upstream + "/api/:path*" }]
        : [];
    },
    async headers() {
      return [{
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      }];
    },
  }),
};
export default nextConfig;
