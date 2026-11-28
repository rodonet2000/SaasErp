import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  experimental: {
    // Development-only: this exposes the Next.js devtools MCP endpoint at
    // /_next/mcp, which must not be reachable on a production deployment.
    mcpServer: process.env.NODE_ENV !== 'production',
  },
  serverExternalPackages: ['soap', 'pdfmake', 'pdfkit'],
  typescript: {
    ignoreBuildErrors: true,
  },
}

export default nextConfig
