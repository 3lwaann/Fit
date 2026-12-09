/** @type {import('next').NextConfig} */
const nextConfig = {
  // better-sqlite3 and pdf-parse are native/CJS deps that must run server-side only.
  // Keep them external so Next doesn't try to bundle them into the server build.
  experimental: {
    serverComponentsExternalPackages: ["better-sqlite3", "pdf-parse"],
  },
};

export default nextConfig;
