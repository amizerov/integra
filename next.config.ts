import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: "25mb",
    },
  },
  async redirects() {
    return [
      {
        source: "/sched",
        destination: "/sched/index.htm",
        permanent: false,
      },
      {
        source: "/sched/",
        destination: "/sched/index.htm",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
