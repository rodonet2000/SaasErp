'use server'

import { redirect } from 'next/navigation'
import pool, { applyTenantContext } from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'

async function requireCoordinador() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'coordinador' && session.role !== 'direccion') redirect('/dashboard')
  return session
}

// ─────────────────────────────────────────────────────────────────────────────
// Buscar doctores para borrar
// ─────────────────────────────────────────────────────────────────────────────
export async function buscarDoctoresParaBorrar(search: string) {
  const session = await requireCoordinador()
  const { rows } = await pool.query(
    `SELECT d.id, d.nombre, d.telefono, d.email,
            COALESCE(e.nombre, 'Sin especialidad') AS especialidad,
            COUNT(o.id)::int  AS total_ordenes,
            MAX(o.fecha)      AS ultima_orden
     FROM doctores d
     LEFT JOIN especialidades e ON e.id = d.especialidad_id
     LEFT JOIN ordenes o ON o.doctor_id = d.id AND o.estado != 'cancelado'
     WHERE d.tenant_id = $1
       AND d.is_active = true
       AND (d.nombre ILIKE $2 OR d.telefono ILIKE $2)
     GROUP BY d.id, d.nombre, d.telefono, d.email, e.nombre
     ORDER BY d.nombre
     LIMIT 50`,
    [session.tenantId, `%${search}%`]
  )
  return rows
}

