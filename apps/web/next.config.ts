import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");
const apiUrl = process.env.API_INTERNAL_URL ?? "http://localhost:8000";
const nextConfig: NextConfig = {
  transpilePackages: ["@brewrise/contracts"],
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${apiUrl}/api/:path*` },
      { source: "/sanctum/:path*", destination: `${apiUrl}/sanctum/:path*` },
    ];
  },
};
export default withNextIntl(nextConfig);
