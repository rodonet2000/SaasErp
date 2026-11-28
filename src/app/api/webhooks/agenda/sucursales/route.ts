import { NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { authenticateWebhook } from '@/shared/lib/api/webhook-auth'
import { runWithTenant } from '@/shared/lib/db/session-context'

// GET /api/webhooks/agenda/sucursales — catalogo de sucursales activas
export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateWebhook(req)
    if (auth instanceof NextResponse) return auth
    const { tenantId } = auth

    return await runWithTenant(
      { tenantId, role: 'webhook', userId: '00000000-0000-0000-0000-000000000000' },
      () => handleGet(tenantId)
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error interno'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

// Cuerpo original, ejecutado dentro de runWithTenant() para que los
// pool.query() de esta función lleven contexto de tenant (no hay cookie de
// sesión en un webhook — ver PRP-011 Fase 1, sección 5).
async function handleGet(tenantId: string) {
  try {
    const { rows } = await pool.query<{ id: string; nombre: string }>(
      `SELECT id, nombre FROM sucursales
       WHERE tenant_id=$1 AND is_active=true AND tipo = 'sucursal'
       ORDER BY nombre`,
      [tenantId]
    )

    return NextResponse.json(
      rows.map(r => ({ sucursal_id: r.id, nombre: r.nombre }))
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error interno'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
