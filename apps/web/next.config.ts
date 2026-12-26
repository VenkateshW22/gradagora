import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  transpilePackages: ['@gradagora/contracts'],
  reactStrictMode: true,
};

export default nextConfig;
