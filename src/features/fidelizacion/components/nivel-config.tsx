'use client'

import { useState } from 'react'
import { Pencil, Save, X, Settings2 } from 'lucide-react'
import { updateNivelConfig } from '@/actions/reportes-fidelizacion'
import type { NivelConfig } from '@/actions/reportes-fidelizacion'
import { formatCurrency } from '@/shared/lib/utils'

interface NivelConfigTableProps {
  niveles: NivelConfig[]
  userRole: string
}

export function NivelConfigTable({ niveles, userRole }: NivelConfigTableProps) {
  const [editing, setEditing] = useState<string | null>(null)
  const [form, setForm] = useState<Partial<NivelConfig>>({})
  const [saving, setSaving] = useState(false)
  const [localNiveles, setLocalNiveles] = useState(niveles)

  const canEdit = userRole === 'direccion'

  function startEdit(n: NivelConfig) {
    setEditing(n.id)
    setForm({ label: n.label, icono: n.icono, ingreso_minimo: n.ingreso_minimo, ingreso_maximo: n.ingreso_maximo })
  }

  async function handleSave(id: string) {
    setSaving(true)
    try {
      await updateNivelConfig(id, {
        label: form.label ?? '',
        icono: form.icono ?? '',
        ingreso_minimo: Number(form.ingreso_minimo ?? 0),
        ingreso_maximo: form.ingreso_maximo ? Number(form.ingreso_maximo) : null,
      })
      setLocalNiveles(prev => prev.map(n => n.id === id ? { ...n, ...form } as NivelConfig : n))
      setEditing(null)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-white">
      <div className="flex items-center gap-2 border-b border-gray-100 px-4 py-3">
        <Settings2 className="h-4 w-4 text-brand-500" />
        <span className="text-sm font-semibold text-gray-700">Parámetros de Niveles</span>
        {!canEdit && <span className="ml-auto text-xs text-gray-400">Solo lectura</span>}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 bg-gray-50 text-left">
              <th className="px-4 py-2 font-semibold text-gray-600">Nivel</th>
              <th className="px-4 py-2 font-semibold text-gray-600">Icono</th>
              <th className="px-4 py-2 font-semibold text-gray-600">Ingreso Mínimo / mes</th>
              <th className="px-4 py-2 font-semibold text-gray-600">Ingreso Máximo / mes</th>
              {canEdit && <th className="px-4 py-2" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {localNiveles.map(n => (
              <tr key={n.id} className="hover:bg-gray-50/50">
                {editing === n.id ? (
                  <>
                    <td className="px-4 py-2">
                      <input value={form.label ?? ''} onChange={e => setForm(f => ({ ...f, label: e.target.value }))}
                        className="w-28 rounded border border-gray-300 px-2 py-1 text-sm focus:border-brand-500 focus:outline-none" />
                    </td>
                    <td className="px-4 py-2">
                      <input value={form.icono ?? ''} onChange={e => setForm(f => ({ ...f, icono: e.target.value }))}
                        className="w-12 rounded border border-gray-300 px-2 py-1 text-sm focus:border-brand-500 focus:outline-none" />
                    </td>
                    <td className="px-4 py-2">
                      <input type="number" value={form.ingreso_minimo ?? ''} onChange={e => setForm(f => ({ ...f, ingreso_minimo: Number(e.target.value) }))}
                        className="w-32 rounded border border-gray-300 px-2 py-1 text-sm focus:border-brand-500 focus:outline-none" />
                    </td>
                    <td className="px-4 py-2">
                      <input type="number" value={form.ingreso_maximo ?? ''} onChange={e => setForm(f => ({ ...f, ingreso_maximo: e.target.value ? Number(e.target.value) : null }))}
                        placeholder="Sin límite"
                        className="w-32 rounded border border-gray-300 px-2 py-1 text-sm focus:border-brand-500 focus:outline-none" />
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex gap-1">
                        <button onClick={() => handleSave(n.id)} disabled={saving}
                          className="flex items-center gap-1 rounded bg-brand-500 px-2 py-1 text-xs font-medium text-white hover:bg-brand-600 disabled:opacity-50">
                          <Save className="h-3 w-3" />Guardar
                        </button>
                        <button onClick={() => setEditing(null)}
                          className="rounded bg-gray-100 px-2 py-1 text-xs text-gray-600 hover:bg-gray-200">
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    </td>
                  </>
                ) : (
                  <>
                    <td className="px-4 py-2">
                      <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${n.color_badge}`}>
                        {n.icono} {n.label}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-lg">{n.icono}</td>
                    <td className="px-4 py-2 tabular-nums text-green-700 font-medium">{formatCurrency(n.ingreso_minimo)}</td>
                    <td className="px-4 py-2 tabular-nums text-gray-600">
                      {n.ingreso_maximo ? formatCurrency(n.ingreso_maximo) : <span className="text-gray-400">Sin límite</span>}
                    </td>
                    {canEdit && (
                      <td className="px-4 py-2">
                        <button onClick={() => startEdit(n)}
                          className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600">
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    )}
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
