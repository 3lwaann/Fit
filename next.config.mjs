/** @type {import('next').NextConfig} */
const nextConfig = {
  // pdf-parse is a CJS dep that must run server-side only.
  experimental: {
    serverComponentsExternalPackages: ["pdf-parse"],
  },
};

export default nextConfig;
