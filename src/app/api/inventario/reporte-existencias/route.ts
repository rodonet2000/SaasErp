import { NextRequest, NextResponse } from 'next/server'
import * as XLSX from 'xlsx'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  if (!['direccion', 'administracion'].includes(session.role))
    return NextResponse.json({ error: 'Sin permisos' }, { status: 403 })

  const sp = req.nextUrl.searchParams
  const sucursalId = sp.get('sucursal_id')
  const soloAlerta = sp.get('solo_alerta') === '1'
  const formato    = sp.get('formato') ?? 'json'  // 'json' | 'xlsx'

  const params: unknown[] = [session.tenantId]
  const conds: string[] = ['ie.tenant_id = $1']

  if (sucursalId) { params.push(sucursalId); conds.push(`ie.sucursal_id = $${params.length}`) }
  if (soloAlerta) conds.push('ie.cantidad < i.cantidad_minima')

  const { rows } = await pool.query(
    `SELECT
       s.nombre                                  AS almacen,
       CASE WHEN s.es_almacen_central THEN 'Sí' ELSE 'No' END AS es_central,
       i.nombre                                  AS insumo,
       i.codigo                                  AS codigo,
       i.categoria                               AS categoria,
       i.unidad_medida                           AS unidad,
       ie.cantidad                               AS existencia_actual,
       i.cantidad_minima                         AS stock_minimo,
       CASE WHEN ie.cantidad < i.cantidad_minima THEN 'BAJO MÍNIMO' ELSE 'OK' END AS alerta,
       i.costo_promedio                          AS costo_unitario,
       ROUND(ie.cantidad * i.costo_promedio, 2)  AS valor_inventario,
       ie.updated_at                             AS ultima_actualizacion
     FROM inventario_existencias ie
     JOIN insumos    i ON i.id = ie.insumo_id
     JOIN sucursales s ON s.id = ie.sucursal_id
     WHERE ${conds.join(' AND ')}
     ORDER BY s.nombre, i.nombre`,
    params
  )

  if (formato === 'json') return NextResponse.json(rows)

  // Exportar a Excel
  const data = rows.map(r => ({
    'Almacén':            r.almacen,
    'Almacén Central':    r.es_central,
    'Insumo':             r.insumo,
    'Código':             r.codigo ?? '',
    'Categoría':          r.categoria ?? '',
    'Unidad':             r.unidad,
    'Existencia Actual':  Number(r.existencia_actual),
    'Stock Mínimo':       Number(r.stock_minimo),
    'Alerta':             r.alerta,
    'Costo Unitario':     Number(r.costo_unitario),
    'Valor Inventario':   Number(r.valor_inventario),
    'Última Act.':        r.ultima_actualizacion
      ? new Date(r.ultima_actualizacion).toLocaleDateString('es-MX') : '',
  }))

  const wb  = XLSX.utils.book_new()
  const ws  = XLSX.utils.json_to_sheet(data)

  // Ancho de columnas
  ws['!cols'] = [
    { wch: 18 }, { wch: 10 }, { wch: 30 }, { wch: 12 }, { wch: 16 },
    { wch: 10 }, { wch: 14 }, { wch: 12 }, { wch: 14 }, { wch: 14 },
    { wch: 16 }, { wch: 14 },
  ]
  XLSX.utils.book_append_sheet(wb, ws, 'Existencias')

  // Hoja resumen por almacén
  const resumen = rows.reduce<Record<string, { almacen: string; items: number; valor: number; bajos: number }>>((acc, r) => {
    if (!acc[r.almacen]) acc[r.almacen] = { almacen: r.almacen, items: 0, valor: 0, bajos: 0 }
    acc[r.almacen].items++
    acc[r.almacen].valor  += Number(r.valor_inventario)
    if (r.alerta === 'BAJO MÍNIMO') acc[r.almacen].bajos++
    return acc
  }, {})

  const wsResumen = XLSX.utils.json_to_sheet(
    Object.values(resumen).map(r => ({
      'Almacén':        r.almacen,
      'Total Insumos':  r.items,
      'Valor Total $':  r.valor,
      'Bajo Mínimo':    r.bajos,
    }))
  )
  wsResumen['!cols'] = [{ wch: 20 }, { wch: 14 }, { wch: 14 }, { wch: 14 }]
  XLSX.utils.book_append_sheet(wb, wsResumen, 'Resumen Almacenes')

  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })
  const fecha = new Date().toISOString().slice(0, 10)

  return new NextResponse(buf, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="existencias-inventario-${fecha}.xlsx"`,
    },
  })
}
