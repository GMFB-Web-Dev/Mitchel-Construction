import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  trailingSlash: true,
  async redirects() { return ["/wp-sitemap.xml","/sitemap_index.xml","/post-sitemap1.xml","/page-sitemap1.xml","/category-sitemap1.xml"].map(source=>({source,destination:"/sitemap.xml",permanent:true})); },
  async headers() {
    const noindex={key:"X-Robots-Tag",value:"noindex, nofollow"};
    return [
      {source:"/:path*",headers:[{key:"X-Content-Type-Options",value:"nosniff"}]},
      process.env.VERCEL_ENV==="production"?{source:"/:path*",missing:[{type:"host" as const,value:"mitchellconstruction\\.co\\.nz"}],headers:[noindex]}:{source:"/:path*",headers:[noindex]},
      {source:"/privacy-policy/",headers:[noindex]}
    ];
  },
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
