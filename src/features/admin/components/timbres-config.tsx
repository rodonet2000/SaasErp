'use client'

import { useActionState } from 'react'
import { Stamp, AlertTriangle, AlertCircle, CheckCircle2, PackagePlus, SlidersHorizontal } from 'lucide-react'
import { recargarTimbres, ajustarSaldoTimbres, actualizarUmbralAlerta } from '@/actions/timbres'
import type { TimbresStatus } from '@/shared/lib/db/timbres'

interface TimbresConfigProps {
  emisorId: string
  timbres:  TimbresStatus
}

interface FormState { error?: string; success?: boolean }

function fmt(n: number) {
  return n.toLocaleString('es-MX')
}

export function TimbresConfig({ emisorId, timbres }: TimbresConfigProps) {
  const sinTimbres = timbres.disponibles <= 0
  const timbresBajos = !sinTimbres && timbres.disponibles <= timbres.alertaUmbral

  const [recargaState, recargaAction, recargaPending] = useActionState<FormState, FormData>(
    async (_prev, formData) => {
      const result = await recargarTimbres(formData)
      if (result && 'success' in result && result.success) return { success: true }
      return { error: (result && 'error' in result ? result.error : undefined) ?? 'Error desconocido' }
    },
    {}
  )

  const [ajusteState, ajusteAction, ajustePending] = useActionState<FormState, FormData>(
    async (_prev, formData) => {
      const result = await ajustarSaldoTimbres(formData)
      if (result && 'success' in result && result.success) return { success: true }
      return { error: (result && 'error' in result ? result.error : undefined) ?? 'Error desconocido' }
    },
    {}
  )

  const [umbralState, umbralAction, umbralPending] = useActionState<FormState, FormData>(
    async (_prev, formData) => {
      const result = await actualizarUmbralAlerta(formData)
      if (result && 'success' in result && result.success) return { success: true }
      return { error: (result && 'error' in result ? result.error : undefined) ?? 'Error desconocido' }
    },
    {}
  )

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-6">
      <div className="mb-5 flex items-center gap-2">
        <Stamp className="h-5 w-5 text-brand-500" />
        <h2 className="text-lg font-semibold text-gray-900">Timbres CFDI</h2>
      </div>

      {/* Alerta de estado */}
      {sinTimbres && (
        <div className="mb-5 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          <div>
            <p className="text-sm font-semibold text-red-800">Sin timbres disponibles</p>
            <p className="mt-1 text-sm text-red-700">
              No se pueden timbrar facturas en ninguna serie hasta recargar el paquete de timbres.
            </p>
          </div>
        </div>
      )}
      {timbresBajos && (
        <div className="mb-5 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="text-sm font-semibold text-amber-800">Timbres bajos</p>
            <p className="mt-1 text-sm text-amber-700">
              Quedan {fmt(timbres.disponibles)} timbres (umbral de alerta: {fmt(timbres.alertaUmbral)}). Considera recargar el paquete.
            </p>
          </div>
        </div>
      )}

      {/* Indicadores */}
      <div className="mb-6 grid grid-cols-3 gap-3">
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-center">
          <p className="text-xs uppercase tracking-wide text-gray-500">Asignados</p>
          <p className="mt-1 text-xl font-bold text-gray-900">{fmt(timbres.asignados)}</p>
        </div>
        <div className={`rounded-lg border p-3 text-center ${
          sinTimbres ? 'border-red-200 bg-red-50' : timbresBajos ? 'border-amber-200 bg-amber-50' : 'border-green-200 bg-green-50'
        }`}>
          <p className={`text-xs uppercase tracking-wide ${sinTimbres ? 'text-red-600' : timbresBajos ? 'text-amber-600' : 'text-green-600'}`}>
            Disponibles
          </p>
          <p className={`mt-1 text-xl font-bold ${sinTimbres ? 'text-red-800' : timbresBajos ? 'text-amber-800' : 'text-green-800'}`}>
            {fmt(timbres.disponibles)}
          </p>
        </div>
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-center">
          <p className="text-xs uppercase tracking-wide text-gray-500">Umbral alerta</p>
          <p className="mt-1 text-xl font-bold text-gray-900">{fmt(timbres.alertaUmbral)}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        {/* Recargar paquete */}
        <form action={recargaAction} className="space-y-2">
          <input type="hidden" name="emisorId" value={emisorId} />
          <label htmlFor="cantidad" className="flex items-center gap-1.5 text-sm font-medium text-gray-700">
            <PackagePlus className="h-4 w-4 text-gray-400" />
            Cargar nuevo paquete
          </label>
          <div className="flex gap-2">
            <input id="cantidad" name="cantidad" type="number" min={1} required
              className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              placeholder="Ej. 500" />
            <button type="submit" disabled={recargaPending}
              className="shrink-0 rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-50">
              {recargaPending ? '...' : 'Cargar'}
            </button>
          </div>
          <p className="text-xs text-gray-500">Se suma al saldo disponible y al histórico asignado.</p>
          {recargaState.error && <p className="text-xs text-red-600">{recargaState.error}</p>}
          {recargaState.success && (
            <p className="flex items-center gap-1 text-xs text-green-600">
              <CheckCircle2 className="h-3.5 w-3.5" /> Paquete cargado correctamente
            </p>
          )}
        </form>

        {/* Corrección manual de saldo */}
        <form action={ajusteAction} className="space-y-2">
          <input type="hidden" name="emisorId" value={emisorId} />
          <label htmlFor="disponibles" className="flex items-center gap-1.5 text-sm font-medium text-gray-700">
            <SlidersHorizontal className="h-4 w-4 text-gray-400" />
            Corregir saldo disponible
          </label>
          <div className="flex gap-2">
            <input id="disponibles" name="disponibles" type="number" min={0} required
              defaultValue={timbres.disponibles}
              className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20" />
            <button type="submit" disabled={ajustePending}
              className="shrink-0 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50">
              {ajustePending ? '...' : 'Corregir'}
            </button>
          </div>
          <p className="text-xs text-gray-500">Úsalo solo para reconciliar contra el saldo real del portal del PAC.</p>
          {ajusteState.error && <p className="text-xs text-red-600">{ajusteState.error}</p>}
          {ajusteState.success && (
            <p className="flex items-center gap-1 text-xs text-green-600">
              <CheckCircle2 className="h-3.5 w-3.5" /> Saldo corregido
            </p>
          )}
        </form>
      </div>

      {/* Umbral de alerta */}
      <form action={umbralAction} className="mt-6 flex items-end gap-2 border-t border-gray-100 pt-5">
        <input type="hidden" name="emisorId" value={emisorId} />
        <div className="flex-1">
          <label htmlFor="umbral" className="block text-sm font-medium text-gray-700">
            Umbral de alerta de timbres bajos
          </label>
          <input id="umbral" name="umbral" type="number" min={1} required
            defaultValue={timbres.alertaUmbral}
            className="mt-1 block w-32 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20" />
        </div>
        <button type="submit" disabled={umbralPending}
          className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50">
          {umbralPending ? '...' : 'Guardar umbral'}
        </button>
      </form>
      {umbralState.error && <p className="mt-2 text-xs text-red-600">{umbralState.error}</p>}
      {umbralState.success && (
        <p className="mt-2 flex items-center gap-1 text-xs text-green-600">
          <CheckCircle2 className="h-3.5 w-3.5" /> Umbral actualizado
        </p>
      )}
    </div>
  )
}
