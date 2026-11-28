'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, ToggleLeft, ToggleRight, Star, Pencil, AlertTriangle, X } from 'lucide-react'
import { toggleSerie, toggleDefault, createSerie, updateSerie } from '@/actions/series-folios'
import type { SerieFolio } from '@/shared/lib/db/series'
import { cn } from '@/shared/lib/utils'

type SerieRow = SerieFolio & { sucursal_nombre: string }

interface SeriesTableProps {
  series: SerieRow[]
  sucursales: { id: string; nombre: string }[]
}

const TIPO_BADGE: Record<string, string> = {
  ticket:  'bg-blue-100 text-blue-700',
  factura: 'bg-purple-100 text-purple-700',
}

export function SeriesTable({ series, sucursales }: SeriesTableProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [showForm, setShowForm]       = useState(false)
  const [editRow, setEditRow]         = useState<SerieRow | null>(null)
  const [error, setError]             = useState<string | null>(null)
  const [editError, setEditError]     = useState<string | null>(null)

  function handleToggleActive(id: string, current: boolean) {
    startTransition(async () => {
      await toggleSerie(id, !current)
      router.refresh()
    })
  }

  function handleToggleDefault(id: string) {
    startTransition(async () => {
      await toggleDefault(id)
      router.refresh()
    })
  }

  function handleCreate(formData: FormData) {
    setError(null)
    startTransition(async () => {
      const result = await createSerie(formData)
      if ('error' in result && result.error) {
        setError(result.error)
      } else {
        setShowForm(false)
        router.refresh()
      }
    })
  }

  function handleEdit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!editRow) return
    setEditError(null)
    const fd = new FormData(e.currentTarget)

    startTransition(async () => {
      const result = await updateSerie({
        id:           editRow.id,
        sucursal_id:  fd.get('sucursal_id') as string,
        serie:        fd.get('serie') as string,
        tipo:         fd.get('tipo') as 'ticket' | 'factura',
        ultimo_folio: Number(fd.get('ultimo_folio') ?? 0),
        is_default:   fd.get('is_default') === 'on',
        is_active:    fd.get('is_active') === 'on',
      })
      if ('error' in result && result.error) {
        setEditError(result.error)
      } else {
        setEditRow(null)
        router.refresh()
      }
    })
  }

  return (
    <div className="space-y-4">
      {/* Actions bar */}
      <div className="flex justify-end">
        <button
          onClick={() => setShowForm(true)}
          className="flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
        >
          <Plus className="h-4 w-4" />
          Nueva serie
        </button>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-gray-200 bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left font-semibold text-gray-600">Sucursal</th>
              <th className="px-4 py-3 text-left font-semibold text-gray-600">Serie</th>
              <th className="px-4 py-3 text-left font-semibold text-gray-600">Tipo</th>
              <th className="px-4 py-3 text-right font-semibold text-gray-600">Último Folio</th>
              <th className="px-4 py-3 text-center font-semibold text-gray-600">Default</th>
              <th className="px-4 py-3 text-center font-semibold text-gray-600">Activa</th>
              <th className="px-4 py-3 text-center font-semibold text-gray-600">Editar</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {series.map((s) => (
              <tr key={s.id} className={cn('hover:bg-gray-50', !s.is_active && 'opacity-50')}>
                <td className="px-4 py-3 font-medium text-gray-900">{s.sucursal_nombre}</td>
                <td className="px-4 py-3">
                  <span className="font-mono font-bold text-gray-900">{s.serie}</span>
                </td>
                <td className="px-4 py-3">
                  <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', TIPO_BADGE[s.tipo])}>
                    {s.tipo}
                  </span>
                </td>
                <td className="px-4 py-3 text-right font-mono text-gray-700">
                  {String(s.ultimo_folio).padStart(5, '0')}
                </td>
                <td className="px-4 py-3 text-center">
                  <button
                    onClick={() => handleToggleDefault(s.id)}
                    disabled={isPending || s.is_default}
                    title={s.is_default ? 'Serie por defecto' : 'Marcar como default'}
                    className="disabled:cursor-default"
                  >
                    <Star className={cn('h-4 w-4 mx-auto', s.is_default ? 'fill-amber-400 text-amber-400' : 'text-gray-300 hover:text-amber-300')} />
                  </button>
                </td>
                <td className="px-4 py-3 text-center">
                  <button
                    onClick={() => handleToggleActive(s.id, s.is_active)}
                    disabled={isPending}
                    title={s.is_active ? 'Desactivar' : 'Activar'}
                  >
                    {s.is_active
                      ? <ToggleRight className="h-5 w-5 mx-auto text-green-500" />
                      : <ToggleLeft className="h-5 w-5 mx-auto text-gray-400" />
                    }
                  </button>
                </td>
                <td className="px-4 py-3 text-center">
                  <button
                    onClick={() => { setEditRow(s); setEditError(null) }}
                    title="Editar serie"
                    className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ── Modal Editar ── */}
      {editRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b px-6 py-4">
              <h2 className="text-base font-bold text-gray-900">
                Editar Serie <span className="font-mono text-brand-600">{editRow.serie}</span>
              </h2>
              <button onClick={() => setEditRow(null)} className="rounded p-1 text-gray-400 hover:bg-gray-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleEdit} className="space-y-4 p-6">
              {editError && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{editError}</p>
              )}

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Sucursal *</label>
                <select
                  name="sucursal_id"
                  defaultValue={editRow.sucursal_id}
                  required
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                >
                  {sucursales.map(s => (
                    <option key={s.id} value={s.id}>{s.nombre}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Serie *</label>
                  <input
                    name="serie"
                    defaultValue={editRow.serie}
                    required
                    maxLength={10}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Tipo *</label>
                  <select
                    name="tipo"
                    defaultValue={editRow.tipo}
                    required
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  >
                    <option value="ticket">Ticket</option>
                    <option value="factura">Factura</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Último folio (consecutivo actual)
                </label>
                <input
                  name="ultimo_folio"
                  type="number"
                  defaultValue={editRow.ultimo_folio}
                  min={0}
                  required
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-mono"
                />
                <div className="mt-1.5 flex items-start gap-1.5 rounded-md bg-amber-50 p-2 text-xs text-amber-700">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    El <strong>siguiente</strong> folio generado será este número + 1.
                    Reducirlo puede generar folios duplicados si ya se usaron.
                  </span>
                </div>
              </div>

              <div className="flex gap-6">
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    name="is_default"
                    defaultChecked={editRow.is_default}
                    className="rounded"
                  />
                  Serie por defecto
                </label>
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    name="is_active"
                    defaultChecked={editRow.is_active}
                    className="rounded"
                  />
                  Activa
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditRow(null)}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                >
                  {isPending ? 'Guardando…' : 'Guardar cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal Nueva serie ── */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b px-6 py-4">
              <h2 className="text-base font-bold text-gray-900">Nueva Serie</h2>
              <button onClick={() => setShowForm(false)} className="rounded p-1 text-gray-400 hover:bg-gray-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form action={handleCreate} className="space-y-4 p-6">
              {error && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
              )}
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Sucursal *</label>
                <select name="sucursal_id" required className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
                  <option value="">Seleccionar...</option>
                  {sucursales.map(s => (
                    <option key={s.id} value={s.id}>{s.nombre}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Serie *</label>
                  <input name="serie" required maxLength={10} placeholder="Ej: A" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-mono uppercase" />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Tipo *</label>
                  <select name="tipo" required className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
                    <option value="ticket">Ticket</option>
                    <option value="factura">Factura</option>
                  </select>
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input type="checkbox" name="is_default" value="true" className="rounded" />
                Serie por defecto para esta sucursal y tipo
              </label>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Cancelar</button>
                <button type="submit" disabled={isPending} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50">Crear</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
