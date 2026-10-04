import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript source.
  transpilePackages: ["@app/core", "@app/schemas", "@app/integrations"],
  poweredByHeader: false,
};

export default nextConfig;
