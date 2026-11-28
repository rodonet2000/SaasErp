import { redirect, notFound } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import {
  ArrowLeft, ExternalLink, Activity,
  User, Calendar, Building2, CheckCircle2, Clock, AlertCircle
} from 'lucide-react'
import Link from 'next/link'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { ESTADOS_TRACKER, mapOrdenEstadoToTracker } from '@/shared/types/portal.types'
import { ArchivosViewer } from '@/features/portal-doctor/components/archivos-viewer'

export default async function EstudioDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const session = await getSession()
  if (!session) redirect('/portal-login')

  const { rows: profileRows } = await pool.query<{ doctor_id: string | null }>(
    'SELECT doctor_id FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = profileRows[0] ?? null

  if (!profile?.doctor_id) redirect('/portal-login')

  const { rows: ordenRows } = await pool.query<{
    id: string
    fecha: string
    estado: string
    notas: string | null
    fecha_entrega: string | null
    paciente_nombre: string | null
    paciente_fecha_nacimiento: string | null
    paciente_telefono: string | null
    sucursal_nombre: string | null
    sucursal_direccion: string | null
    sucursal_telefono: string | null
  }>(
    `SELECT
       o.id, o.fecha, o.estado, o.notas, o.fecha_entrega,
       p.nombre AS paciente_nombre,
       p.fecha_nacimiento AS paciente_fecha_nacimiento,
       p.telefono AS paciente_telefono,
       s.nombre AS sucursal_nombre,
       s.direccion AS sucursal_direccion,
       s.telefono AS sucursal_telefono
     FROM ordenes o
     LEFT JOIN pacientes p ON p.id = o.paciente_id
     LEFT JOIN sucursales s ON s.id = o.sucursal_id
     WHERE o.id = $1 AND o.doctor_id = $2`,
    [id, profile.doctor_id]
  )
  const orden = ordenRows[0] ?? null
  if (!orden) notFound()

  const { rows: items } = await pool.query<{
    id: string
    precio: number
    estudio_nombre: string | null
  }>(
    `SELECT oi.id, oi.precio_unitario AS precio, est.nombre AS estudio_nombre
     FROM orden_items oi
     LEFT JOIN estudios est ON est.id = oi.estudio_id
     WHERE oi.orden_id = $1`,
    [id]
  )

  const { rows: archivos } = await pool.query<{
    id: string
    tipo: string
    nombre: string
    url: string
    size_kb: number | null
    mime_type: string | null
    created_at: string
  }>(
    `SELECT id, tipo, nombre, url, size_kb, mime_type, created_at
     FROM estudio_archivos
     WHERE orden_id = $1
     ORDER BY created_at DESC`,
    [id]
  )

  const { rows: citaRows } = await pool.query<{ id: string; fecha_hora: string; status: string }>(
    `SELECT id, fecha_hora, status FROM citas WHERE orden_id = $1 LIMIT 1`,
    [id]
  )
  const cita = citaRows[0] ?? null

  const estadoTracker = mapOrdenEstadoToTracker(orden.estado, !!cita)
  const trackerStep = ESTADOS_TRACKER[estadoTracker].step

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href="/portal/estudios"
          className="p-2 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-700 transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div>
          <h1 className="text-xl font-bold text-gray-900">
            {orden.paciente_nombre ?? 'Estudio'}
          </h1>
          <p className="text-gray-500 text-sm">
            {format(new Date(orden.fecha), "d 'de' MMMM 'de' yyyy", { locale: es })}
          </p>
        </div>
      </div>

      {/* Tracker de estado */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <h2 className="font-semibold text-gray-900 mb-4">Estado del Estudio</h2>
        <div className="flex items-start">
          {Object.entries(ESTADOS_TRACKER).map(([key, val], idx, arr) => {
            const isDone = val.step <= trackerStep
            const isCurrent = val.step === trackerStep
            return (
              <div key={key} className="flex-1 flex flex-col items-center">
                <div className="flex items-center w-full">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 border-2 transition-colors ${
                    isDone
                      ? 'bg-brand-500 border-brand-500'
                      : isCurrent
                        ? 'border-brand-400 bg-brand-50'
                        : 'border-gray-300 bg-white'
                  }`}>
                    {isDone
                      ? <CheckCircle2 className="w-4 h-4 text-white" />
                      : isCurrent
                        ? <Clock className="w-4 h-4 text-brand-500" />
                        : <AlertCircle className="w-4 h-4 text-gray-300" />
                    }
                  </div>
                  {idx < arr.length - 1 && (
                    <div className={`flex-1 h-0.5 ${isDone && val.step < trackerStep ? 'bg-brand-500' : 'bg-gray-200'}`} />
                  )}
                </div>
                <p className={`text-xs mt-2 text-center font-medium hidden sm:block ${isCurrent ? 'text-brand-600' : isDone ? 'text-gray-600' : 'text-gray-400'}`}>
                  {val.label}
                </p>
              </div>
            )
          })}
        </div>
        <p className="text-sm text-gray-600 mt-4 text-center">
          {ESTADOS_TRACKER[estadoTracker].descripcion}
        </p>
      </div>

      {/* Info del paciente y sucursal */}
      <div className="grid sm:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
            <User className="w-4 h-4 text-gray-500" /> Paciente
          </h2>
          <dl className="space-y-2">
            <div>
              <dt className="text-xs text-gray-500">Nombre</dt>
              <dd className="text-sm font-medium text-gray-900">{orden.paciente_nombre ?? '—'}</dd>
            </div>
            {orden.paciente_fecha_nacimiento && (
              <div>
                <dt className="text-xs text-gray-500">F. Nacimiento</dt>
                <dd className="text-sm text-gray-700">
                  {format(new Date(orden.paciente_fecha_nacimiento), "d MMM yyyy", { locale: es })}
                </dd>
              </div>
            )}
            {orden.paciente_telefono && (
              <div>
                <dt className="text-xs text-gray-500">Teléfono</dt>
                <dd className="text-sm text-gray-700">{orden.paciente_telefono}</dd>
              </div>
            )}
          </dl>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-gray-500" /> Sucursal
          </h2>
          <dl className="space-y-2">
            <div>
              <dt className="text-xs text-gray-500">Sucursal</dt>
              <dd className="text-sm font-medium text-gray-900">{orden.sucursal_nombre ?? '—'}</dd>
            </div>
            {orden.sucursal_direccion && (
              <div>
                <dt className="text-xs text-gray-500">Dirección</dt>
                <dd className="text-sm text-gray-700">{orden.sucursal_direccion}</dd>
              </div>
            )}
            {orden.fecha_entrega && (
              <div>
                <dt className="text-xs text-gray-500 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" /> Entregado
                </dt>
                <dd className="text-sm text-gray-700">
                  {format(new Date(orden.fecha_entrega), "d MMM yyyy", { locale: es })}
                </dd>
              </div>
            )}
          </dl>
        </div>
      </div>

      {/* Estudios realizados */}
      {items && items.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="font-semibold text-gray-900 mb-3">Estudios Realizados</h2>
          <ul className="space-y-2">
            {items.map(item => (
              <li key={item.id} className="flex items-center gap-2 text-sm text-gray-700 py-1.5 border-b border-gray-100 last:border-0">
                <Activity className="w-4 h-4 text-brand-400 shrink-0" />
                {item.estudio_nombre ?? 'Estudio'}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Archivos para descarga */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <h2 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
          <ExternalLink className="w-4 h-4 text-gray-500" /> Archivos del estudio
        </h2>
        {!archivos || archivos.length === 0 ? (
          <div className="text-center py-6">
            <Clock className="w-8 h-8 text-gray-300 mx-auto mb-2" />
            <p className="text-sm text-gray-500">
              {orden.estado === 'entregado'
                ? 'Los archivos están siendo preparados por la clínica.'
                : 'Los archivos estarán disponibles cuando el estudio esté listo.'}
            </p>
          </div>
        ) : (
          <ArchivosViewer archivos={archivos} />
        )}
      </div>

      {orden.notas && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
          <p className="text-xs font-semibold text-amber-700 mb-1">Notas del estudio</p>
          <p className="text-sm text-amber-800">{orden.notas}</p>
        </div>
      )}
    </div>
  )
}
