import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import pool, { applyTenantContext } from '@/shared/lib/db/pool'
import { authenticateWebhook } from '@/shared/lib/api/webhook-auth'
import { runWithTenant } from '@/shared/lib/db/session-context'
import { fechaHoyMexico } from '@/shared/lib/utils'
import { horarioParaFecha, seSolapan, sumarMinutos, toMin, type SucursalHorario } from '@/shared/lib/agenda/disponibilidad'
import { notificarCita } from '@/shared/lib/notificaciones/citas'

const HORA_REGEX = /^\d{2}:\d{2}(:\d{2})?$/
const DURACION_DEFAULT_MIN = 30

const crearCitaSchema = z.object({
  sucursal_id: z.string().uuid(),
  // doctor_id se acepta por compatibilidad pero se IGNORA: el servidor siempre
  // resuelve el doctor generico "A QUIEN CORRESPONDA" (unico doctor de la agenda).
  doctor_id: z.string().uuid().optional(),
  paciente_id: z.string().uuid().optional(),
  paciente_nombre: z.string().trim().min(2, 'paciente_nombre debe tener al menos 2 caracteres').optional(),
  paciente_telefono: z.string().trim().min(1).optional(),
  estudio_id: z.string().uuid().optional(),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'fecha invalida (formato YYYY-MM-DD)'),
  hora_inicio: z.string().regex(HORA_REGEX, 'hora_inicio invalida (formato HH:MM)'),
  hora_fin: z.string().regex(HORA_REGEX, 'hora_fin invalida (formato HH:MM)').optional(),
  notas: z.string().trim().max(1000).optional(),
})

