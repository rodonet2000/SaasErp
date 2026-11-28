import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { BarChart3, Lock, TrendingUp, TrendingDown, Minus, Users, Activity } from 'lucide-react'
import { TIER_PERMISSIONS, TIER_LABELS } from '@/shared/types/portal.types'
import type { TierMembresia } from '@/shared/types/portal.types'
import { format, startOfMonth, endOfMonth, subMonths, startOfQuarter, endOfQuarter, subQuarters } from 'date-fns'
import { es } from 'date-fns/locale'

interface MesData {
  mes: string
  total: number
  tipos: Record<string, number>
  sucursales: Record<string, number>
}

async function getMensualData(doctorId: string): Promise<MesData[]> {
  const now = new Date()
  const meses: MesData[] = []

  for (let i = 0; i < 3; i++) {
    const fecha = subMonths(now, i)
    const inicio = startOfMonth(fecha).toISOString()
    const fin = endOfMonth(fecha).toISOString()

    const { rows: ordenes } = await pool.query<{
      id: string
      sucursal_nombre: string | null
      estudio_nombre: string | null
    }>(
      `SELECT
         o.id,
         s.nombre AS sucursal_nombre,
         (
           SELECT est.nombre
           FROM orden_items oi
           JOIN estudios est ON est.id = oi.estudio_id
           WHERE oi.orden_id = o.id
           LIMIT 1
         ) AS estudio_nombre
       FROM ordenes o
       LEFT JOIN sucursales s ON s.id = o.sucursal_id
       WHERE o.doctor_id = $1 AND o.fecha >= $2 AND o.fecha <= $3`,
      [doctorId, inicio, fin]
    )

    const tipos: Record<string, number> = {}
    const sucursales: Record<string, number> = {}

    for (const o of ordenes) {
      const suc = o.sucursal_nombre ?? 'N/D'
      sucursales[suc] = (sucursales[suc] ?? 0) + 1
      const tipo = o.estudio_nombre ?? 'Otro'
      tipos[tipo] = (tipos[tipo] ?? 0) + 1
    }

    meses.push({
      mes: format(fecha, 'MMMM yyyy', { locale: es }),
      total: ordenes.length,
      tipos,
      sucursales,
    })
  }

  return meses
}

