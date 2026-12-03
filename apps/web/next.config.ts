import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@nec/assessment", "@nec/content"],
};

export default nextConfig;
