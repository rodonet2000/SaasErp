import { AsyncLocalStorage } from 'node:async_hooks'

/**
 * Contexto de tenant/rol propagado implícitamente a través de la cadena de
 * `await` de un mismo request, sin que los ~124 call-sites que hacen
 * `pool.query(sql, params)` tengan que cambiar una sola línea.
 *
 * Ver PRP-011 (Fase 1): la aplicación se conectaba a Postgres como superusuario, por lo
 * que cualquier policy de RLS es ignorada hoy. Este módulo es el mecanismo que
 * permite que, una vez que la app conecte con un rol sin BYPASSRLS (cutover en
 * una fase posterior) y existan policies (Fase 2), las queries respeten el
 * aislamiento por tenant a nivel de motor.
 */
export interface TenantContext {
  tenantId: string
  role: string
  /**
   * Id del usuario autenticado (JWT `SessionPayload.userId`, ver
   * `src/shared/lib/db/auth.ts`). Necesario para las policies de RLS que
   * replican "el doctor ve solo lo suyo" (ver PRP-011 Fase 2,
   * `current_user_id()` en `030_rls_policies_core_tables.sql`), que no pueden
   * resolverse solo con `tenantId`/`role`.
   *
   * Los webhooks que llaman `runWithTenant({ tenantId, role: 'webhook', ... })`
   * no tienen un usuario real detrás — deben pasar explícitamente el uuid nulo
   * `00000000-0000-0000-0000-000000000000` (ver PRP-011 Fase 2).
   */
  userId: string
}

const tenantContextStorage = new AsyncLocalStorage<TenantContext | undefined>()

/**
 * Ejecuta `fn` dentro de un contexto de tenant explícito. Pensado para flujos
 * que resuelven `tenantId`/`role` sin pasar por `getSession()` (p.ej. los
 * webhooks de `src/app/api/webhooks/agenda/**`, que autentican vía
 * `authenticateWebhook()` y no tienen cookie de sesión que poblar el ALS
 * implícito de `session.ts`).
 */
export async function runWithTenant<T>(ctx: TenantContext, fn: () => Promise<T>): Promise<T> {
  return tenantContextStorage.run(ctx, fn)
}

/** Lee el contexto de tenant actual (poblado por `session.ts` o `runWithTenant`). */
export function getTenantContext(): TenantContext | undefined {
  return tenantContextStorage.getStore()
}

/**
 * Setter interno usado exclusivamente por `src/shared/lib/db/session.ts`.
 *
 * A diferencia de `runWithTenant` (que usa `.run()` y envuelve una función
 * completa), `getSession()` NO envuelve el resto del request — solo puede
 * "entrar" en el contexto con `.enterWith()` para que se propague a los
 * `await` posteriores dentro de la misma cadena async del request actual.
 */
export function setTenantContext(ctx: TenantContext): void {
  tenantContextStorage.enterWith(ctx)
}
