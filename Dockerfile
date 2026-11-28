# syntax=docker/dockerfile:1
#
# Production image for the ERP (Next.js 16 / React 19, PostgreSQL via pg.Pool).
#
# The runtime stage keeps the complete node_modules tree instead of a trimmed
# production install. Three things in this project depend on it:
#   - next.config.ts is TypeScript, so `next start` needs the `typescript`
#     package installed to read it;
#   - `serverExternalPackages` (soap, pdfmake, pdfkit) are resolved from
#     node_modules at runtime rather than bundled;
#   - scripts/*.js (db:setup, db:admin) load `dotenv`, a devDependency.
# Trimming the tree breaks all three in ways that only surface in production.

FROM node:22-alpine AS base
RUN apk add --no-cache libc6-compat
WORKDIR /app

# ---------------------------------------------------------------------------
# Dependencies
# ---------------------------------------------------------------------------
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

# ---------------------------------------------------------------------------
# Build
#
# NEXT_PUBLIC_* values are inlined into the client bundle at build time, so
# they arrive as build arguments and must be rebuilt to change.
# ---------------------------------------------------------------------------
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ARG NEXT_PUBLIC_APP_NAME=ERP
ARG NEXT_PUBLIC_APP_LEGAL_NAME=
ARG NEXT_PUBLIC_APP_TAGLINE=
ARG NEXT_PUBLIC_APP_LOGO=/logo.png
ENV NEXT_PUBLIC_APP_NAME=$NEXT_PUBLIC_APP_NAME \
    NEXT_PUBLIC_APP_LEGAL_NAME=$NEXT_PUBLIC_APP_LEGAL_NAME \
    NEXT_PUBLIC_APP_TAGLINE=$NEXT_PUBLIC_APP_TAGLINE \
    NEXT_PUBLIC_APP_LOGO=$NEXT_PUBLIC_APP_LOGO \
    NEXT_TELEMETRY_DISABLED=1 \
    NODE_ENV=production

RUN npm run build

# ---------------------------------------------------------------------------
# Runtime
# ---------------------------------------------------------------------------
FROM base AS runner
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

RUN addgroup -S -g 1001 nodejs && adduser -S -u 1001 -G nodejs nextjs

COPY --from=builder --chown=nextjs:nodejs /app/node_modules   ./node_modules
COPY --from=builder --chown=nextjs:nodejs /app/.next          ./.next
COPY --from=builder --chown=nextjs:nodejs /app/public         ./public
COPY --from=builder --chown=nextjs:nodejs /app/package.json   ./package.json
COPY --from=builder --chown=nextjs:nodejs /app/next.config.ts ./next.config.ts
COPY --from=builder --chown=nextjs:nodejs /app/tsconfig.json  ./tsconfig.json
# Kept in the image so migrations and the admin bootstrap can be run with
# `docker exec` against the running container instead of a separate toolbox.
COPY --from=builder --chown=nextjs:nodejs /app/supabase       ./supabase
COPY --from=builder --chown=nextjs:nodejs /app/scripts        ./scripts

USER nextjs
EXPOSE 3000

CMD ["npm", "run", "start"]
