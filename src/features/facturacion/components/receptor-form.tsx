'use client'

import { useState, useEffect } from 'react'
import { Search, Save, Loader2, UserCheck, Plus, ChevronDown } from 'lucide-react'
import { receptorFiscalSchema } from '@/shared/lib/validations'
import { cn } from '@/shared/lib/utils'
import type { ReceptorFiscal } from '@/shared/types/database'

const REGIMENES_FISCALES = [
  { value: '601', label: '601 - General de Ley Personas Morales' },
  { value: '603', label: '603 - Personas Morales con Fines no Lucrativos' },
  { value: '605', label: '605 - Sueldos y Salarios' },
  { value: '606', label: '606 - Arrendamiento' },
  { value: '607', label: '607 - Regimen de Enajenacion o Adquisicion de Bienes' },
  { value: '608', label: '608 - Demas ingresos' },
  { value: '610', label: '610 - Residentes en el Extranjero' },
  { value: '611', label: '611 - Ingresos por Dividendos' },
  { value: '612', label: '612 - Personas Fisicas con Actividades Empresariales' },
  { value: '614', label: '614 - Ingresos por intereses' },
  { value: '616', label: '616 - Sin obligaciones fiscales' },
  { value: '620', label: '620 - Sociedades Cooperativas de Produccion' },
  { value: '621', label: '621 - Incorporacion Fiscal' },
  { value: '622', label: '622 - Actividades Agricolas, Ganaderas, Silvicolas' },
  { value: '623', label: '623 - Opcional para Grupos de Sociedades' },
  { value: '624', label: '624 - Coordinados' },
  { value: '625', label: '625 - Actividades Empresariales con Ingresos a través de Plataformas Tecnológicas' },
  { value: '626', label: '626 - Regimen Simplificado de Confianza' },
]

const USOS_CFDI = [
  { value: 'G01', label: 'G01 - Adquisicion de mercancias' },
  { value: 'G02', label: 'G02 - Devoluciones, descuentos o bonificaciones' },
  { value: 'G03', label: 'G03 - Gastos en general' },
  { value: 'I01', label: 'I01 - Construcciones' },
  { value: 'I02', label: 'I02 - Mobiliario y equipo de oficina' },
  { value: 'I04', label: 'I04 - Equipo de computo' },
  { value: 'I08', label: 'I08 - Otra maquinaria y equipo' },
  { value: 'D01', label: 'D01 - Honorarios medicos, dentales' },
  { value: 'D02', label: 'D02 - Gastos medicos por incapacidad' },
  { value: 'D03', label: 'D03 - Gastos funerales' },
  { value: 'D04', label: 'D04 - Donativos' },
  { value: 'D10', label: 'D10 - Pagos por servicios educativos' },
  { value: 'P01', label: 'P01 - Por definir' },
  { value: 'S01', label: 'S01 - Sin efectos fiscales' },
  { value: 'CP01', label: 'CP01 - Pagos' },
]

interface ReceptorFormProps {
  onSelect: (receptor: ReceptorFiscal) => void
  initialData?: Partial<ReceptorFiscal>
}

type Modo = 'lista' | 'nuevo'

