/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverComponentsExternalPackages: ["@google-cloud/speech"],
    serverActions: { bodySizeLimit: "500mb" },
  },
};

export default nextConfig;
