import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@gradagora/contracts'],
  reactStrictMode: true,
};

export default nextConfig;
