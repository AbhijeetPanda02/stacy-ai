import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // the offline stop-word model (~40 MB) is downloaded once and then cached
  async headers() {
    return [{ source: "/vosk/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] }];
  },
};

export default nextConfig;
