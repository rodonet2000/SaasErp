import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import {
  FolderOpen, Download, Search, Filter, Lock,
  CheckCircle2, Clock, AlertCircle, FileX
} from 'lucide-react'
import Link from 'next/link'
import { TIER_PERMISSIONS } from '@/shared/types/portal.types'
import type { TierMembresia } from '@/shared/types/portal.types'
import { format, subDays } from 'date-fns'
import { es } from 'date-fns/locale'

export default async function EstudiosPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; tipo?: string }>
}) {
  const params = await searchParams
  const session = await getSession()
  if (!session) redirect('/portal-login')

  const { rows: profileRows } = await pool.query<{ doctor_id: string | null }>(
    'SELECT doctor_id FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = profileRows[0] ?? null

  if (!profile?.doctor_id) redirect('/portal-login')

  const { rows: membresiasRows } = await pool.query<{ tier: string }>(
    'SELECT tier FROM doctor_membresias WHERE doctor_id = $1',
    [profile.doctor_id]
  )
  const membresia = membresiasRows[0] ?? null

  const tier = (membresia?.tier ?? 'esencial') as TierMembresia
  const permissions = TIER_PERMISSIONS[tier]

  const conditions: string[] = ['o.doctor_id = $1']
  const queryParams: unknown[] = [profile.doctor_id]
  let paramIdx = 2

  if (!permissions.historial_ilimitado) {
    conditions.push(`o.fecha >= $${paramIdx}`)
    queryParams.push(subDays(new Date(), 90).toISOString())
    paramIdx++
  }

  if (params.q) {
    conditions.push(`p.nombre ILIKE $${paramIdx}`)
    queryParams.push(`%${params.q}%`)
    paramIdx++
  }

  const whereClause = conditions.join(' AND ')

  const { rows: ordenes } = await pool.query<{
    id: string
    fecha: string
    estado: string
    notas: string | null
    paciente_id: string | null
    paciente_nombre: string | null
    sucursal_nombre: string | null
    estudio_nombre: string | null
    archivo_count: number
  }>(
    `SELECT
       o.id, o.fecha, o.estado, o.notas,
       p.id AS paciente_id, p.nombre AS paciente_nombre,
       s.nombre AS sucursal_nombre,
       (
         SELECT est.nombre
         FROM orden_items oi
         JOIN estudios est ON est.id = oi.estudio_id
         WHERE oi.orden_id = o.id
         LIMIT 1
       ) AS estudio_nombre,
       (SELECT COUNT(*) FROM estudio_archivos ea WHERE ea.orden_id = o.id)::int AS archivo_count
     FROM ordenes o
     LEFT JOIN pacientes p ON p.id = o.paciente_id
     LEFT JOIN sucursales s ON s.id = o.sucursal_id
     WHERE ${whereClause}
     ORDER BY o.fecha DESC
     LIMIT 50`,
    queryParams
  )

  const estadoIcon = (estado: string) => {
    if (estado === 'entregado') return <CheckCircle2 className="w-4 h-4 text-green-500" />
    if (estado === 'en_proceso') return <Clock className="w-4 h-4 text-amber-500" />
    return <AlertCircle className="w-4 h-4 text-gray-400" />
  }

  const estadoLabel: Record<string, { label: string; cls: string }> = {
    pendiente:    { label: 'Pendiente',   cls: 'bg-gray-100 text-gray-600' },
    en_proceso:   { label: 'En Proceso',  cls: 'bg-amber-100 text-amber-700' },
    entregado:    { label: 'Listo',       cls: 'bg-green-100 text-green-700' },
    cancelado:    { label: 'Cancelado',   cls: 'bg-red-100 text-red-700' },
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Mis Estudios</h1>
          <p className="text-gray-500 text-sm mt-0.5">
            {permissions.historial_ilimitado
              ? 'Historial completo de estudios'
              : 'Estudios de los últimos 90 días'}
          </p>
        </div>
        {!permissions.historial_ilimitado && (
          <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            <Lock className="w-4 h-4 text-amber-500 shrink-0" />
            <p className="text-xs text-amber-700">
              Historial ilimitado disponible en membresía <strong>Oro o Platino</strong>
            </p>
          </div>
        )}
      </div>

      {/* Búsqueda */}
      <form method="get" className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            name="q"
            defaultValue={params.q}
            placeholder="Buscar por nombre de paciente..."
            className="block w-full pl-10 pr-4 py-2.5 rounded-lg border border-gray-300 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
        </div>
        <button
          type="submit"
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-gray-100 text-gray-700 text-sm font-medium hover:bg-gray-200 transition-colors"
        >
          <Filter className="w-4 h-4" /> Filtrar
        </button>
      </form>

      {/* Lista de estudios */}
      {!ordenes || ordenes.length === 0 ? (
        <div className="text-center py-16">
          <FolderOpen className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500 font-medium">No se encontraron estudios</p>
          <p className="text-gray-400 text-sm mt-1">Los estudios aparecerán aquí una vez que tus pacientes asistan a la clínica</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Paciente</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide hidden sm:table-cell">Estudio</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide hidden md:table-cell">Sucursal</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Fecha</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Estado</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {ordenes.map((orden) => {
                const est = estadoLabel[orden.estado] ?? { label: orden.estado, cls: 'bg-gray-100 text-gray-600' }

                return (
                  <tr key={orden.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3">
                      <p className="text-sm font-medium text-gray-900">{orden.paciente_nombre ?? '—'}</p>
                    </td>
                    <td className="px-4 py-3 hidden sm:table-cell">
                      <p className="text-sm text-gray-600">{orden.estudio_nombre ?? 'N/D'}</p>
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell">
                      <p className="text-sm text-gray-600">{orden.sucursal_nombre ?? '—'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-sm text-gray-600">
                        {format(new Date(orden.fecha), 'd MMM yyyy', { locale: es })}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium ${est.cls}`}>
                        {estadoIcon(orden.estado)}
                        {est.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {orden.archivo_count > 0 ? (
                        <Link
                          href={`/portal/estudios/${orden.id}`}
                          className="inline-flex items-center gap-1 text-xs text-brand-500 hover:text-brand-700 font-medium"
                        >
                          Ver <Download className="w-3.5 h-3.5" />
                        </Link>
                      ) : (
                        <span
                          title="El estudio aún no tiene archivos subidos"
                          className="inline-flex items-center gap-1 text-xs text-gray-400 cursor-default"
                        >
                          <FileX className="w-3.5 h-3.5" /> Sin archivos
                        </span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
