'use server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { revalidatePath } from 'next/cache'
import { DEFAULT_NAV_HREFS } from '@/shared/lib/nav-catalog'
import type { UserRole } from '@/shared/types/database'

const ALL_ROLES: UserRole[] = ['direccion', 'asesor', 'coordinador', 'recepcion', 'administracion']

export async function ensureMenuPermisosTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS menu_permisos (
      id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id  UUID        NOT NULL,
      role       TEXT        NOT NULL,
      href       TEXT        NOT NULL,
      enabled    BOOLEAN     NOT NULL DEFAULT true,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (tenant_id, role, href)
    )
  `)
}

export async function seedMenuPermisosIfEmpty(tenantId: string) {
  await ensureMenuPermisosTable()

  const { rows } = await pool.query<{ n: number }>(
    'SELECT COUNT(*)::int AS n FROM menu_permisos WHERE tenant_id = $1',
    [tenantId]
  )
  if (rows[0].n > 0) return

  const params: unknown[] = [tenantId]
  const clauses: string[] = []
  let idx = 2

  for (const role of ALL_ROLES) {
    for (const href of DEFAULT_NAV_HREFS[role]) {
      clauses.push(`($1, $${idx++}, $${idx++}, true)`)
      params.push(role, href)
    }
  }

  if (clauses.length === 0) return
  await pool.query(
    `INSERT INTO menu_permisos (tenant_id, role, href, enabled)
     VALUES ${clauses.join(', ')}
     ON CONFLICT (tenant_id, role, href) DO NOTHING`,
    params
  )
}

export async function fetchMenuPermisos(
  tenantId: string
): Promise<Record<string, Record<string, boolean>>> {
  await ensureMenuPermisosTable()

  const { rows } = await pool.query<{ role: string; href: string; enabled: boolean }>(
    'SELECT role, href, enabled FROM menu_permisos WHERE tenant_id = $1',
    [tenantId]
  )

  // Start with defaults
  const result: Record<string, Record<string, boolean>> = {}
  for (const role of ALL_ROLES) {
    result[role] = {}
    for (const href of DEFAULT_NAV_HREFS[role]) {
      result[role][href] = true
    }
  }

  // Apply DB overrides
  for (const row of rows) {
    if (!result[row.role]) result[row.role] = {}
    result[row.role][row.href] = row.enabled
  }

  return result
}

export async function getEnabledHrefsForRole(
  tenantId: string,
  role: string
): Promise<string[] | null> {
  try {
    await ensureMenuPermisosTable()

    // Si el tenant no tiene ninguna configuración aún, usar defaults del sidebar
    const { rows: countRows } = await pool.query<{ n: number }>(
      'SELECT COUNT(*)::int AS n FROM menu_permisos WHERE tenant_id = $1',
      [tenantId]
    )
    if (countRows[0].n === 0) return null

    // Base: defaults actuales del código (incluye ítems nuevos no sembrados aún)
    const defaultHrefs = DEFAULT_NAV_HREFS[role as UserRole] ?? []
    const enabled = new Set(defaultHrefs)

    // Aplicar sobreescrituras del DB (el admin puede habilitar/deshabilitar)
    const { rows } = await pool.query<{ href: string; enabled: boolean }>(
      'SELECT href, enabled FROM menu_permisos WHERE tenant_id = $1 AND role = $2',
      [tenantId, role]
    )
    for (const row of rows) {
      if (row.enabled) enabled.add(row.href)
      else enabled.delete(row.href)
    }

    return [...enabled]
  } catch {
    return null
  }
}

export async function toggleMenuPermiso(role: string, href: string, enabled: boolean) {
  const session = await getSession()
  if (!session) throw new Error('No autenticado')
  if (session.role !== 'direccion' && session.role !== 'administracion') {
    throw new Error('Sin permiso')
  }

  await ensureMenuPermisosTable()
  await pool.query(
    `INSERT INTO menu_permisos (tenant_id, role, href, enabled, updated_at)
     VALUES ($1, $2, $3, $4, NOW())
     ON CONFLICT (tenant_id, role, href)
     DO UPDATE SET enabled = $4, updated_at = NOW()`,
    [session.tenantId, role, href, enabled]
  )
  revalidatePath('/admin/permisos-menu')
}
