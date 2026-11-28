import { NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { authenticateWebhook } from '@/shared/lib/api/webhook-auth'
import { runWithTenant } from '@/shared/lib/db/session-context'

// GET /api/webhooks/agenda/estudios — catalogo de estudios activos
export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateWebhook(req)
    if (auth instanceof NextResponse) return auth
    const { tenantId } = auth

    return await runWithTenant(
      { tenantId, role: 'webhook', userId: '00000000-0000-0000-0000-000000000000' },
      () => handleGet(req, tenantId)
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error interno'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

// Cuerpo original, ejecutado dentro de runWithTenant() para que los
// pool.query() de esta función lleven contexto de tenant (no hay cookie de
// sesión en un webhook — ver PRP-011 Fase 1, sección 5).
async function handleGet(req: NextRequest, tenantId: string) {
  try {
    const sucursalId = req.nextUrl.searchParams.get('sucursal_id')

    const params: unknown[] = [tenantId]
    let sucursalClause = ''
    if (sucursalId) {
      params.push(sucursalId)
      sucursalClause = `AND (
        NOT EXISTS (SELECT 1 FROM estudio_sucursales es WHERE es.estudio_id = e.id)
        OR EXISTS (SELECT 1 FROM estudio_sucursales es WHERE es.estudio_id = e.id AND es.sucursal_id = $${params.length})
      )`
    }

    const { rows } = await pool.query<{
      id: string; nombre: string; duracion_minutos: number; sucursal_ids: string[]
    }>(
      `SELECT e.id, e.nombre, e.duracion_minutos,
              COALESCE(json_agg(es.sucursal_id) FILTER (WHERE es.sucursal_id IS NOT NULL), '[]') AS sucursal_ids
       FROM estudios e
       LEFT JOIN estudio_sucursales es ON es.estudio_id = e.id
       WHERE e.tenant_id=$1 AND e.is_active=true
       ${sucursalClause}
       GROUP BY e.id
       ORDER BY e.nombre`,
      params
    )

    return NextResponse.json(
      rows.map(r => ({
        estudio_id: r.id,
        nombre: r.nombre,
        duracion_minutos: r.duracion_minutos,
        sucursal_ids: r.sucursal_ids,
      }))
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error interno'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
