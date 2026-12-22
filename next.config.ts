import type { NextConfig } from "next";
import {securityHeaders} from "./lib/security-headers";

const nextConfig: NextConfig = {
  poweredByHeader:false,
  async headers(){return [{source:"/:path*",headers:securityHeaders},{source:"/api/:path*",headers:[{key:"Cache-Control",value:"private, no-store, max-age=0"},{key:"X-Robots-Tag",value:"noindex, nofollow"}]}];},
  cacheComponents: true,
  partialPrefetching: true,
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
