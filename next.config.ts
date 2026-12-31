import type { NextConfig } from 'next'

// Read when the app is built. Inside Docker the gateway always has this name.
const supabase = process.env.INTERNAL_SUPABASE_URL ?? 'http://supabase-kong:8000'

const nextConfig: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  // The PDF library loads these by a name made at run time, so the build does not see that it needs them.
  outputFileTracingIncludes: Object.fromEntries(['/fees/receipts/**', '/admin/students/**', '/exams/**', '/family/**'].map((route) => [route, ['./node_modules/pdfkit/js/standard-fonts/**']])),
  experimental: {
    // Middleware runs in front of /supabase, and would otherwise cut uploads off
    // at 10 MB. Matches FILE_SIZE_LIMIT in docker-compose.yml, plus form overhead.
    middlewareClientMaxBodySize: '52mb',
    // Four admission documents of 5 MB, or a batch of website photos.
    serverActions: { bodySizeLimit: '22mb' },
  },
  // Everything goes through port 3000, so one tunnel URL also covers Auth and Storage.
  async rewrites() {
    return [
      {
        // The internet switch is checked when a request starts, so it cannot close a
        // websocket that is already open. Live updates stay on the school network.
        source: '/supabase/realtime/:path*',
        missing: [{ type: 'header', key: 'cf-connecting-ip' }],
        destination: `${supabase}/realtime/:path*`,
      },
      { source: '/supabase/:service(auth|rest|storage)/:path*', destination: `${supabase}/:service/:path*` },
    ]
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ]
  },
}

export default nextConfig
