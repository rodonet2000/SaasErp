import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { Award, Lock, CalendarDays, ChevronRight, CheckCircle2 } from 'lucide-react'
import { TIER_PERMISSIONS, TIER_LABELS, TIER_COLORS } from '@/shared/types/portal.types'
import type { TierMembresia } from '@/shared/types/portal.types'
import { format, differenceInDays } from 'date-fns'
import { es } from 'date-fns/locale'
import { MembershipBadge } from '@/features/portal-doctor/components/membership-badge'

const TIER_FEATURES: Record<TierMembresia, string[]> = {
  esencial: [
    'Agendamiento directo desde el consultorio',
    'Disponibilidad en tiempo real por sucursal',
    'Confirmación inmediata (pantalla)',
    'Tracker de estatus del estudio',
    'Nube: acceso a estudios recientes (90 días)',
    'Descarga de estudios en PDF',
  ],
  oro: [
    'Todo lo de Esencial',
    'Historial completo de estudios sin límite de tiempo',
    'Reporte mensual de actividad del consultorio',
    'Comparativo vs mes anterior',
    'Sucursal con mayor frecuencia de tus pacientes',
  ],
  platino: [
    'Todo lo de Oro',
    'Reporte trimestral comparativo',
    'Búsqueda avanzada de estudios (fecha, tipo, sucursal)',
    'Indicador de tier actual y progreso',
    'Acceso a biblioteca de casos clínicos del Dr. Raúl',
  ],
}

