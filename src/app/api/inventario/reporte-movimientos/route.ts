import { NextRequest, NextResponse } from 'next/server'
import * as XLSX from 'xlsx'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  if (!['direccion', 'administracion'].includes(session.role))
    return NextResponse.json({ error: 'Sin permisos' }, { status: 403 })

  const sp          = req.nextUrl.searchParams
  const sucursalId  = sp.get('sucursal_id')
  const insumoId    = sp.get('insumo_id')
  const tipo        = sp.get('tipo')      // 'entrada' | 'salida' | ''
  const concepto    = sp.get('concepto')
  const desde       = sp.get('desde')
  const hasta       = sp.get('hasta')
  const formato     = sp.get('formato') ?? 'json'

  const params: unknown[] = [session.tenantId]
  const conds: string[] = ['im.tenant_id = $1']

  if (sucursalId) { params.push(sucursalId); conds.push(`im.sucursal_id = $${params.length}`) }
  if (insumoId)   { params.push(insumoId);   conds.push(`im.insumo_id = $${params.length}`) }
  if (tipo)       { params.push(tipo);        conds.push(`im.tipo = $${params.length}`) }
  if (concepto)   { params.push(concepto);    conds.push(`im.concepto = $${params.length}`) }
  if (desde)      { params.push(desde);       conds.push(`im.fecha >= $${params.length}`) }
  if (hasta)      { params.push(hasta);       conds.push(`im.fecha <= $${params.length}`) }

  const { rows } = await pool.query(
    `SELECT
       im.fecha,
       s.nombre                               AS almacen,
       i.nombre                               AS insumo,
       i.unidad_medida                        AS unidad,
       i.categoria                            AS categoria,
       im.tipo,
       REPLACE(im.concepto, '_', ' ')         AS concepto,
       im.cantidad,
       im.costo_unitario,
       COALESCE(im.costo_total, im.cantidad * COALESCE(im.costo_unitario, 0)) AS costo_total,
       im.notas,
       p.full_name                            AS registrado_por,
       im.referencia_tipo,
       im.created_at
     FROM inventario_movimientos im
     JOIN insumos    i ON i.id  = im.insumo_id
     JOIN sucursales s ON s.id  = im.sucursal_id
     LEFT JOIN profiles p ON p.id = im.registrado_por
     WHERE ${conds.join(' AND ')}
     ORDER BY im.fecha DESC, im.created_at DESC
     LIMIT 5000`,
    params
  )

  if (formato === 'json') return NextResponse.json(rows)

  // ── Excel ─────────────────────────────────────────────────────────────────
  const data = rows.map(r => ({
    'Fecha':          r.fecha ? new Date(r.fecha).toLocaleDateString('es-MX') : '',
    'Almacén':        r.almacen,
    'Insumo':         r.insumo,
    'Categoría':      r.categoria ?? '',
    'Unidad':         r.unidad,
    'Tipo':           r.tipo === 'entrada' ? 'ENTRADA' : 'SALIDA',
    'Concepto':       r.concepto,
    'Cantidad':       Number(r.cantidad),
    'Costo Unitario': r.costo_unitario != null ? Number(r.costo_unitario) : '',
    'Costo Total':    r.costo_total != null ? Number(r.costo_total) : '',
    'Notas':          r.notas ?? '',
    'Registrado por': r.registrado_por ?? '',
    'Referencia':     r.referencia_tipo ?? '',
  }))

  const wb = XLSX.utils.book_new()
  const ws = XLSX.utils.json_to_sheet(data)
  ws['!cols'] = [
    { wch: 12 }, { wch: 18 }, { wch: 28 }, { wch: 14 }, { wch: 10 },
    { wch: 10 }, { wch: 20 }, { wch: 10 }, { wch: 14 }, { wch: 12 },
    { wch: 20 }, { wch: 18 }, { wch: 12 },
  ]
  XLSX.utils.book_append_sheet(wb, ws, 'Movimientos')

  // Hoja de totales por insumo
  const totales = rows.reduce<Record<string, { insumo: string; unidad: string; entradas: number; salidas: number; neto: number }>>((acc, r) => {
    if (!acc[r.insumo]) acc[r.insumo] = { insumo: r.insumo, unidad: r.unidad, entradas: 0, salidas: 0, neto: 0 }
    if (r.tipo === 'entrada') acc[r.insumo].entradas += Number(r.cantidad)
    else                      acc[r.insumo].salidas  += Number(r.cantidad)
    acc[r.insumo].neto = acc[r.insumo].entradas - acc[r.insumo].salidas
    return acc
  }, {})

  const wsTotales = XLSX.utils.json_to_sheet(
    Object.values(totales).map(t => ({
      'Insumo':    t.insumo,
      'Unidad':    t.unidad,
      'Entradas':  t.entradas,
      'Salidas':   t.salidas,
      'Neto':      t.neto,
    }))
  )
  wsTotales['!cols'] = [{ wch: 28 }, { wch: 10 }, { wch: 12 }, { wch: 12 }, { wch: 12 }]
  XLSX.utils.book_append_sheet(wb, wsTotales, 'Totales por Insumo')

  const buf  = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })
  const d    = desde ?? ''
  const h    = hasta ?? ''
  const fecha = new Date().toISOString().slice(0, 10)

  return new NextResponse(buf, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="movimientos-inventario-${d || fecha}${h ? '_al_' + h : ''}.xlsx"`,
    },
  })
}