export default async function ReportesPage() {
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

  if (!permissions.reporte_mensual) {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Reportes</h1>
          <p className="text-gray-500 text-sm mt-0.5">Análisis de tu actividad de referencias</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center">
          <div className="w-14 h-14 bg-amber-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <Lock className="w-7 h-7 text-amber-500" />
          </div>
          <h2 className="text-lg font-bold text-gray-900 mb-2">Disponible en Membresía Oro y Platino</h2>
          <p className="text-gray-500 text-sm max-w-md mx-auto">
            Accede a reportes mensuales de tus referencias, tipos de estudios más solicitados,
            y tendencias de actividad actualizando tu membresía.
          </p>
          <p className="mt-4 text-sm">
            <span className="font-medium text-gray-700">Tu membresía actual:</span>{' '}
            <span className="text-brand-600 font-semibold">{TIER_LABELS[tier]}</span>
          </p>
          <p className="text-xs text-gray-400 mt-1">Contacta a la clínica para mejorar tu membresía</p>
        </div>
      </div>
    )
  }

  const mesData = await getMensualData(profile.doctor_id)
  const mesActual = mesData[0]
  const mesAnterior = mesData[1]
  const diferencia = mesActual.total - (mesAnterior?.total ?? 0)
  const porcentajeCambio = mesAnterior?.total
    ? Math.round((diferencia / mesAnterior.total) * 100)
    : 0

  // Datos trimestrales (solo Platino)
  let trimestralData: { label: string; total: number }[] | null = null
  if (permissions.reporte_trimestral) {
    const now = new Date()
    trimestralData = []
    for (let i = 0; i < 2; i++) {
      const fecha = subQuarters(now, i)
      const inicio = startOfQuarter(fecha).toISOString()
      const fin = endOfQuarter(fecha).toISOString()
      const { rows } = await pool.query<{ count: string }>(
        `SELECT COUNT(*) AS count FROM ordenes
         WHERE doctor_id = $1 AND fecha >= $2 AND fecha <= $3`,
        [profile.doctor_id, inicio, fin]
      )
      trimestralData.push({
        label: `T${Math.ceil((fecha.getMonth() + 1) / 3)} ${fecha.getFullYear()}`,
        total: parseInt(rows[0]?.count ?? '0'),
      })
    }
  }

  const topTipos = Object.entries(mesActual.tipos)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)

  const topSucursales = Object.entries(mesActual.sucursales)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Reportes de Actividad</h1>
        <p className="text-gray-500 text-sm mt-0.5 capitalize">{mesActual.mes}</p>
      </div>

      {/* KPIs del mes */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-xs text-gray-500 uppercase tracking-wide font-medium">Pacientes este mes</p>
          <p className="text-3xl font-bold text-gray-900 mt-1">{mesActual.total}</p>
          <div className="flex items-center gap-1 mt-1">
            {diferencia > 0
              ? <TrendingUp className="w-4 h-4 text-green-500" />
              : diferencia < 0
                ? <TrendingDown className="w-4 h-4 text-red-500" />
                : <Minus className="w-4 h-4 text-gray-400" />}
            <span className={`text-xs font-medium ${diferencia > 0 ? 'text-green-600' : diferencia < 0 ? 'text-red-500' : 'text-gray-500'}`}>
              {diferencia >= 0 ? '+' : ''}{porcentajeCambio}% vs mes anterior
            </span>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-xs text-gray-500 uppercase tracking-wide font-medium">Mes anterior</p>
          <p className="text-3xl font-bold text-gray-500 mt-1">{mesAnterior?.total ?? 0}</p>
          <p className="text-xs text-gray-400 mt-1 capitalize">{mesAnterior?.mes ?? '—'}</p>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-4 col-span-2 sm:col-span-1">
          <p className="text-xs text-gray-500 uppercase tracking-wide font-medium">Sucursal principal</p>
          <p className="text-lg font-bold text-gray-900 mt-1 truncate">
            {topSucursales[0]?.[0] ?? '—'}
          </p>
          {topSucursales[0] && (
            <p className="text-xs text-gray-400 mt-0.5">{topSucursales[0][1]} visitas</p>
          )}
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-6">
        {/* Tipos de estudio */}
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Activity className="w-4 h-4 text-indigo-500" />
            Estudios más solicitados
          </h2>
          {topTipos.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-4">Sin datos este mes</p>
          ) : (
            <ul className="space-y-3">
              {topTipos.map(([tipo, count]) => {
                const max = topTipos[0][1]
                const pct = max > 0 ? Math.round((count / max) * 100) : 0
                return (
                  <li key={tipo}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-gray-700 font-medium">{tipo}</span>
                      <span className="text-gray-500">{count}</span>
                    </div>
                    <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                      <div className="h-full bg-brand-500 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        {/* Sucursales */}
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-500" />
            Distribución por sucursal
          </h2>
          {topSucursales.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-4">Sin datos este mes</p>
          ) : (
            <ul className="space-y-3">
              {topSucursales.map(([suc, count]) => {
                const max = topSucursales[0][1]
                const pct = max > 0 ? Math.round((count / max) * 100) : 0
                return (
                  <li key={suc}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-gray-700 font-medium">{suc}</span>
                      <span className="text-gray-500">{count}</span>
                    </div>
                    <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Histórico de 3 meses */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <h2 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-brand-500" />
          Comparativo últimos 3 meses
        </h2>
        <div className="grid grid-cols-3 gap-4">
          {mesData.map((mes, i) => (
            <div key={i} className={`text-center p-3 rounded-lg ${i === 0 ? 'bg-brand-50 border border-brand-200' : 'bg-gray-50'}`}>
              <p className="text-xs text-gray-500 font-medium capitalize">{mes.mes}</p>
              <p className={`text-2xl font-bold mt-1 ${i === 0 ? 'text-brand-600' : 'text-gray-700'}`}>{mes.total}</p>
              <p className="text-xs text-gray-400">pacientes</p>
            </div>
          ))}
        </div>
      </div>

      {/* Reporte trimestral (solo Platino) */}
      {permissions.reporte_trimestral && trimestralData ? (
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="font-semibold text-gray-900 mb-1 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-purple-500" />
            Reporte Trimestral
          </h2>
          <p className="text-xs text-gray-500 mb-4">Comparativo de los últimos 2 trimestres</p>
          <div className="grid grid-cols-2 gap-4">
            {trimestralData.map((trim, i) => (
              <div key={i} className={`text-center p-4 rounded-lg ${i === 0 ? 'bg-purple-50 border border-purple-200' : 'bg-gray-50'}`}>
                <p className="text-sm font-semibold text-gray-700">{trim.label}</p>
                <p className={`text-3xl font-bold mt-2 ${i === 0 ? 'text-purple-600' : 'text-gray-600'}`}>{trim.total}</p>
                <p className="text-xs text-gray-400">pacientes</p>
              </div>
            ))}
          </div>
          {trimestralData.length === 2 && (
            <p className="text-sm text-center mt-4 text-gray-600">
              {trimestralData[0].total >= trimestralData[1].total ? (
                <span className="text-green-600 font-medium">
                  ↑ +{trimestralData[0].total - trimestralData[1].total} más que el trimestre anterior
                </span>
              ) : (
                <span className="text-red-500 font-medium">
                  ↓ {trimestralData[1].total - trimestralData[0].total} menos que el trimestre anterior
                </span>
              )}
            </p>
          )}
        </div>
      ) : !permissions.reporte_trimestral ? (
        <div className="bg-purple-50 border border-purple-200 rounded-xl p-4 flex items-center gap-3">
          <Lock className="w-5 h-5 text-purple-400 shrink-0" />
          <p className="text-sm text-purple-700">
            Los reportes trimestrales están disponibles en <strong>Membresía Platino</strong>
          </p>
        </div>
      ) : null}
    </div>
  )
}
