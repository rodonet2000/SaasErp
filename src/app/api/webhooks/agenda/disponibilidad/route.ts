import { NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { authenticateWebhook } from '@/shared/lib/api/webhook-auth'
import { runWithTenant } from '@/shared/lib/db/session-context'
import { horarioParaFecha, generarSlots, seSolapan, type SucursalHorario } from '@/shared/lib/agenda/disponibilidad'

const FECHA_REGEX = /^\d{4}-\d{2}-\d{2}$/
const UUID_REGEX = /^[0-9a-f-]{36}$/i

// GET /api/webhooks/agenda/disponibilidad?sucursal_id=&fecha=YYYY-MM-DD&duracion_minutos=
// Nota: doctor_id ya no aplica (dominio de conflicto es la sucursal, hay un
// unico doctor generico compartido). Se acepta por compatibilidad pero se ignora.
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
    const sp = req.nextUrl.searchParams
    const sucursalId = sp.get('sucursal_id')
    const fecha = sp.get('fecha')
    const duracionParam = sp.get('duracion_minutos')

    if (!sucursalId || !UUID_REGEX.test(sucursalId)) {
      return NextResponse.json({ error: 'sucursal_id invalido' }, { status: 400 })
    }
    if (!fecha || !FECHA_REGEX.test(fecha)) {
      return NextResponse.json({ error: 'fecha invalida (formato YYYY-MM-DD)' }, { status: 400 })
    }

    let duracionMinutos = 30
    if (duracionParam !== null) {
      duracionMinutos = Number(duracionParam)
      if (!Number.isInteger(duracionMinutos) || duracionMinutos < 5 || duracionMinutos > 240) {
        return NextResponse.json({ error: 'duracion_minutos debe ser un entero entre 5 y 240' }, { status: 400 })
      }
    }

    const { rows: sucursales } = await pool.query<SucursalHorario>(
      `SELECT hora_apertura, hora_cierre, hora_apertura_sab, hora_cierre_sab
       FROM sucursales WHERE id=$1 AND tenant_id=$2 AND is_active=true`,
      [sucursalId, tenantId]
    )
    const sucursal = sucursales[0]
    if (!sucursal) {
      return NextResponse.json({ error: 'Sucursal no encontrada' }, { status: 404 })
    }

    const horario = horarioParaFecha(sucursal, fecha)
    if (!horario) {
      return NextResponse.json({ fecha, sucursal_id: sucursalId, abierto: false, slots: [] })
    }

    const slots = generarSlots(horario.apertura, horario.cierre, duracionMinutos)

    // Ocupacion por SUCURSAL: todas las citas activas de la sucursal ese dia,
    // sin importar doctor (unico doctor generico compartido).
    const { rows: citas } = await pool.query<{ hora_inicio: string; hora_fin: string | null }>(
      `SELECT hora_inicio, hora_fin FROM citas
       WHERE tenant_id=$1 AND sucursal_id=$2 AND fecha=$3 AND status IN ('agendada','confirmada')`,
      [tenantId, sucursalId, fecha]
    )

    const slotsConDisponibilidad = slots.map(slot => {
      const ocupado = citas.some(c =>
        seSolapan(slot.hora_inicio, slot.hora_fin, c.hora_inicio.slice(0, 5), (c.hora_fin ?? c.hora_inicio).slice(0, 5))
      )
      return { ...slot, disponible: !ocupado }
    })

    return NextResponse.json({
      fecha,
      sucursal_id: sucursalId,
      abierto: true,
      horario,
      slots: slotsConDisponibilidad,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error interno'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
