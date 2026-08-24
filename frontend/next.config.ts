import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    // In production on Vercel, api/index.py is auto-detected and deployed as
    // a serverless function — Vercel resolves /api/* to it natively, so this
    // rewrite is only needed for local development, where the FastAPI server
    // runs separately (see README: `uvicorn index:app --port 8000`).
    if (process.env.NODE_ENV === "development") {
      return [
        {
          source: "/api/:path*",
          destination: "http://127.0.0.1:8000/api/:path*",
        },
      ];
    }
    return [];
  },
};

export default nextConfig;
