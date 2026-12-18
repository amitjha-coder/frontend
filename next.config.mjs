import path from 'path';
import { fileURLToPath } from 'url';
import { LEGACY_REDIRECTS } from './src/lib/legacyRedirects.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** @type {import('next').NextConfig} */
const nextConfig = {
  turbopack: {
    root: __dirname,
  },
  experimental: {
    workerThreads: false,
    cpus: 1,
  },
  /* config options here */
  reactCompiler: true,
  compress: true,
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production' ? { exclude: ['error', 'warn'] } : false,
  },
  images: {
    unoptimized: false,
    formats: ['image/webp', 'image/avif'],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'cdn.shopify.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'luciraonline.myshopify.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'upload.wikimedia.org',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'cdn-icons-png.flaticon.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'www.lucirajewelry.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'lucirajewelry.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'cdn.nector.io',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 's3.amazonaws.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '*.cdninstagram.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '*.fbcdn.net',
        pathname: '/**',
      },
    ],
  },
  async redirects() {
    return [
      {
        source: '/cart',
        destination: '/checkout/cart',
        permanent: true,
      },
      {
        source: '/account/login',
        destination: '/login',
        permanent: true,
      },
      {
        source: '/account/register',
        destination: '/register',
        permanent: true,
      },
      {
        source: '/account',
        destination: '/admin',
        permanent: true,
      },
      {
        source: '/wishlist',
        destination: '/admin/wishlist',
        permanent: true,
      },
      // Old Shopify EMI page → EMI collection. Static rule: Vercel serves the
      // 308 from its routing layer, so no function runs and no page renders.
      {
        source: '/pages/jewelry-on-emi',
        destination: '/collections/jewellery-on-emi',
        permanent: true,
      },
      // Legacy size guide URLs → the native size guide page.
      {
        source: '/pages/size-guide-1',
        destination: '/pages/jewelry-size-guide',
        permanent: true,
      },
      {
        source: '/pages/size-guide',
        destination: '/pages/jewelry-size-guide',
        permanent: true,
      },
      // Legacy lab-grown collection/page URLs (src/lib/legacyRedirects.mjs).
      // Same static 308 rule as the EMI redirect above, just table-driven.
      ...LEGACY_REDIRECTS.map(([source, destination]) => ({
        source,
        destination,
        permanent: true,
      })),
    ];
  },
  async headers() {
    return [
      {
        source: '/pages/jewellery-on-emi',
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow',
          },
        ],
      },
      {
        source: '/pages/jewellery-on-emi/',
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow',
          },
        ],
      },
    ];
  },
  // Dashboard store stock (app-dashboard, PostgreSQL). DASHBOARD_API_URL is a
  // server-only setting: the browser never sees the dashboard address. It only
  // gets this on/off flag and calls /dashboard-api/..., which the rewrite below
  // forwards to the dashboard's public read-only API.
  env: {
    DASHBOARD_ENABLED: (process.env.DASHBOARD_API_URL || '').trim() ? '1' : '',
  },
  async rewrites() {
    const dashboardUrl = (process.env.DASHBOARD_API_URL || '').trim().replace(/\/+$/, '');
    return [
      // Only the public read-only API is reachable through the website.
      ...(dashboardUrl
        ? [{ source: '/dashboard-api/api/public/:path*', destination: `${dashboardUrl}/api/public/:path*` }]
        : []),
      {
        source: '/api/track',
        destination: `${process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8080'}/api/track`,
      },
      {
        source: '/api/track/:path*',
        destination: `${process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8080'}/api/track/:path*`,
      },
      {
        source: '/feeds/products.xml',
        destination: '/api/feeds/products',
      },
      {
        source: '/api/proxy/earn-rewards/:path*',
        destination: 'https://api.lucirajewelry.com/earn-rewards/:path*',
      },
      {
        source: '/cart.js',
        destination: '/cart.json', // Serve the JSON file to avoid IDE syntax errors in .js files
      },
      {
        source: '/cart.json',
        destination: '/cart.json', // Serve the static file in public/
      },
      {
        source: '/images/:path*',
        destination: '/images/:path*', // Ensure images don't hit dynamic routes if missing
      }
    ];
  },
};

export default nextConfig;
