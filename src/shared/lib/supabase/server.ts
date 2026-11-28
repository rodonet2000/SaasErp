// Re-exports for backwards compat — this project now uses PostgreSQL directly.
// Import pool and session utilities from @/shared/lib/db/* instead.
export { default as pool } from '@/shared/lib/db/pool'
export { getSession, setSessionCookie, clearSessionCookie } from '@/shared/lib/db/session'
