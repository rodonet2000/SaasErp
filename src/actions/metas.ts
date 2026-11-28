'use server'

import { redirect } from 'next/navigation'
import pool, { applyTenantContext } from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { metaSchema } from '@/shared/lib/validations'

async function getUserContext() {
  const session = await getSession()
  if (!session) redirect('/login')
  return session
}

export async function setMeta(formData: FormData) {
  const session = await getUserContext()
  if (session.role !== 'direccion') return { error: 'Solo Direccion puede establecer metas' }

  const parsed = metaSchema.safeParse({
    anio: formData.get('anio'),
    mes: formData.get('mes'),
    meta_monto: formData.get('meta_monto'),
    sucursal_id: formData.get('sucursal_id'),
  })
  if (!parsed.success) return { error: parsed.error.errors[0].message }

  await pool.query(
    `INSERT INTO metas_mensuales (tenant_id, sucursal_id, anio, mes, meta_monto)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (tenant_id, sucursal_id, anio, mes) DO UPDATE SET meta_monto = EXCLUDED.meta_monto`,
    [session.tenantId, parsed.data.sucursal_id, parsed.data.anio,
     parsed.data.mes, parsed.data.meta_monto]
  )
  return { success: true }
}

export async function getReporteAnual(sucursalId: string, anio: number) {
  const session = await getUserContext()

  const metaRows = sucursalId
    ? (await pool.query(
        `SELECT mes, meta_monto FROM metas_mensuales WHERE sucursal_id=$1 AND anio=$2`,
        [sucursalId, anio]
      )).rows
    : []

  const params: unknown[] = [session.tenantId, `${anio}-01-01`, `${anio + 1}-01-01`]
  let sucursalClause = ''
  if (sucursalId) {
    params.push(sucursalId)
    sucursalClause = `AND sucursal_id = $${params.length}`
  }

  const { rows: ordenRows } = await pool.query(
    `SELECT fecha, total FROM ordenes
     WHERE tenant_id = $1 AND estado != 'cancelado'
       AND fecha >= $2::date AND fecha < $3::date
       ${sucursalClause}`,
    params
  )

  const ingresosPorMes = new Map<number, number>()
  for (const o of ordenRows) {
    const mes = new Date(o.fecha).getMonth() + 1
    ingresosPorMes.set(mes, (ingresosPorMes.get(mes) || 0) + Number(o.total))
  }
  const metasMap = new Map<number, number>()
  for (const m of metaRows) {
    metasMap.set(m.mes, Number(m.meta_monto))
  }

  const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio',
                  'Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']

  return Array.from({ length: 12 }, (_, i) => {
    const mes = i + 1
    const ingresos = ingresosPorMes.get(mes) || 0
    const meta = metasMap.get(mes) || 0
    const brecha = ingresos - meta
    const porcentaje = meta > 0 ? Math.round((ingresos / meta) * 1000) / 10 : 0
    return { mes, mes_nombre: MESES[i], ingresos, meta, brecha, porcentaje }
  })
}

/**
 * Outstanding receivables (PRP-012). Reads `cobranza_documentos` — the legacy
 * `cuentas_por_cobrar` table is no longer consulted.
 *
 * `monto` carries the OUTSTANDING balance (`saldo`), not the original total,
 * so a partially paid document shows what is still owed. The joined shape is
 * kept compatible with the existing finance screen; the full statement of
 * account lands in its own module.
 */
