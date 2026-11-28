import { NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { authenticateWebhook } from '@/shared/lib/api/webhook-auth'
import { runWithTenant } from '@/shared/lib/db/session-context'
import { notificarCita } from '@/shared/lib/notificaciones/citas'

const UUID_REGEX = /^[0-9a-f-]{36}$/i

// DELETE /api/webhooks/agenda/citas/[id] — cancelar cita
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await authenticateWebhook(req)
    if (auth instanceof NextResponse) return auth
    const { tenantId } = auth

    return await runWithTenant(
      { tenantId, role: 'webhook', userId: '00000000-0000-0000-0000-000000000000' },
      () => handleDelete(req, params, tenantId)
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error interno'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

// Cuerpo original, ejecutado dentro de runWithTenant() para que los
// pool.query() de esta función lleven contexto de tenant (no hay cookie de
// sesión en un webhook — ver PRP-011 Fase 1, sección 5).
async function handleDelete(
  req: NextRequest,
  params: Promise<{ id: string }>,
  tenantId: string
) {
  try {
    const { id } = await params
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: 'id invalido' }, { status: 400 })
    }

    const body = await req.json().catch(() => ({}))
    const motivo = typeof body?.motivo === 'string' ? body.motivo.trim().slice(0, 500) || null : null

    const { rows } = await pool.query<{
      id: string; fecha: string; hora_inicio: string
      paciente_nombre: string; paciente_telefono: string | null
      sucursal_nombre: string; estudio_nombre: string | null; paciente_email: string | null
    }>(
      `WITH updated AS (
         UPDATE citas SET status='cancelada', cancelacion_motivo=$1, cancelado_por='webhook', updated_at=now()
         WHERE id=$2 AND tenant_id=$3 AND status != 'cancelada'
         RETURNING id, fecha, hora_inicio, paciente_nombre, paciente_telefono, sucursal_id, paciente_id, estudio_nombre
       )
       SELECT u.id, u.fecha::text AS fecha, u.hora_inicio, u.paciente_nombre, u.paciente_telefono,
              s.nombre AS sucursal_nombre, u.estudio_nombre, p.email AS paciente_email
       FROM updated u
       JOIN sucursales s ON s.id = u.sucursal_id
       LEFT JOIN pacientes p ON p.id = u.paciente_id`,
      [motivo, id, tenantId]
    )

    const cita = rows[0]
    if (!cita) {
      return NextResponse.json({ error: 'Cita no encontrada o ya cancelada' }, { status: 404 })
    }

    const notificaciones = await notificarCita({
      tenantId,
      tipo: 'cancelacion',
      paciente: { nombre: cita.paciente_nombre, telefono: cita.paciente_telefono, email: cita.paciente_email },
      cita: {
        fecha: cita.fecha,
        hora_inicio: cita.hora_inicio.slice(0, 5),
        sucursal_nombre: cita.sucursal_nombre,
        estudio_nombre: cita.estudio_nombre,
      },
    })

    return NextResponse.json({ success: true, notificaciones })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error interno'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
