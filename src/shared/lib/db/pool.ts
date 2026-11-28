import { Pool, type PoolClient } from 'pg'
import { getTenantContext, type TenantContext } from './session-context'

const rawPool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT ?? 5432),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
})

// Referencia congelada al `.query` ORIGINAL de `pg.Pool`, capturada ANTES de
// que `Object.assign(rawPool, { query: wrappedQuery, ... })` (más abajo)
// sobrescriba `rawPool.query` en el mismo objeto. `wrappedQuery` lee esta
// constante en vez de `rawPool.query` en tiempo de ejecución — leer
// `rawPool.query` dentro de `wrappedQuery` sería leer AL wrappedQuery mismo
// (mismo objeto, propiedad ya reemplazada) y causar recursión infinita en
// cada query sin contexto de tenant (`RangeError: Maximum call stack size
// exceeded`, encontrado en la validación de la Fase 6 de PRP-011 — este bug
// habría tumbado toda query de la app en producción).
const originalQuery = rawPool.query.bind(rawPool) as (...args: unknown[]) => Promise<unknown>

/**
 * Fija `app.tenant_id` / `app.role` / `app.user_id` como variables de sesión
 * Postgres sobre un `client` que YA está dentro de una transacción (`BEGIN`
 * ya emitido). Las policies de RLS (Fase 2 del PRP-011) leerán estos valores
 * vía `current_setting('app.tenant_id', true)` / `current_user_id()` /
 * `current_app_role()` (ver `030_rls_policies_core_tables.sql`).
 *
 * Usa `set_config(name, value, is_local)` con los valores como PARÁMETROS
 * ($1/$2/$3) — nunca interpolar `tenantId`/`role`/`userId` directo en el
 * string SQL, para evitar inyección SQL a través de esos valores.
 *
 * Compartido entre el `pool.query()` envuelto de este archivo y los ~10
 * call-sites que hacen su propio `pool.connect()` manual (ver PRP-011 Fase 1,
 * sección 4: admin.ts, ordenes.ts, inventario.ts, coordinador.ts,
 * series-folios.ts, y las rutas API que arman su propia transacción).
 */
export async function setTenantSessionVars(client: PoolClient, ctx: TenantContext): Promise<void> {
  await client.query(
    `SELECT set_config('app.tenant_id', $1, true), set_config('app.role', $2, true), set_config('app.user_id', $3, true)`,
    [ctx.tenantId, ctx.role, ctx.userId]
  )
}

/**
 * Conveniencia sobre `setTenantSessionVars`: resuelve el contexto de tenant
 * actual con `getTenantContext()` y, si existe, fija `SET LOCAL
 * app.tenant_id`/`app.role` sobre `client`. Si no hay contexto (p.ej. un
 * endpoint público sin sesión ni `runWithTenant`), no hace nada — mismo
 * comportamiento que antes de esta fase.
 *
 * Pensado para los ~10 call-sites que hacen su propio `pool.connect()`
 * manual: se llama justo después de su `BEGIN` existente, sin tocar el resto
 * de su lógica de transacción (ver PRP-011 Fase 1, sección 4).
 */
export async function applyTenantContext(client: PoolClient): Promise<void> {
  const ctx = getTenantContext()
  if (!ctx) return
  await setTenantSessionVars(client, ctx)
}

type PoolQuery = typeof rawPool.query

/**
 * Envuelve `pool.query()` para que cada llamada corra dentro de su propia
 * transacción con las variables de sesión de tenant fijadas (si existe
 * contexto de `AsyncLocalStorage` — ver `session-context.ts`). Mantiene la
 * firma pública original de `Pool.query`: los ~124 call-sites que hacen
 * `pool.query(sql, params)` (o `pool.query<T>(sql, params)`) no cambian ni
 * una línea.
 *
 * Si no hay contexto de tenant (p.ej. `login()` en `src/actions/auth.ts`,
 * que busca por email cruzando tenants ANTES de que exista sesión), la query
 * corre igual, sin `SET LOCAL`, exactamente como antes de esta fase.
 *
 * Si la query falla, se hace `ROLLBACK` y se relanza el error original sin
 * enmascararlo.
 *
 * NOTA DE RENDIMIENTO (conocida, no descuido): envolver CADA `pool.query()`
 * suelto en su propia transacción agrega roundtrips (un `BEGIN`, un
 * `set_config` con dos valores, la query, un `COMMIT`) frente a una query
 * directa sobre el pool. Se acepta para esta fase — correctitud del
 * aislamiento por tenant por encima de la micro-optimización. Si el overhead
 * se vuelve medible, la vía de escape es agrupar varias queries de un mismo
 * request bajo un solo `pool.withTransaction()` en vez de `pool.query()`
 * sueltos repetidos.
 */
const wrappedQuery = (async (...args: unknown[]) => {
  const ctx = getTenantContext()

  if (!ctx) {
    return originalQuery(...args)
  }

  const client = await rawPool.connect()
  try {
    await client.query('BEGIN')
    await setTenantSessionVars(client, ctx)
    const clientQuery = client.query.bind(client) as (...a: unknown[]) => Promise<unknown>
    const result = await clientQuery(...args)
    await client.query('COMMIT')
    return result
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    client.release()
  }
}) as PoolQuery

/**
 * Helper para los call-sites que hoy hacen su propio `pool.connect()` manual
 * (en vez de `pool.query()` suelto) porque necesitan varias queries en una
 * misma transacción. Hace `BEGIN` + `SET LOCAL` (mismo mecanismo que
 * `wrappedQuery`) + entrega el `client` a `fn` + `COMMIT` en éxito /
 * `ROLLBACK` en error, con `release()` garantizado.
 *
 * Nuevo helper — hoy ningún call-site lo usa todavía porque los ~10 archivos
 * con `pool.connect()` manual ya tienen su propia transacción explícita
 * (ver PRP-011 Fase 1, sección 4), a la que solo se les agregó el `SET LOCAL`
 * directamente. `withTransaction` queda disponible para código nuevo.
 */
async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await rawPool.connect()
  try {
    await client.query('BEGIN')
    const ctx = getTenantContext()
    if (ctx) await setTenantSessionVars(client, ctx)
    const result = await fn(client)
    await client.query('COMMIT')
    return result
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    client.release()
  }
}

const pool = Object.assign(rawPool, {
  query: wrappedQuery,
  withTransaction,
})

export default pool
