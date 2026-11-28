import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { Users, Plus, CheckCircle2, XCircle, Clock, Award } from 'lucide-react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { PortalAccessForm } from '@/features/admin/components/portal-access-form'
import { DoctorSearch } from '@/features/admin/components/doctor-search'
import { EditMembresiaButton } from '@/features/admin/components/edit-membresia-button'

type StatusMembresia = 'activa' | 'suspendida' | 'cancelada' | 'vencida'
type TierMembresia = 'esencial' | 'oro' | 'platino'

const TIER_COLORS: Record<TierMembresia, string> = {
  esencial: 'bg-slate-100 text-slate-700',
  oro:      'bg-amber-100 text-amber-700',
  platino:  'bg-purple-100 text-purple-700',
}

const STATUS_COLORS: Record<StatusMembresia, string> = {
  activa:     'bg-green-100 text-green-700',
  suspendida: 'bg-yellow-100 text-yellow-700',
  cancelada:  'bg-red-100 text-red-700',
  vencida:    'bg-gray-100 text-gray-600',
}

async function updateMembresia(formData: FormData) {
  'use server'
  const session = await getSession()
  if (!session) return

  const { rows } = await pool.query<{ role: string }>(
    'SELECT role FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = rows[0] ?? null

  if (!['direccion', 'recepcion', 'administracion', 'coordinador'].includes(profile?.role ?? '')) return

  const id = formData.get('id') as string
  const tier = formData.get('tier') as string
  const status = formData.get('status') as string
  const fecha_vence = formData.get('fecha_vence') as string

  await pool.query(
    `UPDATE doctor_membresias
     SET tier = $1, status = $2, fecha_vence = $3, updated_at = NOW()
     WHERE id = $4`,
    [tier, status, fecha_vence || null, id]
  )

  redirect('/admin/membresias')
}

async function createMembresia(formData: FormData) {
  'use server'
  const session = await getSession()
  if (!session) return

  const { rows } = await pool.query<{ role: string; tenant_id: string }>(
    'SELECT role, tenant_id FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = rows[0] ?? null

  if (!['direccion', 'recepcion', 'administracion', 'coordinador'].includes(profile?.role ?? '')) return

  const doctor_id = formData.get('doctor_id') as string
  const tier = formData.get('tier') as string
  const fecha_vence = formData.get('fecha_vence') as string

  await pool.query(
    `INSERT INTO doctor_membresias (tenant_id, doctor_id, tier, status, fecha_inicio, fecha_vence, created_by)
     VALUES ($1, $2, $3, 'activa', CURRENT_DATE, $4, $5)
     ON CONFLICT (doctor_id) DO UPDATE
       SET tier = EXCLUDED.tier,
           status = EXCLUDED.status,
           fecha_inicio = EXCLUDED.fecha_inicio,
           fecha_vence = EXCLUDED.fecha_vence,
           updated_at = NOW()`,
    [profile?.tenant_id, doctor_id, tier, fecha_vence || null, session.userId]
  )

  redirect('/admin/membresias')
}

export default async function MembresiasAdminPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  const { rows: profileRows } = await pool.query<{ role: string; tenant_id: string }>(
    'SELECT role, tenant_id FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = profileRows[0] ?? null

  if (!['direccion', 'recepcion', 'administracion', 'coordinador'].includes(profile?.role ?? '')) {
    redirect('/dashboard')
  }

  const { rows: membresias } = await pool.query(
    `SELECT dm.*,
            d.id AS doctor_id_rel, d.nombre AS doctor_nombre, d.telefono AS doctor_telefono, d.email AS doctor_email,
            pa.id AS portal_account_id, pu.email AS portal_email, pa.is_active AS portal_activo
     FROM doctor_membresias dm
     LEFT JOIN doctores d ON d.id = dm.doctor_id
     LEFT JOIN profiles pa ON pa.doctor_id = dm.doctor_id AND pa.role = 'doctor'
     LEFT JOIN users pu ON pu.id = pa.id
     WHERE dm.tenant_id = $1
     ORDER BY dm.updated_at DESC`,
    [profile?.tenant_id ?? '']
  )

  const doctoresConMembresia = membresias.map((m) => m.doctor_id)
  const placeholders = doctoresConMembresia.length > 0
    ? doctoresConMembresia.map((_: unknown, i: number) => `$${i + 2}`).join(',')
    : null

  const { rows: doctoresSin } = placeholders
    ? await pool.query(
        `SELECT id, nombre, email FROM doctores
         WHERE tenant_id = $1
           AND is_active = true
           AND id NOT IN (${placeholders})
         ORDER BY nombre`,
        [profile?.tenant_id ?? '', ...doctoresConMembresia]
      )
    : await pool.query(
        `SELECT id, nombre, email FROM doctores
         WHERE tenant_id = $1 AND is_active = true
         ORDER BY nombre`,
        [profile?.tenant_id ?? '']
      )

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Membresías Portal Doctor</h1>
          <p className="text-gray-500 text-sm mt-0.5">Gestiona el acceso de doctores al portal</p>
        </div>
        <span className="bg-brand-100 text-brand-700 text-xs font-semibold px-3 py-1 rounded-full">
          {membresias?.length ?? 0} membresías
        </span>
      </div>

      {/* Formulario nueva membresía */}
      <details className="bg-white rounded-xl border border-gray-200">
        <summary className="flex items-center gap-2 px-5 py-4 cursor-pointer font-semibold text-gray-800 hover:bg-gray-50 rounded-xl select-none">
          <Plus className="w-4 h-4 text-brand-500" />
          Crear nueva membresía
        </summary>
        <div className="px-5 pb-5 border-t border-gray-100 pt-4">
          <form action={createMembresia} className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Doctor <span className="text-red-500">*</span></label>
              <DoctorSearch doctors={doctoresSin ?? []} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Tier</label>
              <select name="tier" className="block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none">
                <option value="esencial">Esencial</option>
                <option value="oro">Oro</option>
                <option value="platino">Platino</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Fecha de vencimiento</label>
              <input type="date" name="fecha_vence" className="block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none" />
            </div>
            <div className="sm:col-span-2">
              <button type="submit" className="px-6 py-2.5 rounded-lg bg-brand-500 text-white text-sm font-semibold hover:bg-brand-600 transition-colors">
                Crear Membresía
              </button>
            </div>
          </form>
        </div>
      </details>

      {/* Tabla de membresías */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Doctor</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase hidden sm:table-cell">Tier</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Estado</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase hidden md:table-cell">Vencimiento</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase hidden lg:table-cell">Acceso Portal</th>
              <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase">Editar</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {!membresias || membresias.length === 0 ? (
              <tr>
                <td colSpan={5} className="text-center py-10 text-gray-500 text-sm">
                  No hay membresías registradas
                </td>
              </tr>
            ) : membresias.map((m: {
              id: string
              tier: string
              status: string
              fecha_vence: string | null
              doctor_id_rel: string | null
              doctor_nombre: string | null
              doctor_email: string | null
              portal_account_id: string | null
              portal_email: string | null
              portal_activo: boolean | null
            }) => {
              const tier = m.tier as TierMembresia
              const status = m.status as StatusMembresia
              return (
                <tr key={m.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <p className="font-medium text-sm text-gray-900">{m.doctor_nombre ?? '—'}</p>
                    {m.doctor_email && <p className="text-xs text-gray-500">{m.doctor_email}</p>}
                  </td>
                  <td className="px-4 py-3 hidden sm:table-cell">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-semibold flex items-center gap-1 w-fit ${TIER_COLORS[tier]}`}>
                      <Award className="w-3 h-3" />
                      {tier.charAt(0).toUpperCase() + tier.slice(1)}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium flex items-center gap-1 w-fit ${STATUS_COLORS[status]}`}>
                      {status === 'activa' ? <CheckCircle2 className="w-3 h-3" /> : status === 'vencida' ? <Clock className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                      {status.charAt(0).toUpperCase() + status.slice(1)}
                    </span>
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell">
                    <p className="text-sm text-gray-600">
                      {m.fecha_vence ? format(new Date(m.fecha_vence), 'd MMM yyyy', { locale: es }) : 'Sin vencimiento'}
                    </p>
                  </td>
                  <td className="px-4 py-3 hidden lg:table-cell">
                    {m.portal_account_id ? (
                      <div className="space-y-1">
                        <p className="text-xs text-green-700 font-medium flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Activo
                        </p>
                        <p className="text-xs text-gray-400 truncate max-w-[140px]">{m.portal_email}</p>
                        {m.doctor_id_rel && (
                          <PortalAccessForm
                            doctorId={m.doctor_id_rel}
                            doctorNombre={m.doctor_nombre ?? ''}
                            doctorEmail={m.doctor_email}
                            existingAccount={{ email: m.portal_email ?? '', is_active: m.portal_activo ?? false }}
                          />
                        )}
                      </div>
                    ) : (
                      m.doctor_id_rel ? (
                        <PortalAccessForm
                          doctorId={m.doctor_id_rel}
                          doctorNombre={m.doctor_nombre ?? ''}
                          doctorEmail={m.doctor_email}
                          existingAccount={null}
                        />
                      ) : <span className="text-xs text-gray-400">—</span>
                    )
                  }
                  </td>
                  <td className="px-4 py-3 text-right">
                    <EditMembresiaButton
                      id={m.id}
                      tier={m.tier}
                      status={m.status}
                      fecha_vence={m.fecha_vence}
                      doctorNombre={m.doctor_nombre ?? ''}
                      updateAction={updateMembresia}
                    />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