export default async function MembresiePage() {
  const session = await getSession()
  if (!session) redirect('/portal-login')

  const { rows: profileRows } = await pool.query<{ doctor_id: string | null; full_name: string | null }>(
    'SELECT doctor_id, full_name FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = profileRows[0] ?? null

  if (!profile?.doctor_id) redirect('/portal-login')

  const { rows: membresiasRows } = await pool.query<{
    tier: string
    status: string
    fecha_inicio: string | null
    fecha_vence: string | null
  }>(
    'SELECT tier, status, fecha_inicio, fecha_vence FROM doctor_membresias WHERE doctor_id = $1',
    [profile.doctor_id]
  )
  const membresia = membresiasRows[0] ?? null

  const tier = (membresia?.tier ?? 'esencial') as TierMembresia
  const permissions = TIER_PERMISSIONS[tier]
  const colors = TIER_COLORS[tier]

  const { rows: countRows } = await pool.query<{ total: string }>(
    'SELECT COUNT(*) AS total FROM ordenes WHERE doctor_id = $1',
    [profile.doctor_id]
  )
  const totalEstudios = Number(countRows[0]?.total ?? 0)

  const diasRestantes = membresia?.fecha_vence
    ? differenceInDays(new Date(membresia.fecha_vence), new Date())
    : null

  const tierOrder: TierMembresia[] = ['esencial', 'oro', 'platino']
  const tierIdx = tierOrder.indexOf(tier)
  const siguienteTier = tierIdx < tierOrder.length - 1 ? tierOrder[tierIdx + 1] : null

  // Indicador de progreso hacia siguiente tier (basado en estudios referidos)
  // Umbrales: Esencial→Oro: 20 estudios, Oro→Platino: 60 estudios
  const UMBRALES: Partial<Record<TierMembresia, number>> = { esencial: 20, oro: 60 }
  const umbral = siguienteTier ? UMBRALES[tier] : undefined
  const progresoPct = umbral ? Math.min(100, Math.round((totalEstudios / umbral) * 100)) : 100

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Mi Membresía</h1>
        <p className="text-gray-500 text-sm mt-0.5">Estado y beneficios de tu acceso al portal</p>
      </div>

      {/* Card membresía actual */}
      <div className={`rounded-xl border-2 p-6 ${colors.border} ${colors.bg}`}>
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Membresía Activa</p>
            <MembershipBadge tier={tier} size="lg" />
            <p className="text-sm text-gray-600 mt-3 font-medium">Dr. {profile.full_name}</p>
          </div>
          <div className={`w-14 h-14 rounded-2xl flex items-center justify-center ${colors.bg} border ${colors.border}`}>
            <Award className={`w-7 h-7 ${colors.text}`} />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
          {membresia?.fecha_inicio && (
            <div>
              <p className="text-xs text-gray-500">Inicio</p>
              <p className="text-sm font-semibold text-gray-800">
                {format(new Date(membresia.fecha_inicio), "d MMM yyyy", { locale: es })}
              </p>
            </div>
          )}
          {membresia?.fecha_vence && (
            <div>
              <p className="text-xs text-gray-500">Vencimiento</p>
              <p className={`text-sm font-semibold ${(diasRestantes ?? 30) <= 14 ? 'text-red-600' : 'text-gray-800'}`}>
                {format(new Date(membresia.fecha_vence), "d MMM yyyy", { locale: es })}
              </p>
            </div>
          )}
          {diasRestantes !== null && (
            <div>
              <p className="text-xs text-gray-500">Días restantes</p>
              <p className={`text-sm font-semibold ${diasRestantes <= 14 ? 'text-red-600' : 'text-gray-800'}`}>
                {diasRestantes > 0 ? `${diasRestantes} días` : 'Vencida'}
              </p>
            </div>
          )}
        </div>

        {diasRestantes !== null && diasRestantes <= 14 && diasRestantes > 0 && (
          <div className="mt-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-red-500 shrink-0" />
            <p className="text-xs text-red-700">
              Tu membresía vence en {diasRestantes} días. Contacta a la clínica para renovarla.
            </p>
          </div>
        )}
      </div>

      {/* Indicador de progreso (Platino) o para subir de tier */}
      {permissions.tier_progress && (
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="font-semibold text-gray-900 mb-1">Actividad de Referencias</h2>
          <p className="text-xs text-gray-500 mb-4">Estudios referidos en total</p>
          <div className="flex items-center gap-3 mb-2">
            <div className="text-3xl font-bold text-brand-600">{totalEstudios}</div>
            <p className="text-sm text-gray-600">estudios referidos</p>
          </div>
          {siguienteTier && umbral && (
            <>
              <p className="text-xs text-gray-500 mb-2">
                Progreso hacia <strong>{TIER_LABELS[siguienteTier]}</strong>: {totalEstudios} / {umbral}
              </p>
              <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${progresoPct}%`,
                    background: tier === 'esencial' ? '#6366f1' : '#d97706',
                  }}
                />
              </div>
              <p className="text-xs text-gray-400 mt-1">{progresoPct}% completado</p>
            </>
          )}
          {!siguienteTier && (
            <p className="text-sm text-purple-600 font-medium mt-2">
              ✨ Estás en el tier más alto — Platino
            </p>
          )}
        </div>
      )}

      {/* Beneficios por tier */}
      <div>
        <h2 className="font-semibold text-gray-900 mb-3">Beneficios de tu Membresía</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {tierOrder.map((t) => {
            const tc = TIER_COLORS[t]
            const isActive = t === tier
            const isLocked = tierOrder.indexOf(t) > tierIdx
            return (
              <div key={t} className={`rounded-xl border-2 p-4 ${isActive ? `${tc.bg} ${tc.border}` : 'border-gray-200 bg-gray-50'}`}>
                <div className="flex items-center justify-between mb-3">
                  <MembershipBadge tier={t} size="sm" showLabel />
                  {isActive && <span className="text-xs bg-white rounded-full px-2 py-0.5 text-gray-700 border font-medium">Tu tier</span>}
                  {isLocked && <Lock className="w-4 h-4 text-gray-300" />}
                </div>
                <ul className="space-y-1.5">
                  {TIER_FEATURES[t].map((feat, i) => (
                    <li key={i} className={`flex items-start gap-1.5 text-xs ${isLocked ? 'text-gray-400' : 'text-gray-700'}`}>
                      <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${isLocked ? 'text-gray-300' : 'text-brand-500'}`} />
                      {feat}
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
      </div>

      {siguienteTier && (
        <div className="bg-gradient-to-r from-brand-50 to-indigo-50 border border-brand-200 rounded-xl p-5 flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold text-gray-800">¿Quieres más beneficios?</p>
            <p className="text-xs text-gray-600 mt-0.5">Contacta a la clínica para mejorar a <strong>{TIER_LABELS[siguienteTier]}</strong></p>
          </div>
          <ChevronRight className="w-5 h-5 text-brand-400 shrink-0" />
        </div>
      )}
    </div>
  )
}
