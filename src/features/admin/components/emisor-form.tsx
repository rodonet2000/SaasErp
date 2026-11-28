'use client'

import { useActionState } from 'react'
import { useRouter } from 'next/navigation'
import { Save, Building, AlertCircle, CheckCircle2 } from 'lucide-react'
import { createEmisor, updateEmisor } from '@/actions/emisores'

interface EmisorData {
  id?:            string
  rfc:            string
  razon_social:   string
  regimen_fiscal: string
  codigo_postal:  string
}

interface EmisorFormProps {
  emisor?: EmisorData
}

interface FormState { error?: string; success?: boolean }

// Catálogo de regímenes fiscales SAT más comunes
const REGIMENES = [
  { value: '601', label: '601 — General de Ley Personas Morales' },
  { value: '603', label: '603 — Personas Morales con Fines no Lucrativos' },
  { value: '605', label: '605 — Sueldos y Salarios e Ingresos Asimilados a Salarios' },
  { value: '606', label: '606 — Arrendamiento' },
  { value: '608', label: '608 — Demás Ingresos' },
  { value: '609', label: '609 — Consolidación' },
  { value: '611', label: '611 — Ingresos por Dividendos' },
  { value: '612', label: '612 — Personas Físicas con Actividades Empresariales y Profesionales' },
  { value: '614', label: '614 — Ingresos por Intereses' },
  { value: '616', label: '616 — Sin Obligaciones Fiscales' },
  { value: '620', label: '620 — Sociedades Cooperativas de Producción' },
  { value: '621', label: '621 — Incorporación Fiscal' },
  { value: '622', label: '622 — Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras' },
  { value: '623', label: '623 — Opcional para Grupos de Sociedades' },
  { value: '624', label: '624 — Coordinados' },
  { value: '625', label: '625 — Régimen de las Actividades Empresariales con Ingresos a través de Plataformas Tecnológicas' },
  { value: '626', label: '626 — Régimen Simplificado de Confianza' },
]

export function EmisorForm({ emisor }: EmisorFormProps) {
  const isEdit = Boolean(emisor?.id)
  const router = useRouter()

  const [state, formAction, isPending] = useActionState<FormState, FormData>(
    async (_prev, formData) => {
      const result = isEdit && emisor?.id
        ? await updateEmisor(emisor.id, formData)
        : await createEmisor(formData)

      if (result && 'success' in result && result.success) {
        if (!isEdit && 'id' in result && result.id) router.push(`/admin/emisores/${result.id}`)
        return { success: true }
      }
      return { error: (result && 'error' in result ? result.error : undefined) ?? 'Error desconocido' }
    },
    {}
  )

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-6">
      <div className="mb-5 flex items-center gap-2">
        <Building className="h-5 w-5 text-brand-500" />
        <h2 className="text-lg font-semibold text-gray-900">Datos Fiscales del Emisor</h2>
      </div>

      {state.error && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {state.error}
        </div>
      )}

      {state.success && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          Datos guardados correctamente.
        </div>
      )}

      <form action={formAction} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="rfc" className="block text-sm font-medium text-gray-700">RFC *</label>
            <input id="rfc" name="rfc" type="text" required
              defaultValue={emisor?.rfc ?? ''}
              maxLength={13}
              className="mt-1 block w-full rounded-lg border border-gray-300 px-4 py-2.5 font-mono uppercase text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              placeholder="XAXX010101000" />
          </div>

          <div>
            <label htmlFor="codigo_postal" className="block text-sm font-medium text-gray-700">Código Postal *</label>
            <input id="codigo_postal" name="codigo_postal" type="text" required
              defaultValue={emisor?.codigo_postal ?? ''}
              maxLength={5}
              pattern="[0-9]{5}"
              className="mt-1 block w-full rounded-lg border border-gray-300 px-4 py-2.5 font-mono text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              placeholder="44100" />
          </div>
        </div>

        <div>
          <label htmlFor="razon_social" className="block text-sm font-medium text-gray-700">Razón Social *</label>
          <input id="razon_social" name="razon_social" type="text" required
            defaultValue={emisor?.razon_social ?? ''}
            className="mt-1 block w-full rounded-lg border border-gray-300 px-4 py-2.5 uppercase text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            placeholder="RAZON SOCIAL SA DE CV" />
          <p className="mt-1 text-xs text-gray-500">Tal como aparece en la constancia fiscal del SAT</p>
        </div>

        <div>
          <label htmlFor="regimen_fiscal" className="block text-sm font-medium text-gray-700">Régimen Fiscal *</label>
          <select id="regimen_fiscal" name="regimen_fiscal" required
            defaultValue={emisor?.regimen_fiscal ?? ''}
            className="mt-1 block w-full rounded-lg border border-gray-300 px-4 py-2.5 text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20">
            <option value="">Seleccionar régimen...</option>
            {REGIMENES.map(r => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
        </div>

        <div className="flex justify-end pt-2">
          <button type="submit" disabled={isPending}
            className="flex items-center gap-2 rounded-lg bg-brand-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-50">
            {isPending
              ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />Guardando...</>
              : <><Save className="h-4 w-4" />{isEdit ? 'Actualizar datos fiscales' : 'Crear emisor'}</>
            }
          </button>
        </div>
      </form>
    </div>
  )
}
