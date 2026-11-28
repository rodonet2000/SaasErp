import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import {
  CalendarPlus, FolderOpen, Activity, Clock,
  CheckCircle2, AlertCircle, ArrowRight
} from 'lucide-react'
import Link from 'next/link'
import { MembershipBadge } from '@/features/portal-doctor/components/membership-badge'
import { TIER_PERMISSIONS, TIER_LABELS } from '@/shared/types/portal.types'
import type { TierMembresia } from '@/shared/types/portal.types'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'

export default async function PortalDashboardPage() {
  const session = await getSession()
  if (!session) redirect('/portal-login')

  const { rows: profileRows } = await pool.query<{ doctor_id: string | null; full_name: string }>(
    'SELECT doctor_id, full_name FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = profileRows[0] ?? null

  if (!profile?.doctor_id) redirect('/portal-login')

  const [membresia, citas, ordenesRecientes, countResult] = await Promise.all([
    pool.query<{ tier: string; status: string; fecha_inicio: string | null; fecha_vence: string | null }>(
      `SELECT tier, status, fecha_inicio, fecha_vence
       FROM doctor_membresias
       WHERE doctor_id = $1`,
      [profile.doctor_id]
    ).then(r => r.rows[0] ?? null),

    pool.query<{
      id: string
      paciente_nombre: string
      tipo_estudio: string
      fecha_hora: string
      status: string
      sucursal_nombre: string | null
    }>(
      `SELECT c.id, c.paciente_nombre, c.tipo_estudio, c.fecha_hora, c.status,
              s.nombre AS sucursal_nombre
       FROM citas c
       LEFT JOIN sucursales s ON s.id = c.sucursal_id
       WHERE c.doctor_id = $1
         AND c.status IN ('agendada', 'confirmada')
         AND c.fecha_hora >= NOW()
       ORDER BY c.fecha_hora ASC
       LIMIT 5`,
      [profile.doctor_id]
    ).then(r => r.rows),

    pool.query<{
      id: string
      fecha: string
      estado: string
      paciente_nombre: string | null
      sucursal_nombre: string | null
    }>(
      `SELECT o.id, o.fecha, o.estado,
              p.nombre AS paciente_nombre,
              s.nombre AS sucursal_nombre
       FROM ordenes o
       LEFT JOIN pacientes p ON p.id = o.paciente_id
       LEFT JOIN sucursales s ON s.id = o.sucursal_id
       WHERE o.doctor_id = $1
       ORDER BY o.created_at DESC
       LIMIT 5`,
      [profile.doctor_id]
    ).then(r => r.rows),

    pool.query<{ total: string; listos: string }>(
      `SELECT
         COUNT(*) AS total,
         COUNT(*) FILTER (WHERE estado = 'entregado') AS listos
       FROM ordenes
       WHERE doctor_id = $1`,
      [profile.doctor_id]
    ).then(r => r.rows[0] ?? { total: '0', listos: '0' }),
  ])

  const tier = ((membresia as { tier: string } | null)?.tier ?? 'esencial') as TierMembresia
  const permissions = TIER_PERMISSIONS[tier]
  const totalEstudios = parseInt((countResult as { total: string }).total) || 0
  const estudiosListos = parseInt((countResult as { listos: string }).listos) || 0

  const hora = Number(
    new Intl.DateTimeFormat('en-US', { hour: 'numeric', hour12: false, timeZone: 'America/Mexico_City' }).format(new Date())
  ) % 24
  const saludo = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches'
  const nombreCorto = profile.full_name.split(' ')[0]

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header bienvenida */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            {saludo}, Dr. {nombreCorto}
          </h1>
          <p className="text-gray-500 text-sm mt-0.5">
            {format(new Date(), "EEEE d 'de' MMMM 'de' yyyy", { locale: es })}
          </p>
        </div>
        {membresia && (
          <div className="flex items-center gap-2">
            <MembershipBadge tier={tier} />
            {(membresia as { fecha_vence: string | null }).fecha_vence && (
              <span className="text-xs text-gray-400">
                Vence: {format(new Date((membresia as { fecha_vence: string }).fecha_vence), 'd MMM yyyy', { locale: es })}
              </span>
            )}
          </div>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-xs text-gray-500 font-medium uppercase tracking-wide">Próximas Citas</p>
          <p className="text-3xl font-bold text-gray-900 mt-1">{(citas as unknown[]).length}</p>
          <p className="text-xs text-gray-400 mt-1">agendadas</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-xs text-gray-500 font-medium uppercase tracking-wide">Total Estudios</p>
          <p className="text-3xl font-bold text-gray-900 mt-1">{totalEstudios}</p>
          <p className="text-xs text-gray-400 mt-1">histórico</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-xs text-gray-500 font-medium uppercase tracking-wide">Listos</p>
          <p className="text-3xl font-bold text-green-600 mt-1">{estudiosListos}</p>
          <p className="text-xs text-gray-400 mt-1">para descarga</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-xs text-gray-500 font-medium uppercase tracking-wide">Membresía</p>
          <p className="text-xl font-bold text-brand-600 mt-1">{TIER_LABELS[tier]}</p>
          <p className="text-xs text-gray-400 mt-1">activa</p>
        </div>
      </div>

      {/* Acciones rápidas */}
      <div className="grid sm:grid-cols-3 gap-4">
        {permissions.agendamiento && (
          <Link href="/portal/agendar" className="group bg-brand-500 hover:bg-brand-600 rounded-xl p-5 text-white transition-colors flex items-center gap-4">
            <div className="w-10 h-10 bg-white/20 rounded-lg flex items-center justify-center shrink-0">
              <CalendarPlus className="w-5 h-5" />
            </div>
            <div>
              <p className="font-semibold">Agendar Paciente</p>
              <p className="text-white/70 text-xs">Reserva una cita ahora</p>
            </div>
            <ArrowRight className="ml-auto w-4 h-4 opacity-70 group-hover:translate-x-1 transition-transform" />
          </Link>
        )}

        {permissions.estudios_recientes && (
          <Link href="/portal/estudios" className="group bg-white hover:bg-gray-50 border border-gray-200 rounded-xl p-5 text-gray-800 transition-colors flex items-center gap-4">
            <div className="w-10 h-10 bg-indigo-50 rounded-lg flex items-center justify-center shrink-0">
              <FolderOpen className="w-5 h-5 text-indigo-500" />
            </div>
            <div>
              <p className="font-semibold">Mis Estudios</p>
              <p className="text-gray-500 text-xs">Ver y descargar</p>
            </div>
            <ArrowRight className="ml-auto w-4 h-4 text-gray-400 group-hover:translate-x-1 transition-transform" />
          </Link>
        )}

        {permissions.tracker && (
          <Link href="/portal/tracker" className="group bg-white hover:bg-gray-50 border border-gray-200 rounded-xl p-5 text-gray-800 transition-colors flex items-center gap-4">
            <div className="w-10 h-10 bg-emerald-50 rounded-lg flex items-center justify-center shrink-0">
              <Activity className="w-5 h-5 text-emerald-500" />
            </div>
            <div>
              <p className="font-semibold">Tracker</p>
              <p className="text-gray-500 text-xs">Estado de estudios</p>
            </div>
            <ArrowRight className="ml-auto w-4 h-4 text-gray-400 group-hover:translate-x-1 transition-transform" />
          </Link>
        )}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Próximas citas */}
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-brand-500" />
              Próximas Citas
            </h2>
            <Link href="/portal/agendar" className="text-xs text-brand-500 hover:underline">
              + Nueva cita
            </Link>
          </div>
          {(citas as unknown[]).length === 0 ? (
            <div className="text-center py-8">
              <CalendarPlus className="w-8 h-8 text-gray-300 mx-auto mb-2" />
              <p className="text-sm text-gray-500">No tienes citas próximas</p>
              <Link href="/portal/agendar" className="text-xs text-brand-500 hover:underline mt-1 inline-block">
                Agendar ahora
              </Link>
            </div>
          ) : (
            <ul className="space-y-3">
              {(citas as Array<{
                id: string
                paciente_nombre: string
                tipo_estudio: string
                fecha_hora: string
                status: string
                sucursal_nombre: string | null
              }>).map((cita) => (
                <li key={cita.id} className="flex items-start gap-3 p-3 rounded-lg bg-gray-50">
                  <div className="w-8 h-8 bg-brand-100 rounded-lg flex items-center justify-center shrink-0 mt-0.5">
                    <CalendarPlus className="w-4 h-4 text-brand-600" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-sm text-gray-900 truncate">{cita.paciente_nombre}</p>
                    <p className="text-xs text-gray-500">{cita.tipo_estudio} · {cita.sucursal_nombre ?? '—'}</p>
                    <p className="text-xs text-brand-600 font-medium mt-0.5">
                      {format(new Date(cita.fecha_hora), "EEE d MMM · HH:mm 'h'", { locale: es })}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs px-2 py-0.5 rounded-full bg-green-100 text-green-700">
                    {cita.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Estudios recientes */}
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-900 flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-indigo-500" />
              Estudios Recientes
            </h2>
            <Link href="/portal/estudios" className="text-xs text-brand-500 hover:underline">
              Ver todos
            </Link>
          </div>
          {(ordenesRecientes as unknown[]).length === 0 ? (
            <div className="text-center py-8">
              <FolderOpen className="w-8 h-8 text-gray-300 mx-auto mb-2" />
              <p className="text-sm text-gray-500">No hay estudios aún</p>
            </div>
          ) : (
            <ul className="space-y-3">
              {(ordenesRecientes as Array<{
                id: string
                fecha: string
                estado: string
                paciente_nombre: string | null
                sucursal_nombre: string | null
              }>).map((orden) => {
                const isListo = orden.estado === 'entregado'
                return (
                  <li key={orden.id} className="flex items-center gap-3 p-3 rounded-lg bg-gray-50">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${isListo ? 'bg-green-100' : 'bg-orange-100'}`}>
                      {isListo
                        ? <CheckCircle2 className="w-4 h-4 text-green-600" />
                        : <AlertCircle className="w-4 h-4 text-orange-500" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-sm text-gray-900 truncate">{orden.paciente_nombre ?? '—'}</p>
                      <p className="text-xs text-gray-500">{orden.sucursal_nombre ?? '—'}</p>
                    </div>
                    <span className={`shrink-0 text-xs px-2 py-0.5 rounded-full ${isListo ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'}`}>
                      {isListo ? 'Listo' : orden.estado}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
