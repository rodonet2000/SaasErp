'use client'

import { useActionState } from 'react'
import { KeyRound, CheckCircle2, AlertCircle, Trash2 } from 'lucide-react'
import { guardarCredencialesFinkok, quitarCredencialesFinkok } from '@/actions/emisores'

interface FinkokCredencialesFormProps {
  emisorId: string
  tieneCredencialesPropias: boolean
}

interface FormState { error?: string; success?: boolean }

export function FinkokCredencialesForm({ emisorId, tieneCredencialesPropias }: FinkokCredencialesFormProps) {
  const [state, formAction, isPending] = useActionState<FormState, FormData>(
    async (_prev, formData) => {
      const result = await guardarCredencialesFinkok(emisorId, formData)
      if (result && 'success' in result && result.success) return { success: true }
      return { error: (result && 'error' in result ? result.error : undefined) ?? 'Error desconocido' }
    },
    {}
  )

  async function handleQuitar() {
    await quitarCredencialesFinkok(emisorId)
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-6">
      <div className="mb-2 flex items-center gap-2">
        <KeyRound className="h-5 w-5 text-brand-500" />
        <h2 className="text-lg font-semibold text-gray-900">Cuenta Finkok (opcional)</h2>
      </div>
      <p className="mb-4 text-sm text-gray-500">
        Solo llena esto si este emisor timbra con una cuenta Finkok distinta a la general.
        Si lo dejas vacío, se usan las credenciales globales del sistema.
      </p>

      {tieneCredencialesPropias ? (
        <div className="flex items-center justify-between rounded-lg border border-green-200 bg-green-50 p-3">
          <span className="flex items-center gap-2 text-sm font-medium text-green-700">
            <CheckCircle2 className="h-4 w-4" /> Este emisor usa credenciales Finkok propias
          </span>
          <form action={handleQuitar}>
            <button type="submit"
              className="flex items-center gap-1 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50">
              <Trash2 className="h-3.5 w-3.5" /> Quitar
            </button>
          </form>
        </div>
      ) : (
        <form action={formAction} className="space-y-3">
          {state.error && (
            <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />{state.error}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="finkok_user" className="block text-sm font-medium text-gray-700">Usuario Finkok</label>
              <input id="finkok_user" name="finkok_user" type="text"
                className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20" />
            </div>
            <div>
              <label htmlFor="finkok_password" className="block text-sm font-medium text-gray-700">Contraseña Finkok</label>
              <input id="finkok_password" name="finkok_password" type="password"
                className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20" />
            </div>
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={isPending}
              className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50">
              {isPending ? 'Guardando...' : 'Guardar credenciales'}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
