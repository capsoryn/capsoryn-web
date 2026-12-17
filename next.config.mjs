/** The dashboard talks to `capsoryn serve` through /api (same origin, so cookies and SSE work). */
const api = process.env.CAPSORYN_API ?? "http://127.0.0.1:7777";

/** @type {import('next').NextConfig} */
export default {
  reactStrictMode: true,
  poweredByHeader: false,
  // live event streams must not be buffered by gzip
  compress: false,
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${api}/api/:path*` }];
  },
};
