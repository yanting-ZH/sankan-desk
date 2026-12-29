import type { NextConfig } from "next";

const sandboxBuild = process.env.NEXT_SANDBOX_BUILD === "1";
const demoStatic = process.env.NEXT_DEMO_STATIC === "1";
const demoBasePath = (process.env.NEXT_DEMO_BASE_PATH ?? "").trim();

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  output: demoStatic ? "export" : undefined,
  basePath: demoStatic && demoBasePath ? demoBasePath : undefined,
  trailingSlash: demoStatic ? true : undefined,
  pageExtensions: demoStatic ? ["demo.tsx"] : undefined,
  // CI runs `pnpm typecheck` separately. This escape hatch is only for
  // restricted build sandboxes that cannot spawn extra workers.
  typescript: {
    ignoreBuildErrors: sandboxBuild,
  },
  ...(sandboxBuild
    ? {
        experimental: {
          cpus: 1,
          workerThreads: true,
        },
      }
    : {}),
  ...(demoStatic
    ? {}
    : {
        async headers() {
          return [
            {
              source: "/:path*",
              headers: [
                { key: "X-Content-Type-Options", value: "nosniff" },
                { key: "X-Frame-Options", value: "SAMEORIGIN" },
                {
                  key: "Referrer-Policy",
                  value: "strict-origin-when-cross-origin",
                },
                {
                  key: "Permissions-Policy",
                  value: "camera=(), microphone=(), geolocation=()",
                },
              ],
            },
          ];
        },
      }),
};

export default nextConfig;