export async function getCuentasPorCobrar(sucursalId?: string) {
  const session = await getUserContext()
  if (session.role !== 'direccion') return []

  const params: unknown[] = [session.tenantId]
  let sucursalClause = ''
  if (sucursalId) {
    params.push(sucursalId)
    sucursalClause = `AND d.sucursal_id = $2`
  }

  const { rows } = await pool.query(
    `SELECT d.id,
            d.saldo AS monto,
            d.total,
            d.folio,
            d.tipo,
            d.fecha_emision,
            d.fecha_vencimiento,
            d.estado,
            d.created_at,
            CASE WHEN pa.id IS NULL THEN NULL ELSE
              json_build_object(
                'paciente_id', pa.id,
                'pacientes', json_build_object('nombre', pa.nombre)
              )
            END AS ordenes,
            CASE WHEN s.id IS NULL THEN NULL ELSE
              json_build_object('nombre', s.nombre)
            END AS sucursales,
            json_build_object('nombre', cv.nombre) AS convenios
     FROM cobranza_documentos d
     JOIN convenios cv  ON cv.id = d.convenio_id
     LEFT JOIN ordenes o   ON o.id = d.orden_id
     LEFT JOIN pacientes pa ON pa.id = o.paciente_id
     LEFT JOIN sucursales s ON s.id = d.sucursal_id
     WHERE d.tenant_id = $1
       AND d.estado IN ('pendiente', 'parcial')
       ${sucursalClause}
     ORDER BY d.fecha_vencimiento ASC, d.created_at DESC`,
    params
  )
  return rows
}

/**
 * Settles a receivable in full by recording a payment in the ledger.
 *
 * The balance is never written directly: this inserts a `cobranza_abonos` row
 * plus its application, and the `cobranza_recalcular_saldo()` trigger derives
 * the new balance and status. That keeps the document reversible — cancelling
 * the payment restores the balance — and keeps every peso traceable to a
 * movement.
 */
export async function marcarCobrada(id: string) {
  const session = await getUserContext()
  if (session.role !== 'direccion') return { error: 'No autorizado' }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await applyTenantContext(client)

    // FOR UPDATE: blocks a concurrent payment from reading the same balance
    const { rows } = await client.query<{
      sucursal_id: string | null
      convenio_id: string
      saldo: string
      estado: string
    }>(
      `SELECT sucursal_id, convenio_id, saldo, estado
         FROM cobranza_documentos
        WHERE id = $1 AND tenant_id = $2
        FOR UPDATE`,
      [id, session.tenantId]
    )

    const doc = rows[0]
    if (!doc) {
      await client.query('ROLLBACK')
      return { error: 'Documento no encontrado' }
    }
    if (doc.estado === 'cancelado') {
      await client.query('ROLLBACK')
      return { error: 'El documento está cancelado' }
    }

    const saldo = Number(doc.saldo)
    if (saldo <= 0) {
      await client.query('ROLLBACK')
      return { error: 'El documento ya está pagado' }
    }

    const { rows: abonoRows } = await client.query<{ id: string }>(
      `INSERT INTO cobranza_abonos
         (tenant_id, sucursal_id, convenio_id, fecha, monto, metodo_pago, notas, registrado_por)
       VALUES ($1, $2, $3, CURRENT_DATE, $4, 'efectivo', $5, $6)
       RETURNING id`,
      [
        session.tenantId,
        doc.sucursal_id,
        doc.convenio_id,
        saldo,
        'Liquidación total registrada desde Cuentas por Cobrar',
        session.userId,
      ]
    )

    const { rows: parcialidadRows } = await client.query<{ siguiente: number }>(
      `SELECT COALESCE(MAX(parcialidad), 0) + 1 AS siguiente
         FROM cobranza_aplicaciones
        WHERE documento_id = $1`,
      [id]
    )

    await client.query(
      `INSERT INTO cobranza_aplicaciones
         (tenant_id, abono_id, documento_id, monto_aplicado,
          parcialidad, saldo_anterior, saldo_insoluto)
       VALUES ($1, $2, $3, $4, $5, $6, 0)`,
      [
        session.tenantId,
        abonoRows[0].id,
        id,
        saldo,
        parcialidadRows[0].siguiente,
        saldo,
      ]
    )

    // The trigger leaves the document at saldo 0 / estado 'pagado'.
    await client.query('COMMIT')
    return { success: true }
  } catch (err) {
    await client.query('ROLLBACK')
    const message = err instanceof Error ? err.message : 'Error al registrar el cobro'
    return { error: message }
  } finally {
    client.release()
  }
}