// POST /api/webhooks/agenda/citas — crear cita
export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateWebhook(req)
    if (auth instanceof NextResponse) return auth
    const { tenantId } = auth

    return await runWithTenant(
      { tenantId, role: 'webhook', userId: '00000000-0000-0000-0000-000000000000' },
      () => handlePost(req, tenantId)
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error interno'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

// Cuerpo original del handler, ejecutado dentro de runWithTenant() para que
// los pool.query()/client.query() de esta función lleven contexto de tenant
// (no hay cookie de sesión en un webhook — ver PRP-011 Fase 1, sección 5).
async function handlePost(req: NextRequest, tenantId: string) {
  try {
    const body = await req.json().catch(() => null)
    const parsed = crearCitaSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Datos invalidos', detalles: parsed.error.flatten() }, { status: 400 })
    }
    const data = parsed.data

    if (data.fecha < fechaHoyMexico()) {
      return NextResponse.json({ error: 'No se pueden agendar citas en fechas pasadas' }, { status: 400 })
    }

    const { rows: sucursales } = await pool.query<SucursalHorario & { id: string; nombre: string }>(
      `SELECT id, nombre, hora_apertura, hora_cierre, hora_apertura_sab, hora_cierre_sab
       FROM sucursales WHERE id=$1 AND tenant_id=$2 AND is_active=true`,
      [data.sucursal_id, tenantId]
    )
    const sucursal = sucursales[0]
    if (!sucursal) {
      return NextResponse.json({ error: 'Sucursal no encontrada o inactiva' }, { status: 404 })
    }

    // El doctor siempre es el generico "A QUIEN CORRESPONDA" — nunca se resuelve
    // por el body. Se resuelve por query en vez de hardcodear el UUID porque el
    // id puede variar entre entornos/tenants.
    const { rows: doctores } = await pool.query<{ id: string }>(
      `SELECT id FROM doctores
       WHERE tenant_id=$1 AND is_active=true AND nombre ILIKE 'A QUIEN%CORRESPONDA%'
       ORDER BY created_at LIMIT 1`,
      [tenantId]
    )
    const doctorId = doctores[0]?.id
    if (!doctorId) {
      return NextResponse.json({ error: 'Servicio no disponible' }, { status: 500 })
    }

    // Vincular paciente existente (opcional): si viene paciente_id, se valida
    // que exista en el tenant y se usan sus datos como fallback de
    // nombre/telefono cuando no vienen explicitos en el body.
    let pacienteNombre = data.paciente_nombre
    let pacienteTelefono = data.paciente_telefono ?? null
    let pacienteEmail: string | null = null
    if (data.paciente_id) {
      const { rows: pacientes } = await pool.query<{ nombre: string; telefono: string | null; email: string | null }>(
        `SELECT nombre, telefono, email FROM pacientes WHERE id=$1 AND tenant_id=$2`,
        [data.paciente_id, tenantId]
      )
      if (!pacientes[0]) {
        return NextResponse.json({ error: 'Paciente no encontrado' }, { status: 404 })
      }
      pacienteNombre = pacienteNombre ?? pacientes[0].nombre
      pacienteTelefono = pacienteTelefono ?? pacientes[0].telefono
      pacienteEmail = pacientes[0].email
    }
    if (!pacienteNombre) {
      return NextResponse.json(
        { error: 'paciente_nombre es requerido cuando no se especifica paciente_id' },
        { status: 400 }
      )
    }

    let estudioNombre: string | null = null
    let duracionMinutos = DURACION_DEFAULT_MIN
    if (data.estudio_id) {
      const { rows: estudios } = await pool.query<{ nombre: string; duracion_minutos: number }>(
        `SELECT nombre, duracion_minutos FROM estudios WHERE id=$1 AND tenant_id=$2 AND is_active=true`,
        [data.estudio_id, tenantId]
      )
      if (!estudios[0]) {
        return NextResponse.json({ error: 'Estudio no encontrado o inactivo' }, { status: 404 })
      }
      estudioNombre = estudios[0].nombre
      duracionMinutos = estudios[0].duracion_minutos

      const { rows: disponibilidad } = await pool.query<{ disponible: boolean }>(
        `SELECT
           NOT EXISTS (SELECT 1 FROM estudio_sucursales WHERE estudio_id=$1)
           OR EXISTS (SELECT 1 FROM estudio_sucursales WHERE estudio_id=$1 AND sucursal_id=$2) AS disponible`,
        [data.estudio_id, data.sucursal_id]
      )
      if (!disponibilidad[0]?.disponible) {
        return NextResponse.json({ error: 'El estudio no está disponible en esta sucursal' }, { status: 422 })
      }
    }

    const horaFin = data.hora_fin ?? sumarMinutos(data.hora_inicio, duracionMinutos)
    if (toMin(horaFin) <= toMin(data.hora_inicio)) {
      return NextResponse.json({ error: 'hora_fin debe ser posterior a hora_inicio' }, { status: 400 })
    }

    const horario = horarioParaFecha(sucursal, data.fecha)
    if (!horario) {
      return NextResponse.json({ error: 'La sucursal esta cerrada en la fecha indicada' }, { status: 409 })
    }
    if (toMin(data.hora_inicio) < toMin(horario.apertura) || toMin(horaFin) > toMin(horario.cierre)) {
      return NextResponse.json(
        { error: `Fuera del horario de atencion (${horario.apertura} - ${horario.cierre})` },
        { status: 409 }
      )
    }

    // Seccion critica: verificar solapamiento e insertar la cita dentro de una
    // misma transaccion, con un advisory lock por SUCURSAL+fecha. El doctor ya
    // no sirve como dominio de conflicto porque es un unico doctor generico
    // compartido por todas las citas: usar doctor+fecha colapsaria todos los
    // horarios de todas las sucursales entre si. El dominio real de conflicto
    // es la sucursal (un mismo lugar/equipo no puede atender dos citas a la vez).
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await applyTenantContext(client)
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `${data.sucursal_id}:${data.fecha}`,
      ])

      const { rows: citasSucursal } = await client.query<{ hora_inicio: string; hora_fin: string | null }>(
        `SELECT hora_inicio, hora_fin FROM citas
         WHERE tenant_id=$1 AND sucursal_id=$2 AND fecha=$3 AND status IN ('agendada','confirmada')`,
        [tenantId, data.sucursal_id, data.fecha]
      )
      const conflicto = citasSucursal.some(c =>
        seSolapan(data.hora_inicio, horaFin, c.hora_inicio.slice(0, 5), (c.hora_fin ?? c.hora_inicio).slice(0, 5))
      )
      if (conflicto) {
        await client.query('ROLLBACK')
        return NextResponse.json({ error: 'Ya existe una cita en ese horario para esta sucursal' }, { status: 409 })
      }

      const { rows } = await client.query<{
        id: string; fecha: string; hora_inicio: string; hora_fin: string | null
        status: string; paciente_nombre: string; estudio_nombre: string | null
      }>(
        `INSERT INTO citas (
           tenant_id, sucursal_id, doctor_id, paciente_id, paciente_nombre, paciente_telefono,
           estudio_id, estudio_nombre, fecha, hora_inicio, hora_fin, notas
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         RETURNING id, fecha::text AS fecha, hora_inicio, hora_fin, status, paciente_nombre, estudio_nombre`,
        [
          tenantId, data.sucursal_id, doctorId, data.paciente_id ?? null, pacienteNombre, pacienteTelefono,
          data.estudio_id ?? null, estudioNombre, data.fecha, data.hora_inicio, horaFin, data.notas ?? null,
        ]
      )

      await client.query('COMMIT')

      const notificaciones = await notificarCita({
        tenantId,
        tipo: 'confirmacion',
        paciente: { nombre: pacienteNombre, telefono: pacienteTelefono, email: pacienteEmail },
        cita: {
          fecha: data.fecha,
          hora_inicio: data.hora_inicio,
          sucursal_nombre: sucursal.nombre,
          estudio_nombre: estudioNombre,
        },
      })

      return NextResponse.json({ ...rows[0], notificaciones }, { status: 201 })
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {})
      throw err
    } finally {
      client.release()
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error interno'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
