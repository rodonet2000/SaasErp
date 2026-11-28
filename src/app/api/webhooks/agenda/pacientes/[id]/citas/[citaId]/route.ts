import { NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { authenticateWebhook } from '@/shared/lib/api/webhook-auth'
import { runWithTenant } from '@/shared/lib/db/session-context'
import { fechaHoraMexico } from '@/shared/lib/utils'
import { notificarCita } from '@/shared/lib/notificaciones/citas'

const UUID_REGEX = /^[0-9a-f-]{36}$/i

// DELETE /api/webhooks/agenda/pacientes/[id]/citas/[citaId]?telefono=&motivo=
// Cancelacion de una cita hecha por el propio paciente.
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; citaId: string }> }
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
  params: Promise<{ id: string; citaId: string }>,
  tenantId: string
) {
  try {
    const { id, citaId } = await params
    if (!UUID_REGEX.test(id) || !UUID_REGEX.test(citaId)) {
      return NextResponse.json({ error: 'id invalido' }, { status: 400 })
    }

    const sp = req.nextUrl.searchParams
    const telefono = sp.get('telefono')
    if (!telefono) {
      return NextResponse.json({ error: 'telefono es requerido' }, { status: 400 })
    }
    const telefonoNormalizado = telefono.replace(/\D/g, '')

    const body = await req.json().catch(() => ({}))
    const motivo = (typeof body?.motivo === 'string' ? body.motivo : sp.get('motivo')) ?? null
    const motivoLimpio = motivo ? motivo.trim().slice(0, 500) || null : null

    // Verificacion anti-enumeracion: el telefono debe coincidir con el del
    // paciente antes de exponer cualquier dato de la cita.
    const { rows: pacientes } = await pool.query<{ id: string; email: string | null }>(
      `SELECT id, email FROM pacientes
       WHERE id=$1 AND tenant_id=$2 AND regexp_replace(telefono, '\\D', '', 'g') = $3`,
      [id, tenantId, telefonoNormalizado]
    )
    const paciente = pacientes[0]
    if (!paciente) {
      return NextResponse.json({ error: 'Paciente no encontrado' }, { status: 404 })
    }

    const { rows: citasRows } = await pool.query<{
      id: string; fecha: string; hora_inicio: string; status: string
      paciente_nombre: string; paciente_telefono: string | null
      sucursal_nombre: string; estudio_nombre: string | null
    }>(
      `SELECT c.id, c.fecha::text AS fecha, c.hora_inicio, c.status,
              c.paciente_nombre, c.paciente_telefono, s.nombre AS sucursal_nombre, c.estudio_nombre
       FROM citas c
       JOIN sucursales s ON s.id = c.sucursal_id
       WHERE c.id=$1 AND c.tenant_id=$2 AND c.paciente_id=$3`,
      [citaId, tenantId, id]
    )
    const cita = citasRows[0]
    if (!cita) {
      return NextResponse.json({ error: 'Cita no encontrada' }, { status: 404 })
    }

    if (!['agendada', 'confirmada'].includes(cita.status)) {
      return NextResponse.json({ error: 'La cita ya fue cancelada o atendida' }, { status: 409 })
    }

    const horaInicioHHMM = cita.hora_inicio.slice(0, 5)
    if (`${cita.fecha}T${horaInicioHHMM}` <= fechaHoraMexico().slice(0, 16)) {
      return NextResponse.json({ error: 'No se pueden cancelar citas que ya pasaron' }, { status: 422 })
    }

    const { rows: updated } = await pool.query<{ id: string }>(
      `UPDATE citas SET status='cancelada', cancelacion_motivo=$1, cancelado_por='paciente', updated_at=now()
       WHERE id=$2 AND tenant_id=$3 AND status IN ('agendada','confirmada')
       RETURNING id`,
      [motivoLimpio, citaId, tenantId]
    )
    if (!updated[0]) {
      return NextResponse.json({ error: 'La cita ya fue cancelada o atendida' }, { status: 409 })
    }

    const notificaciones = await notificarCita({
      tenantId,
      tipo: 'cancelacion',
      paciente: { nombre: cita.paciente_nombre, telefono: cita.paciente_telefono, email: paciente.email },
      cita: {
        fecha: cita.fecha,
        hora_inicio: horaInicioHHMM,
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
