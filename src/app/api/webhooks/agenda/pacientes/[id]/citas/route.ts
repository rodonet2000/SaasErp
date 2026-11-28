import { NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { authenticateWebhook } from '@/shared/lib/api/webhook-auth'
import { runWithTenant } from '@/shared/lib/db/session-context'

const UUID_REGEX = /^[0-9a-f-]{36}$/i

// GET /api/webhooks/agenda/pacientes/[id]/citas?telefono= — citas del paciente
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await authenticateWebhook(req)
    if (auth instanceof NextResponse) return auth
    const { tenantId } = auth

    return await runWithTenant(
      { tenantId, role: 'webhook', userId: '00000000-0000-0000-0000-000000000000' },
      () => handleGet(req, params, tenantId)
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error interno'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

// Cuerpo original, ejecutado dentro de runWithTenant() para que los
// pool.query() de esta función lleven contexto de tenant (no hay cookie de
// sesión en un webhook — ver PRP-011 Fase 1, sección 5).
async function handleGet(
  req: NextRequest,
  params: Promise<{ id: string }>,
  tenantId: string
) {
  try {
    const { id } = await params
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: 'id invalido' }, { status: 400 })
    }

    const telefono = req.nextUrl.searchParams.get('telefono')
    if (!telefono) {
      return NextResponse.json({ error: 'telefono es requerido' }, { status: 400 })
    }
    const telefonoNormalizado = telefono.replace(/\D/g, '')

    // Verificacion anti-enumeracion: el telefono debe coincidir con el del
    // paciente para poder consultar sus citas; si no coincide (o el paciente
    // no existe/no pertenece al tenant), se responde 404 generico.
    const { rows: pacientes } = await pool.query<{ id: string }>(
      `SELECT id FROM pacientes
       WHERE id=$1 AND tenant_id=$2 AND regexp_replace(telefono, '\\D', '', 'g') = $3`,
      [id, tenantId, telefonoNormalizado]
    )
    if (!pacientes[0]) {
      return NextResponse.json({ error: 'Paciente no encontrado' }, { status: 404 })
    }

    const { rows: citas } = await pool.query<{
      id: string; fecha: string; hora_inicio: string; hora_fin: string | null
      status: string; sucursal_nombre: string; estudio_nombre: string | null; notas: string | null
    }>(
      `SELECT c.id, c.fecha::text AS fecha, c.hora_inicio, c.hora_fin, c.status,
              s.nombre AS sucursal_nombre, c.estudio_nombre, c.notas
       FROM citas c
       JOIN sucursales s ON s.id = c.sucursal_id
       WHERE c.tenant_id = $1 AND c.paciente_id = $2
       ORDER BY c.fecha DESC, c.hora_inicio DESC
       LIMIT 50`,
      [tenantId, id]
    )

    return NextResponse.json(
      citas.map(c => ({
        cita_id: c.id,
        fecha: c.fecha,
        hora_inicio: c.hora_inicio,
        hora_fin: c.hora_fin,
        status: c.status,
        sucursal: c.sucursal_nombre,
        estudio: c.estudio_nombre,
        notas: c.notas,
      }))
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error interno'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
