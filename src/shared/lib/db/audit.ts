import 'server-only'
import { headers as nextHeaders } from 'next/headers'
import pool from './pool'

/**
 * PRP-011 (Fase 4): bitácora de acceso inmutable para trazabilidad
 * NOM-024-SSA3-2012. Envuelve la llamada SQL a `log_audit()`
 * (`supabase/migrations/032_audit_trail.sql`).
 */
export type AuditAction =
  | 'create' | 'read' | 'update' | 'delete'
  | 'login' | 'logout' | 'failed_login'
  | 'export_pdf' | 'export_excel' | 'print'

export interface LogAuditInput {
  action: AuditAction
  resourceType: string
  resourceId?: string
  details?: Record<string, unknown>
  previousData?: Record<string, unknown>
}

/** Subconjunto de Headers que necesitamos — cumplido tanto por
 *  `next/headers` `ReadonlyHeaders` como por `Request['headers']`. */
interface HeadersLike {
  get(name: string): string | null
}

/**
 * `x-forwarded-for` puede traer una lista separada por comas
 * (`cliente, proxy1, proxy2`) cuando la request pasa por varios proxies —
 * el primer valor es el IP real del cliente. Si no viene, cae a
 * `x-real-ip`.
 */
function resolveIpAddress(h: HeadersLike): string | null {
  const forwardedFor = h.get('x-forwarded-for')
  if (forwardedFor) {
    const first = forwardedFor.split(',')[0]?.trim()
    if (first) return first
  }
  return h.get('x-real-ip')
}

async function insertAuditRow(input: LogAuditInput, h: HeadersLike): Promise<void> {
  // NUNCA lanza: el logging de auditoría no debe tumbar la operación de
  // negocio principal que lo originó — mejor perder una fila de auditoría
  // que romper la creación/actualización de un paciente (o cualquier otro
  // flujo clínico/administrativo).
  try {
    await pool.query(
      `SELECT log_audit($1, $2, $3, $4, $5, $6, $7)`,
      [
        input.action,
        input.resourceType,
        input.resourceId ?? null,
        input.details ?? null,
        input.previousData ?? null,
        resolveIpAddress(h),
        h.get('user-agent'),
      ]
    )
  } catch (err) {
    console.error(
      `[audit] log_audit falló para action=${input.action} resourceType=${input.resourceType} resourceId=${input.resourceId ?? '(none)'}`,
      err
    )
  }
}

/**
 * Registra un evento de auditoría desde un Server Action.
 *
 * Asume que ya existe contexto de tenant (post-`getSession()`) — `log_audit()`
 * devuelve `NULL` sin insertar si no lo hay (ver 032_audit_trail.sql). Para
 * `login`/`failed_login` (donde el contexto todavía no existe en el momento
 * del evento porque la sesión se está creando), el caller debe envolver esta
 * llamada con `runWithTenant({...}, () => logAudit({...}))`
 * (`src/shared/lib/db/session-context.ts`) usando el `tenantId` ya resuelto
 * del usuario encontrado por email.
 */
export async function logAudit(input: LogAuditInput): Promise<void> {
  const h = await nextHeaders()
  await insertAuditRow(input, h)
}

/**
 * Variante para Route Handlers (`Request`, p.ej. `src/app/api/csd/upload/route.ts`)
 * que ya tienen el objeto `Request` a mano — lee `request.headers` en vez de
 * `next/headers`, evitando cualquier ambigüedad sobre si `headers()` aplica
 * igual fuera de un Server Action.
 */
export async function logAuditFromRequest(
  input: LogAuditInput,
  request: Request
): Promise<void> {
  await insertAuditRow(input, request.headers)
}
