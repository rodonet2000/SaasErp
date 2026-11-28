import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { Clock, Plus, Trash2, CalendarDays } from 'lucide-react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'

async function createHorario(formData: FormData) {
  'use server'
  const session = await getSession()
  if (!session) return

  const { rows } = await pool.query<{ role: string; tenant_id: string }>(
    'SELECT role, tenant_id FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = rows[0] ?? null

  if (!['direccion', 'recepcion'].includes(profile?.role ?? '')) return

  const sucursal_id = formData.get('sucursal_id') as string
  const fecha = formData.get('fecha') as string
  const hora_inicio = formData.get('hora_inicio') as string
  const hora_fin = formData.get('hora_fin') as string
  const capacidad = parseInt(formData.get('capacidad') as string) || 1
  const repetir = formData.get('repetir') as string

  if (!sucursal_id || !fecha || !hora_inicio || !hora_fin) return

  const slots: { tenant_id: string; sucursal_id: string; fecha: string; hora_inicio: string; hora_fin: string; capacidad: number }[] = []
  if (repetir === 'semana') {
    const startDate = new Date(fecha + 'T00:00:00')
    for (let i = 0; i < 7; i++) {
      const d = new Date(startDate)
      d.setDate(d.getDate() + i)
      const dow = d.getDay()
      if (dow === 0 || dow === 6) continue
      slots.push({
        tenant_id: profile?.tenant_id ?? '',
        sucursal_id,
        fecha: d.toISOString().split('T')[0],
        hora_inicio,
        hora_fin,
        capacidad,
      })
    }
  } else {
    slots.push({
      tenant_id: profile?.tenant_id ?? '',
      sucursal_id,
      fecha,
      hora_inicio,
      hora_fin,
      capacidad,
    })
  }

  for (const slot of slots) {
    await pool.query(
      `INSERT INTO horarios_disponibles (tenant_id, sucursal_id, fecha, hora_inicio, hora_fin, capacidad)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [slot.tenant_id, slot.sucursal_id, slot.fecha, slot.hora_inicio, slot.hora_fin, slot.capacidad]
    )
  }

  redirect('/admin/horarios')
}

async function deleteHorario(formData: FormData) {
  'use server'
  const session = await getSession()
  if (!session) return

  const id = formData.get('id') as string
  await pool.query('DELETE FROM horarios_disponibles WHERE id = $1', [id])
  redirect('/admin/horarios')
}

async function bloquearHorario(formData: FormData) {
  'use server'
  const id = formData.get('id') as string
  const blocked = formData.get('blocked') === 'true'
  await pool.query(
    'UPDATE horarios_disponibles SET is_blocked = $1 WHERE id = $2',
    [!blocked, id]
  )
  redirect('/admin/horarios')
}

export default async function HorariosAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ sucursal?: string; fecha?: string }>
}) {
  const params = await searchParams
  const session = await getSession()
  if (!session) redirect('/login')

  const { rows: profileRows } = await pool.query<{ role: string; tenant_id: string }>(
    'SELECT role, tenant_id FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = profileRows[0] ?? null

  if (!['direccion', 'recepcion'].includes(profile?.role ?? '')) redirect('/dashboard')

  const { rows: sucursales } = await pool.query<{ id: string; nombre: string }>(
    `SELECT id, nombre FROM sucursales
     WHERE tenant_id = $1 AND is_active = true
     ORDER BY nombre`,
    [profile?.tenant_id ?? '']
  )

  const today = new Date().toISOString().split('T')[0]
  const selectedSucursal = params.sucursal ?? sucursales?.[0]?.id ?? ''
  const selectedFecha = params.fecha ?? today

  const { rows: horarios } = await pool.query<{
    id: string
    fecha: string
    hora_inicio: string
    hora_fin: string
    capacidad: number
    ocupados: number
    is_blocked: boolean
  }>(
    `SELECT id, fecha, hora_inicio, hora_fin, capacidad, ocupados, is_blocked
     FROM horarios_disponibles
     WHERE sucursal_id = $1 AND fecha >= $2
     ORDER BY fecha, hora_inicio
     LIMIT 50`,
    [selectedSucursal, selectedFecha]
  )

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Horarios Disponibles</h1>
        <p className="text-gray-500 text-sm mt-0.5">Gestiona los slots de citas para el portal de doctores</p>
      </div>

      {/* Formulario agregar horario */}
      <details className="bg-white rounded-xl border border-gray-200">
        <summary className="flex items-center gap-2 px-5 py-4 cursor-pointer font-semibold text-gray-800 hover:bg-gray-50 rounded-xl select-none">
          <Plus className="w-4 h-4 text-brand-500" />
          Agregar horario
        </summary>
        <div className="px-5 pb-5 border-t border-gray-100 pt-4">
          <form action={createHorario} className="grid sm:grid-cols-3 gap-4">
            <div className="sm:col-span-3 sm:flex gap-3">
              <div className="flex-1">
                <label className="block text-sm font-medium text-gray-700 mb-1">Sucursal *</label>
                <select name="sucursal_id" required className="block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm">
                  {sucursales?.map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}
                </select>
              </div>
              <div className="flex-1">
                <label className="block text-sm font-medium text-gray-700 mb-1">Fecha *</label>
                <input type="date" name="fecha" defaultValue={today} min={today} required className="block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm" />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Hora inicio *</label>
              <input type="time" name="hora_inicio" required className="block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Hora fin *</label>
              <input type="time" name="hora_fin" required className="block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Capacidad</label>
              <input type="number" name="capacidad" defaultValue="1" min="1" max="10" className="block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Repetir</label>
              <select name="repetir" className="block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm">
                <option value="no">Solo este día</option>
                <option value="semana">Próximos 7 días hábiles</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <button type="submit" className="px-6 py-2.5 rounded-lg bg-brand-500 text-white text-sm font-semibold hover:bg-brand-600 transition-colors">
                Agregar Horario
              </button>
            </div>
          </form>
        </div>
      </details>

      {/* Filtros */}
      <form method="get" className="flex flex-wrap gap-3 bg-white rounded-xl border border-gray-200 p-4">
        <div className="flex items-center gap-2">
          <label className="text-sm font-medium text-gray-700">Sucursal:</label>
          <select
            name="sucursal"
            defaultValue={selectedSucursal}
            className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
            onChange={(e) => (e.target.form as HTMLFormElement).submit()}
          >
            {sucursales?.map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-sm font-medium text-gray-700">Desde:</label>
          <input
            type="date"
            name="fecha"
            defaultValue={selectedFecha}
            className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
          />
        </div>
        <button type="submit" className="px-4 py-1.5 rounded-lg bg-gray-100 text-gray-700 text-sm font-medium hover:bg-gray-200">
          Ver
        </button>
      </form>

      {/* Lista de horarios */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Fecha</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Horario</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Capacidad</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Estado</th>
              <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {!horarios || horarios.length === 0 ? (
              <tr>
                <td colSpan={5} className="text-center py-10 text-gray-500 text-sm">
                  <CalendarDays className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                  No hay horarios para este período
                </td>
              </tr>
            ) : horarios.map(h => (
              <tr key={h.id} className="hover:bg-gray-50">
                <td className="px-4 py-3">
                  <p className="text-sm font-medium text-gray-900 capitalize">
                    {format(new Date(h.fecha + 'T00:00:00'), "EEE d MMM", { locale: es })}
                  </p>
                </td>
                <td className="px-4 py-3">
                  <p className="text-sm text-gray-700 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-gray-400" />
                    {h.hora_inicio.substring(0, 5)} – {h.hora_fin.substring(0, 5)}
                  </p>
                </td>
                <td className="px-4 py-3">
                  <p className="text-sm text-gray-700">
                    {h.ocupados} / {h.capacidad}
                    {h.ocupados >= h.capacidad && (
                      <span className="ml-2 text-xs text-red-500 font-medium">Lleno</span>
                    )}
                  </p>
                </td>
                <td className="px-4 py-3">
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${h.is_blocked ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
                    {h.is_blocked ? 'Bloqueado' : 'Disponible'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex items-center justify-end gap-2">
                    {h.ocupados === 0 && (
                      <>
                        <form action={bloquearHorario}>
                          <input type="hidden" name="id" value={h.id} />
                          <input type="hidden" name="blocked" value={String(h.is_blocked)} />
                          <button type="submit" className="text-xs text-amber-500 hover:underline">
                            {h.is_blocked ? 'Desbloquear' : 'Bloquear'}
                          </button>
                        </form>
                        <form action={deleteHorario}>
                          <input type="hidden" name="id" value={h.id} />
                          <button type="submit" className="p-1 rounded hover:bg-red-50 text-red-400 hover:text-red-600">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </form>
                      </>
                    )}
                    {h.ocupados > 0 && (
                      <span className="text-xs text-gray-400">Con citas</span>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
