import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { Activity, CheckCircle2, Clock, AlertCircle, ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { ESTADOS_TRACKER, mapOrdenEstadoToTracker } from '@/shared/types/portal.types'
import type { EstadoTracker } from '@/shared/types/portal.types'

export default async function TrackerPage() {
  const session = await getSession()
  if (!session) redirect('/portal-login')

  const { rows: profileRows } = await pool.query<{ doctor_id: string | null }>(
    'SELECT doctor_id FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = profileRows[0] ?? null

  if (!profile?.doctor_id) redirect('/portal-login')

  const { rows: ordenes } = await pool.query<{
    id: string
    fecha: string
    estado: string
    paciente_nombre: string | null
    sucursal_nombre: string | null
    estudio_nombre: string | null
  }>(
    `SELECT
       o.id, o.fecha, o.estado,
       p.nombre AS paciente_nombre,
       s.nombre AS sucursal_nombre,
       (
         SELECT est.nombre
         FROM orden_items oi
         JOIN estudios est ON est.id = oi.estudio_id
         WHERE oi.orden_id = o.id
         LIMIT 1
       ) AS estudio_nombre
     FROM ordenes o
     LEFT JOIN pacientes p ON p.id = o.paciente_id
     LEFT JOIN sucursales s ON s.id = o.sucursal_id
     WHERE o.doctor_id = $1
       AND o.estado <> 'cancelado'
     ORDER BY o.fecha DESC
     LIMIT 30`,
    [profile.doctor_id]
  )

  const ordenIds = ordenes.map(o => o.id)
  const citasPorOrden = new Map<string, string>()

  if (ordenIds.length > 0) {
    const placeholders = ordenIds.map((_: unknown, i: number) => `$${i + 1}`).join(',')
    const { rows: citas } = await pool.query<{ orden_id: string; status: string }>(
      `SELECT orden_id, status FROM citas WHERE orden_id IN (${placeholders})`,
      ordenIds
    )
    for (const c of citas) {
      citasPorOrden.set(c.orden_id, c.status)
    }
  }

  const estadoColor: Record<EstadoTracker, string> = {
    cita_agendada:     'bg-blue-100 text-blue-700',
    paciente_atendido: 'bg-amber-100 text-amber-700',
    en_proceso:        'bg-orange-100 text-orange-700',
    listo:             'bg-green-100 text-green-700',
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Tracker de Estudios</h1>
        <p className="text-gray-500 text-sm mt-0.5">
          Seguimiento en tiempo real del estado de cada estudio de tus pacientes
        </p>
      </div>

      {/* Leyenda de estados */}
      <div className="bg-white rounded-xl border border-gray-200 p-4">
        <h2 className="text-sm font-semibold text-gray-700 mb-3">Estados del proceso</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {Object.entries(ESTADOS_TRACKER).map(([key, val]) => (
            <div key={key} className="flex items-start gap-2">
              <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${estadoColor[key as EstadoTracker]}`}>
                <span className="text-xs font-bold">{val.step}</span>
              </div>
              <div>
                <p className="text-xs font-semibold text-gray-800">{val.label}</p>
                <p className="text-xs text-gray-500">{val.descripcion}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Lista de estudios con tracker */}
      {!ordenes || ordenes.length === 0 ? (
        <div className="text-center py-16">
          <Activity className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500 font-medium">No hay estudios activos</p>
          <p className="text-gray-400 text-sm mt-1">Los estudios de tus pacientes aparecerán aquí</p>
          <Link href="/portal/agendar" className="mt-4 inline-flex items-center gap-1 text-sm text-brand-500 hover:underline">
            Agendar ahora <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {ordenes.map((orden) => {
            const tieneCita = citasPorOrden.has(orden.id)
            const estadoTracker = mapOrdenEstadoToTracker(orden.estado, tieneCita)
            const trackerInfo = ESTADOS_TRACKER[estadoTracker]
            const isListo = estadoTracker === 'listo'

            return (
              <div
                key={orden.id}
                className={`bg-white rounded-xl border p-4 ${isListo ? 'border-green-200' : 'border-gray-200'}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <p className="font-semibold text-gray-900 truncate">{orden.paciente_nombre ?? '—'}</p>
                      <span className={`shrink-0 text-xs px-2 py-0.5 rounded-full font-medium ${estadoColor[estadoTracker]}`}>
                        {trackerInfo.label}
                      </span>
                    </div>
                    <p className="text-sm text-gray-500">
                      {orden.estudio_nombre ?? 'Estudio'} · {orden.sucursal_nombre ?? '—'}
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {format(new Date(orden.fecha), "d MMM yyyy", { locale: es })}
                    </p>
                  </div>
                  <Link
                    href={`/portal/estudios/${orden.id}`}
                    className="shrink-0 flex items-center gap-1 text-xs text-brand-500 hover:text-brand-700 font-medium"
                  >
                    Ver <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                {/* Mini tracker visual */}
                <div className="mt-4 flex items-center">
                  {Object.entries(ESTADOS_TRACKER).map(([key, val], idx, arr) => {
                    const isDone = val.step <= trackerInfo.step
                    const isCurrent = key === estadoTracker
                    return (
                      <div key={key} className="flex items-center flex-1 last:flex-none">
                        <div className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 border-2 text-xs ${
                          isDone
                            ? 'bg-brand-500 border-brand-500 text-white'
                            : isCurrent
                              ? 'border-brand-400 text-brand-500 bg-brand-50'
                              : 'border-gray-200 text-gray-300 bg-white'
                        }`}>
                          {isDone
                            ? <CheckCircle2 className="w-3.5 h-3.5" />
                            : isCurrent
                              ? <Clock className="w-3.5 h-3.5" />
                              : <AlertCircle className="w-3.5 h-3.5" />
                          }
                        </div>
                        {idx < arr.length - 1 && (
                          <div className={`flex-1 h-0.5 ${isDone && val.step < trackerInfo.step ? 'bg-brand-500' : 'bg-gray-200'}`} />
                        )}
                      </div>
                    )
                  })}
                </div>
                <p className="text-xs text-gray-500 mt-2">{trackerInfo.descripcion}</p>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