// ─────────────────────────────────────────────────────────────────────────────
// Borrar (desactivar) doctor con bitácora
// ─────────────────────────────────────────────────────────────────────────────
export async function borrarDoctor(doctorId: string, motivo: string) {
  const session = await requireCoordinador()

  const { rows: perfilRows } = await pool.query(
    'SELECT full_name FROM profiles WHERE id = $1',
    [session.userId]
  )
  const usuarioNombre = perfilRows[0]?.full_name ?? session.userId

  const { rows: docRows } = await pool.query(
    'SELECT nombre FROM doctores WHERE id = $1 AND tenant_id = $2 AND is_active = true',
    [doctorId, session.tenantId]
  )
  if (!docRows[0]) return { error: 'Doctor no encontrado o ya está inactivo' }
  const nombreOriginal = docRows[0].nombre

  const { rows: ordRows } = await pool.query(
    `SELECT COUNT(*)::int AS total FROM ordenes
     WHERE doctor_id = $1 AND estado != 'cancelado'`,
    [doctorId]
  )
  const totalOrdenes = ordRows[0]?.total ?? 0

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await applyTenantContext(client)

    await client.query(
      'UPDATE doctores SET is_active = false WHERE id = $1 AND tenant_id = $2',
      [doctorId, session.tenantId]
    )

    await client.query(
      `INSERT INTO bitacora_acciones
         (tenant_id, usuario_id, usuario_nombre, accion, entidad, entidad_id, detalle)
       VALUES ($1, $2, $3, 'borrar_doctor', 'doctores', $4, $5::jsonb)`,
      [
        session.tenantId, session.userId, usuarioNombre, doctorId,
        JSON.stringify({ nombre_original: nombreOriginal, total_ordenes: totalOrdenes, motivo }),
      ]
    )

    await client.query('COMMIT')
    return { ok: true, nombre: nombreOriginal, total_ordenes: totalOrdenes }
  } catch (e) {
    await client.query('ROLLBACK')
    console.error('[borrarDoctor]', e)
    return { error: 'Error al borrar el doctor' }
  } finally {
    client.release()
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Buscar pacientes (conservado por si se usa en otro lugar)
// ─────────────────────────────────────────────────────────────────────────────
export async function buscarPacientes(search: string) {
  const session = await requireCoordinador()
  const { rows } = await pool.query(
    `SELECT p.id, p.nombre, p.telefono, p.email,
            COUNT(o.id)::int AS total_ordenes,
            MAX(o.fecha)     AS ultima_orden
     FROM pacientes p
     LEFT JOIN ordenes o ON o.paciente_id = p.id AND o.estado != 'cancelado'
     WHERE p.tenant_id = $1
       AND (p.nombre ILIKE $2 OR p.telefono ILIKE $2)
       AND p.nombre NOT LIKE '[ANONIMIZADO%'
     GROUP BY p.id, p.nombre, p.telefono, p.email
     ORDER BY p.nombre
     LIMIT 50`,
    [session.tenantId, `%${search}%`]
  )
  return rows
}

// ─────────────────────────────────────────────────────────────────────────────
// Anonimizar paciente
// ─────────────────────────────────────────────────────────────────────────────
export async function anonimizarPaciente(pacienteId: string, motivo: string) {
  const session = await requireCoordinador()

  const { rows: perfilRows } = await pool.query(
    'SELECT full_name FROM profiles WHERE id = $1',
    [session.userId]
  )
  const usuarioNombre = perfilRows[0]?.full_name ?? session.userId

  const { rows: pacRows } = await pool.query(
    'SELECT nombre FROM pacientes WHERE id = $1 AND tenant_id = $2',
    [pacienteId, session.tenantId]
  )
  if (!pacRows[0]) return { error: 'Paciente no encontrado' }
  const nombreOriginal = pacRows[0].nombre

  const { rows: ordRows } = await pool.query(
    'SELECT COUNT(*)::int AS total FROM ordenes WHERE paciente_id = $1',
    [pacienteId]
  )
  const totalOrdenes = ordRows[0]?.total ?? 0

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await applyTenantContext(client)
    await client.query(
      `UPDATE pacientes SET
         nombre           = $1,
         telefono         = NULL,
         email            = NULL,
         edad             = NULL,
         fecha_nacimiento = NULL
       WHERE id = $2 AND tenant_id = $3`,
      [`[ANONIMIZADO - ${new Date().toISOString().slice(0,10)}]`, pacienteId, session.tenantId]
    )
    await client.query(
      `INSERT INTO bitacora_acciones
         (tenant_id, usuario_id, usuario_nombre, accion, entidad, entidad_id, detalle)
       VALUES ($1, $2, $3, 'anonimizar_paciente', 'pacientes', $4, $5::jsonb)`,
      [session.tenantId, session.userId, usuarioNombre, pacienteId,
       JSON.stringify({ nombre_original: nombreOriginal, total_ordenes: totalOrdenes, motivo })]
    )
    await client.query('COMMIT')
    return { ok: true, nombre: nombreOriginal, total_ordenes: totalOrdenes }
  } catch (e) {
    await client.query('ROLLBACK')
    console.error('[anonimizarPaciente]', e)
    return { error: 'Error al anonimizar el paciente' }
  } finally {
    client.release()
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Listar doctores para unificación
// ─────────────────────────────────────────────────────────────────────────────
export async function getDoctoresParaUnificar(search: string) {
  const session = await requireCoordinador()
  const trimmed = search.trim()
  const { rows } = await pool.query(
    `SELECT d.id, d.nombre,
            COALESCE(e.nombre, 'Sin especialidad') AS especialidad,
            COUNT(o.id)::int                        AS total_ordenes
     FROM doctores d
     LEFT JOIN especialidades e ON e.id = d.especialidad_id
     LEFT JOIN ordenes o ON o.doctor_id = d.id AND o.estado != 'cancelado'
     WHERE d.tenant_id = $1
       AND d.is_active = true
       AND ($2 = '' OR d.nombre ILIKE $3)
     GROUP BY d.id, d.nombre, e.nombre
     ORDER BY d.nombre
     LIMIT 100`,
    [session.tenantId, trimmed, `%${trimmed}%`]
  )
  return rows
}

// ─────────────────────────────────────────────────────────────────────────────
// Unificar doctores
// ─────────────────────────────────────────────────────────────────────────────
export async function unificarDoctores(
  doctorMaestroId: string,
  doctorDuplicadosIds: string[],
  motivo: string
) {
  const session = await requireCoordinador()

  if (!doctorMaestroId)                return { error: 'Falta el doctor maestro' }
  if (!doctorDuplicadosIds?.length)    return { error: 'Selecciona al menos un doctor duplicado' }
  if (doctorDuplicadosIds.includes(doctorMaestroId))
    return { error: 'El doctor maestro no puede estar en la lista de duplicados' }
  if (!motivo?.trim())                 return { error: 'El motivo es obligatorio' }

  const { rows: perfilRows } = await pool.query(
    'SELECT full_name FROM profiles WHERE id = $1',
    [session.userId]
  )
  const usuarioNombre = perfilRows[0]?.full_name ?? session.userId

  const { rows: maestroRows } = await pool.query(
    'SELECT id, nombre FROM doctores WHERE id = $1 AND tenant_id = $2 AND is_active = true',
    [doctorMaestroId, session.tenantId]
  )
  if (!maestroRows[0]) return { error: 'Doctor maestro no encontrado o ya inactivo' }

  const { rows: dupRows } = await pool.query(
    `SELECT id, nombre FROM doctores
     WHERE id = ANY($1::uuid[]) AND tenant_id = $2 AND is_active = true`,
    [doctorDuplicadosIds, session.tenantId]
  )
  if (!dupRows.length) return { error: 'Ningún doctor duplicado encontrado o ya estaban inactivos' }

  // Contar órdenes a reasignar
  const { rows: countRows } = await pool.query(
    'SELECT COUNT(*)::int AS total FROM ordenes WHERE doctor_id = ANY($1::uuid[])',
    [dupRows.map(d => d.id)]
  )
  const totalOrdenes = countRows[0]?.total ?? 0

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await applyTenantContext(client)

    // 1. Reasignar órdenes al maestro
    await client.query(
      'UPDATE ordenes SET doctor_id = $1 WHERE doctor_id = ANY($2::uuid[])',
      [doctorMaestroId, dupRows.map(d => d.id)]
    )

    // 2. Reasignar citas al maestro (si la tabla tiene doctor_id)
    try {
      await client.query(
        'UPDATE citas SET doctor_id = $1 WHERE doctor_id = ANY($2::uuid[])',
        [doctorMaestroId, dupRows.map(d => d.id)]
      )
    } catch {
      // La tabla citas puede no tener doctor_id en algunos entornos — ignorar
    }

    // 3. Desactivar duplicados
    await client.query(
      'UPDATE doctores SET is_active = false WHERE id = ANY($1::uuid[]) AND tenant_id = $2',
      [dupRows.map(d => d.id), session.tenantId]
    )

    // 4. Bitácora
    await client.query(
      `INSERT INTO bitacora_acciones
         (tenant_id, usuario_id, usuario_nombre, accion, entidad, entidad_id, detalle)
       VALUES ($1, $2, $3, 'unificar_doctores', 'doctores', $4, $5::jsonb)`,
      [
        session.tenantId, session.userId, usuarioNombre, doctorMaestroId,
        JSON.stringify({
          doctor_maestro:     { id: doctorMaestroId, nombre: maestroRows[0].nombre },
          doctores_unificados: dupRows.map(d => ({ id: d.id, nombre: d.nombre })),
          ordenes_reasignadas: totalOrdenes,
          motivo,
        }),
      ]
    )

    await client.query('COMMIT')
    return { ok: true, ordenes_reasignadas: totalOrdenes, doctores_unificados: dupRows.length }
  } catch (e) {
    await client.query('ROLLBACK')
    console.error('[unificarDoctores]', e)
    return { error: `Error al unificar: ${(e as Error).message ?? 'Error desconocido'}` }
  } finally {
    client.release()
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Bitácora
// ─────────────────────────────────────────────────────────────────────────────
export async function getBitacora() {
  const session = await requireCoordinador()
  const { rows } = await pool.query(
    `SELECT id, usuario_nombre, accion, entidad, entidad_id, detalle, created_at
     FROM bitacora_acciones
     WHERE tenant_id = $1
     ORDER BY created_at DESC LIMIT 100`,
    [session.tenantId]
  )
  return rows
}
