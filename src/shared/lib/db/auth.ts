import { SignJWT, jwtVerify } from 'jose'
import bcrypt from 'bcryptjs'

// Vive aquí (no en session.ts) a propósito: este archivo es Edge-safe (solo
// `jose`/`bcryptjs`) y lo importa `src/shared/lib/supabase/middleware.ts`
// (Edge Middleware). `session.ts` importa `session-context.ts`
// (`node:async_hooks`, PRP-011 Fase 1), que NO existe en el Edge Runtime —
// si `SESSION_COOKIE` viviera ahí, cualquier import de esa constante
// arrastraría todo `session.ts` al bundle de Edge y rompería el build
// ("A Node.js module is loaded ('node:async_hooks') which is not supported
// in the Edge Runtime"). `session.ts` re-exporta esta constante para no
// romper su contrato con el resto de la app.
export const SESSION_COOKIE = 'session'

const SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET ?? 'changeme-insecure-secret-at-least-32-chars-long!!'
)
const ALGORITHM = 'HS256'
const EXPIRES_IN = '7d'

export interface SessionPayload {
  userId: string
  email: string
  role: string
  tenantId: string
  sucursalId: string | null
}

export async function signToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: ALGORITHM })
    .setIssuedAt()
    .setExpirationTime(EXPIRES_IN)
    .sign(SECRET)
}

export async function verifyToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, SECRET)
    return payload as unknown as SessionPayload
  } catch {
    return null
  }
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12)
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash)
}
