/** @type {import('next').NextConfig} */
const nextConfig = {
  // pdf-parse is a CJS dep that must run server-side only.
  experimental: {
    serverComponentsExternalPackages: ["pdf-parse"],
  },
  // The language model never changes under the same name, so browsers can keep it.
  async headers() {
    return [{ source: "/meaning-v1.bin", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] }];
  },
};

export default nextConfig;
