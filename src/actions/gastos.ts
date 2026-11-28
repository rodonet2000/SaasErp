'use server'

import { redirect } from 'next/navigation'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { getEffectiveSucursalId } from '@/shared/lib/db/active-sucursal'
import { gastoSchema } from '@/shared/lib/validations'

async function getUserContext() {
  const session = await getSession()
  if (!session) redirect('/login')
  return session
}

export async function registrarGasto(formData: FormData) {
  const session = await getUserContext()
  if (session.role === 'asesor') return { error: 'No autorizado' }

  const parsed = gastoSchema.safeParse({
    concepto: formData.get('concepto'),
    monto: formData.get('monto'),
    categoria: formData.get('categoria'),
  })
  if (!parsed.success) return { error: parsed.error.errors[0].message }

  const effectiveSucursalId = await getEffectiveSucursalId(session)
  // recepcion: su sucursal fija; direccion: sucursal activa (ignora el campo del form)
  const sucursalId = session.role === 'recepcion'
    ? session.sucursalId
    : effectiveSucursalId

  await pool.query(
    `INSERT INTO gastos_caja_chica (concepto, monto, categoria, tenant_id, sucursal_id, registrado_por)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [parsed.data.concepto, parsed.data.monto, parsed.data.categoria,
     session.tenantId, sucursalId, session.userId]
  )
  return { success: true }
}

export async function getGastosDelDia(sucursalId: string, fecha?: string) {
  await getUserContext()
  const targetDate = fecha || new Date().toISOString().split('T')[0]

  const { rows } = await pool.query(
    `SELECT g.*, json_build_object('full_name', p.full_name) AS profiles
     FROM gastos_caja_chica g
     JOIN profiles p ON p.id = g.registrado_por
     WHERE g.sucursal_id = $1
       AND g.fecha >= $2::date
       AND g.fecha < ($2::date + INTERVAL '1 day')
     ORDER BY g.fecha DESC`,
    [sucursalId, targetDate]
  )
  return rows
}

export async function getCorteDeCaja(sucursalId: string, fecha?: string) {
  await getUserContext()
  const targetDate = fecha || new Date().toISOString().split('T')[0]

  const { rows: ordenRows } = await pool.query(
    `SELECT metodo_pago, total FROM ordenes
     WHERE sucursal_id=$1 AND estado != 'cancelado'
       AND fecha >= $2::date AND fecha < ($2::date + INTERVAL '1 day')`,
    [sucursalId, targetDate]
  )

  const entradasMap = new Map<string, { count: number; total: number }>()
  for (const o of ordenRows) {
    const key = o.metodo_pago || 'efectivo'
    const e = entradasMap.get(key) || { count: 0, total: 0 }
    entradasMap.set(key, { count: e.count + 1, total: e.total + Number(o.total) })
  }
  const entradas = Array.from(entradasMap.entries()).map(([metodo_pago, { count, total }]) => ({
    metodo_pago, num_ordenes: count, total,
  }))

  const { rows: gastoRows } = await pool.query(
    `SELECT categoria, monto FROM gastos_caja_chica
     WHERE sucursal_id=$1
       AND fecha >= $2::date AND fecha < ($2::date + INTERVAL '1 day')`,
    [sucursalId, targetDate]
  )

  const salidasMap = new Map<string, number>()
  for (const g of gastoRows) {
    salidasMap.set(g.categoria, (salidasMap.get(g.categoria) || 0) + Number(g.monto))
  }
  const salidas = Array.from(salidasMap.entries()).map(([categoria, total]) => ({ categoria, total }))

  // Receivables now live in `cobranza_documentos` (PRP-012). `saldo` is the
  // outstanding balance, so a partially paid document contributes only what is
  // still owed — the legacy table could only count the full original amount.
  const { rows: cpcRows } = await pool.query(
    `SELECT saldo AS monto FROM cobranza_documentos
      WHERE sucursal_id = $1 AND estado IN ('pendiente', 'parcial')`,
    [sucursalId]
  )

  const totalEntradas = entradas.reduce((s, e) => s + e.total, 0)
  const totalSalidas = salidas.reduce((s, g) => s + g.total, 0)
  const cuentasPorCobrar = cpcRows.reduce((s, c) => s + Number(c.monto), 0)

  return {
    fecha: targetDate, sucursal_id: sucursalId,
    entradas, salidas,
    total_entradas: totalEntradas, total_salidas: totalSalidas,
    neto: totalEntradas - totalSalidas,
    cuentas_por_cobrar: cuentasPorCobrar,
  }
}

export async function deleteGasto(id: string) {
  const session = await getUserContext()
  if (session.role === 'asesor') return { error: 'No autorizado' }
  await pool.query(`DELETE FROM gastos_caja_chica WHERE id=$1`, [id])
  return { success: true }
}

export async function getSesionCajaActiva(sucursalId: string) {
  const session = await getUserContext()
  const today = new Date().toISOString().split('T')[0]
  const { rows } = await pool.query(
    `SELECT sc.*, p.full_name AS usuario_apertura_nombre
     FROM sesiones_caja sc
     LEFT JOIN profiles p ON p.id = sc.usuario_apertura
     WHERE sc.tenant_id = $1
       AND sc.sucursal_id = $2
       AND sc.fecha = $3::date
     ORDER BY sc.hora_apertura DESC
     LIMIT 1`,
    [session.tenantId, sucursalId, today]
  )
  return rows[0] ?? null
}

export async function abrirSesionCaja(sucursalId: string, fondoInicial: number) {
  const session = await getUserContext()
  if (session.role === 'asesor') return { error: 'No autorizado' }
  const today = new Date().toISOString().split('T')[0]

  // Check if already open today
  const { rows: existing } = await pool.query(
    `SELECT id FROM sesiones_caja WHERE tenant_id=$1 AND sucursal_id=$2 AND fecha=$3::date`,
    [session.tenantId, sucursalId, today]
  )
  if (existing.length > 0) {
    await pool.query(
      `UPDATE sesiones_caja SET fondo_inicial=$1, hora_apertura=NOW(), usuario_apertura=$2,
         efectivo_declarado=NULL, hora_cierre=NULL
       WHERE id=$3`,
      [fondoInicial, session.userId, existing[0].id]
    )
    return { success: true }
  }

  await pool.query(
    `INSERT INTO sesiones_caja (tenant_id, sucursal_id, fecha, fondo_inicial, usuario_apertura)
     VALUES ($1, $2, $3::date, $4, $5)`,
    [session.tenantId, sucursalId, today, fondoInicial, session.userId]
  )
  return { success: true }
}

export async function cerrarSesionCaja(sesionId: string, efectivoDeclarado: number) {
  const session = await getUserContext()
  if (session.role === 'asesor') return { error: 'No autorizado' }
  await pool.query(
    `UPDATE sesiones_caja SET efectivo_declarado=$1, hora_cierre=NOW(), usuario_cierre=$2
     WHERE id=$3 AND tenant_id=$4`,
    [efectivoDeclarado, session.userId, sesionId, session.tenantId]
  )
  return { success: true }
}

export async function getCorteDetallado(sucursalId: string, fecha?: string) {
  const session = await getUserContext()
  const targetDate = fecha || new Date().toISOString().split('T')[0]

  // Entradas por método de pago
  const { rows: ordenRows } = await pool.query(
    `SELECT metodo_pago, total, id FROM ordenes
     WHERE sucursal_id=$1 AND tenant_id=$2 AND estado != 'cancelado'
       AND fecha >= $3::date AND fecha < ($3::date + INTERVAL '1 day')`,
    [sucursalId, session.tenantId, targetDate]
  )

  const entradasMap = new Map<string, { count: number; total: number }>()
  for (const o of ordenRows) {
    const key = o.metodo_pago || 'efectivo'
    const e = entradasMap.get(key) || { count: 0, total: 0 }
    entradasMap.set(key, { count: e.count + 1, total: e.total + Number(o.total) })
  }
  const entradas = Array.from(entradasMap.entries()).map(([metodo_pago, { count, total }]) => ({
    metodo_pago, num_ordenes: count, total,
  }))

  // Gastos de caja chica
  const { rows: gastoRows } = await pool.query(
    `SELECT g.concepto, g.monto, g.categoria, p.full_name AS registrado_por_nombre
     FROM gastos_caja_chica g
     LEFT JOIN profiles p ON p.id = g.registrado_por
     WHERE g.sucursal_id=$1 AND g.tenant_id=$2
       AND g.fecha >= $3::date AND g.fecha < ($3::date + INTERVAL '1 day')
     ORDER BY g.fecha`,
    [sucursalId, session.tenantId, targetDate]
  )

  // Breakdown por estudio (categoría)
  const { rows: estudiosRows } = await pool.query(
    `SELECT e.nombre AS estudio, SUM(oi.cantidad) AS cantidad, SUM(oi.importe) AS total
     FROM orden_items oi
     JOIN ordenes o ON o.id = oi.orden_id
     JOIN estudios e ON e.id = oi.estudio_id
     WHERE o.sucursal_id=$1 AND o.tenant_id=$2 AND o.estado != 'cancelado'
       AND o.fecha >= $3::date AND o.fecha < ($3::date + INTERVAL '1 day')
     GROUP BY e.nombre
     ORDER BY total DESC`,
    [sucursalId, session.tenantId, targetDate]
  )

  // Sesión activa
  const { rows: sesionRows } = await pool.query(
    `SELECT sc.*, p.full_name AS usuario_apertura_nombre
     FROM sesiones_caja sc
     LEFT JOIN profiles p ON p.id = sc.usuario_apertura
     WHERE sc.tenant_id=$1 AND sc.sucursal_id=$2 AND sc.fecha=$3::date
     ORDER BY sc.hora_apertura DESC LIMIT 1`,
    [session.tenantId, sucursalId, targetDate]
  )
  const sesion = sesionRows[0] ?? null

  // Sucursal nombre
  const { rows: sucRows } = await pool.query(
    `SELECT nombre FROM sucursales WHERE id=$1`, [sucursalId]
  )

  const totalEntradas = entradas.reduce((s, e) => s + e.total, 0)
  const totalGastos = gastoRows.reduce((s, g) => s + Number(g.monto), 0)
  const efectivoEntradas = entradas.find(e => e.metodo_pago === 'efectivo')?.total ?? 0
  const efectivoEsperado = Number(sesion?.fondo_inicial ?? 0) + efectivoEntradas - totalGastos
  const efectivoDeclarado = sesion?.efectivo_declarado != null ? Number(sesion.efectivo_declarado) : null
  const diferencia = efectivoDeclarado != null ? efectivoDeclarado - efectivoEsperado : null

  return {
    fecha: targetDate,
    sucursal_id: sucursalId,
    sucursal_nombre: sucRows[0]?.nombre ?? '',
    sesion,
    entradas,
    gastos: gastoRows,
    estudios: estudiosRows.map(r => ({
      estudio: r.estudio,
      cantidad: Number(r.cantidad),
      total: Number(r.total),
    })),
    total_entradas: totalEntradas,
    total_gastos: totalGastos,
    efectivo_entradas: efectivoEntradas,
    efectivo_esperado: efectivoEsperado,
    efectivo_declarado: efectivoDeclarado,
    diferencia,
    num_ordenes: ordenRows.length,
    ticket_promedio: ordenRows.length > 0 ? totalEntradas / ordenRows.length : 0,
  }
}
