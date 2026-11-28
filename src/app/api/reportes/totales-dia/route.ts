import { NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'

interface TotalDiaRow {
  dia: string | Date
  total: string
  pacientes: string
}

interface CategoriaDiaRow {
  dia: string | Date
  categoria: 'tomo' | 'escaneo' | 'guia' | 'modelo_3d'
  cantidad: string
}

// node-postgres parsea columnas `date` como objetos Date construidos con
// componentes locales (new Date(year, month, day)); recuperamos 'YYYY-MM-DD'
// leyendo esos mismos componentes locales para evitar desfases de zona horaria.
function toDiaStr(value: string | Date): string {
  if (value instanceof Date) {
    const y = value.getFullYear()
    const m = String(value.getMonth() + 1).padStart(2, '0')
    const d = String(value.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
  return value.slice(0, 10)
}

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json([], { status: 401 })
  if (session.role !== 'direccion') return NextResponse.json([], { status: 403 })

  const p = req.nextUrl.searchParams
  const mes = p.get('mes') ?? new Date().toISOString().slice(0, 7)
  const sucursalId = p.get('sucursal_id') ?? ''

  const inicioMes = `${mes}-01`
  const [y, m] = mes.split('-').map(Number)
  const siguienteMes = new Date(y, m, 1)
  const finMes = siguienteMes.toISOString().slice(0, 10)

  const params: unknown[] = [session.tenantId, inicioMes, finMes]
  let sucursalClause = ''
  if (sucursalId) {
    params.push(sucursalId)
    sucursalClause = `AND o.sucursal_id = $${params.length}`
  }

  const [totalesResult, categoriasResult] = await Promise.all([
    pool.query<TotalDiaRow>(
      `SELECT o.fecha::date AS dia,
              SUM(o.total) AS total,
              COUNT(DISTINCT o.paciente_id) AS pacientes
       FROM ordenes o
       WHERE o.tenant_id = $1 AND o.estado != 'cancelado'
         AND o.fecha >= $2::date AND o.fecha < $3::date
         ${sucursalClause}
       GROUP BY 1 ORDER BY 1`,
      params
    ),
    pool.query<CategoriaDiaRow>(
      `SELECT o.fecha::date AS dia, e.categoria, SUM(oi.cantidad) AS cantidad
       FROM orden_items oi
       JOIN ordenes o ON o.id = oi.orden_id
       JOIN estudios e ON e.id = oi.estudio_id
       WHERE o.tenant_id = $1 AND o.estado != 'cancelado'
         AND e.categoria IS NOT NULL
         AND o.fecha >= $2::date AND o.fecha < $3::date
         ${sucursalClause}
       GROUP BY 1, 2`,
      params
    ),
  ])

  const porDia = new Map<string, {
    dia: string
    total: number
    pacientes: number
    tomo: number
    escaneo: number
    guia: number
    modelo_3d: number
  }>()

  function getRow(dia: string) {
    let row = porDia.get(dia)
    if (!row) {
      row = { dia, total: 0, pacientes: 0, tomo: 0, escaneo: 0, guia: 0, modelo_3d: 0 }
      porDia.set(dia, row)
    }
    return row
  }

  for (const r of totalesResult.rows) {
    const dia = toDiaStr(r.dia)
    const row = getRow(dia)
    row.total = Number(r.total)
    row.pacientes = Number(r.pacientes)
  }

  for (const r of categoriasResult.rows) {
    const dia = toDiaStr(r.dia)
    const row = getRow(dia)
    row[r.categoria] = Number(r.cantidad)
  }

  const rows = [...porDia.values()].sort((a, b) => a.dia.localeCompare(b.dia))

  return NextResponse.json(rows)
}