export function ReceptorForm({ onSelect, initialData }: ReceptorFormProps) {
  const [modo, setModo] = useState<Modo>('lista')
  const [receptores, setReceptores] = useState<ReceptorFiscal[]>([])
  const [loadingLista, setLoadingLista] = useState(true)
  const [filtro, setFiltro] = useState('')

  // Formulario nuevo receptor
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [form, setForm] = useState({
    rfc:            initialData?.rfc ?? '',
    razon_social:   initialData?.razon_social ?? '',
    regimen_fiscal: initialData?.regimen_fiscal ?? '601',
    codigo_postal:  initialData?.codigo_postal ?? '',
    uso_cfdi:       initialData?.uso_cfdi ?? 'G03',
    email:          initialData?.email ?? '',
  })

  // Cargar receptores al montar
  useEffect(() => {
    fetch('/api/receptores')
      .then(r => r.ok ? r.json() : [])
      .then((data: ReceptorFiscal[]) => { setReceptores(data); setLoadingLista(false) })
      .catch(() => setLoadingLista(false))
  }, [])

  const receptoresFiltrados = receptores.filter(r =>
    r.razon_social.toLowerCase().includes(filtro.toLowerCase()) ||
    r.rfc.toLowerCase().includes(filtro.toLowerCase())
  )

  const handleSave = async () => {
    setErrors({})
    const result = receptorFiscalSchema.safeParse(form)
    if (!result.success) {
      const fieldErrors: Record<string, string> = {}
      for (const issue of result.error.issues) {
        fieldErrors[issue.path[0] as string] = issue.message
      }
      setErrors(fieldErrors)
      return
    }

    setSaving(true)
    const res = await fetch('/api/receptores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    if (!res.ok) {
      setErrors({ rfc: 'Error al guardar el receptor' })
      setSaving(false)
      return
    }
    const saved = await res.json() as ReceptorFiscal
    onSelect(saved)
    setSaving(false)
  }

  return (
    <div className="space-y-4 rounded-lg border border-gray-200 bg-white p-6">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-gray-900">Receptor Fiscal</h3>
        <div className="flex rounded-lg border border-gray-200 bg-gray-100 p-0.5">
          <button
            onClick={() => setModo('lista')}
            className={cn('flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-all',
              modo === 'lista' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            )}
          >
            <UserCheck className="h-4 w-4" /> Receptores guardados
          </button>
          <button
            onClick={() => setModo('nuevo')}
            className={cn('flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-all',
              modo === 'nuevo' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            )}
          >
            <Plus className="h-4 w-4" /> Nuevo receptor
          </button>
        </div>
      </div>

      {/* ── MODO LISTA ── */}
      {modo === 'lista' && (
        <div className="space-y-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              autoFocus
              type="text"
              placeholder="Buscar por nombre o RFC..."
              value={filtro}
              onChange={e => setFiltro(e.target.value)}
              className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-4 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          {loadingLista ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
            </div>
          ) : receptores.length === 0 ? (
            <div className="py-8 text-center">
              <UserCheck className="mx-auto mb-2 h-10 w-10 text-gray-300" />
              <p className="text-sm text-gray-500">No hay receptores guardados.</p>
              <button
                onClick={() => setModo('nuevo')}
                className="mt-3 text-sm font-medium text-blue-600 hover:text-blue-700"
              >
                Registrar el primer receptor →
              </button>
            </div>
          ) : receptoresFiltrados.length === 0 ? (
            <p className="py-4 text-center text-sm text-gray-400">Sin resultados para "{filtro}"</p>
          ) : (
            <div className="max-h-64 overflow-y-auto rounded-lg border border-gray-200 divide-y divide-gray-100">
              {receptoresFiltrados.map(r => (
                <button
                  key={r.id}
                  onClick={() => onSelect(r)}
                  className="flex w-full items-start justify-between px-4 py-3 text-left hover:bg-blue-50 transition-colors"
                >
                  <div>
                    <p className="text-sm font-semibold text-gray-900">{r.razon_social}</p>
                    <p className="mt-0.5 font-mono text-xs text-gray-500">
                      {r.rfc} · CP {r.codigo_postal} · {r.uso_cfdi}
                    </p>
                  </div>
                  <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 -rotate-90 text-gray-400" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── MODO NUEVO ── */}
      {modo === 'nuevo' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-gray-700">RFC *</label>
              <input type="text" value={form.rfc}
                onChange={e => setForm({ ...form, rfc: e.target.value.toUpperCase() })}
                className={cn('mt-1 w-full rounded-md border px-3 py-2 text-sm font-mono uppercase focus:outline-none focus:ring-1',
                  errors.rfc ? 'border-red-300 focus:border-red-500 focus:ring-red-500' : 'border-gray-300 focus:border-blue-500 focus:ring-blue-500'
                )}
                maxLength={13} placeholder="XAXX010101000" />
              {errors.rfc && <p className="mt-1 text-xs text-red-600">{errors.rfc}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">Código Postal *</label>
              <input type="text" value={form.codigo_postal}
                onChange={e => setForm({ ...form, codigo_postal: e.target.value.replace(/\D/g, '').slice(0, 5) })}
                className={cn('mt-1 w-full rounded-md border px-3 py-2 text-sm focus:outline-none focus:ring-1',
                  errors.codigo_postal ? 'border-red-300 focus:border-red-500 focus:ring-red-500' : 'border-gray-300 focus:border-blue-500 focus:ring-blue-500'
                )}
                maxLength={5} placeholder="44100" />
              {errors.codigo_postal && <p className="mt-1 text-xs text-red-600">{errors.codigo_postal}</p>}
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-gray-700">Razón Social *</label>
              <input type="text" value={form.razon_social}
                onChange={e => setForm({ ...form, razon_social: e.target.value.toUpperCase() })}
                className={cn('mt-1 w-full rounded-md border px-3 py-2 text-sm uppercase focus:outline-none focus:ring-1',
                  errors.razon_social ? 'border-red-300 focus:border-red-500 focus:ring-red-500' : 'border-gray-300 focus:border-blue-500 focus:ring-blue-500'
                )}
                placeholder="NOMBRE O RAZÓN SOCIAL" />
              {errors.razon_social && <p className="mt-1 text-xs text-red-600">{errors.razon_social}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">Régimen Fiscal *</label>
              <select value={form.regimen_fiscal}
                onChange={e => setForm({ ...form, regimen_fiscal: e.target.value })}
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500">
                {REGIMENES_FISCALES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">Uso CFDI</label>
              <select value={form.uso_cfdi}
                onChange={e => setForm({ ...form, uso_cfdi: e.target.value })}
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500">
                {USOS_CFDI.map(u => <option key={u.value} value={u.value}>{u.label}</option>)}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-gray-700">Email</label>
              <input type="email" value={form.email}
                onChange={e => setForm({ ...form, email: e.target.value })}
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                placeholder="correo@ejemplo.com" />
              {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email}</p>}
            </div>
          </div>

          <div className="flex justify-end">
            <button onClick={handleSave} disabled={saving}
              className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Guardar y usar receptor
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
