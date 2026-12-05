import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@delay-pool/rail-resolver"],
  serverExternalPackages: ["@anchor-lang/core", "@pm-amm/sdk"],
  poweredByHeader: false,
  webpack(cfg) {
    // The workspace package uses ESM-style ".js" specifiers for its TypeScript files.
    cfg.resolve.extensionAlias = { ".js": [".ts", ".tsx", ".js"] };
    return cfg;
  },
};

export default config;
