'use client'

import { useActionState, useState } from 'react'
import { X, Save, UserPlus, Pencil, Eye, EyeOff } from 'lucide-react'
import { createUsuario, updateUsuario } from '@/actions/admin'
import { ROLE_LABELS } from '@/shared/lib/constants'
import type { Sucursal } from '@/shared/types/database'

interface UsuarioEditData {
  id: string
  full_name: string
  email: string
  role: string
  sucursal_id: string | null
}

interface UsuarioFormProps {
  sucursales: Sucursal[]
  usuario?: UsuarioEditData   // presente → modo edición
  onClose: () => void
}

interface FormState { error?: string; success?: boolean }

export function UsuarioForm({ sucursales, usuario, onClose }: UsuarioFormProps) {
  const [showPassword, setShowPassword] = useState(false)
  const isEdit = Boolean(usuario)

  const [state, formAction, isPending] = useActionState<FormState, FormData>(
    async (_prev: FormState, formData: FormData) => {
      const result = isEdit && usuario
        ? await updateUsuario(usuario.id, formData)
        : await createUsuario(formData)

      if (result && 'success' in result && result.success) {
        onClose()
        return { success: true }
      }
      return { error: (result && 'error' in result ? result.error : undefined) ?? 'Error desconocido' }
    },
    {}
  )

  const roleOptions = Object.entries(ROLE_LABELS) as Array<[string, string]>

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {isEdit
              ? <Pencil className="h-5 w-5 text-brand-500" />
              : <UserPlus className="h-5 w-5 text-brand-500" />
            }
            <h2 className="text-lg font-semibold text-gray-900">
              {isEdit ? `Editar: ${usuario!.full_name}` : 'Nuevo Usuario'}
            </h2>
          </div>
          <button type="button" onClick={onClose}
            className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        {state.error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {state.error}
          </div>
        )}

        <form action={formAction} className="space-y-4">
          {/* Nombre */}
          <div>
            <label htmlFor="full_name" className="block text-sm font-medium text-gray-700">
              Nombre completo *
            </label>
            <input id="full_name" name="full_name" type="text" required
              defaultValue={usuario?.full_name ?? ''}
              className="mt-1 block w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 placeholder-gray-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              placeholder="Nombre del usuario" />
          </div>

          {/* Email — solo visible en crear */}
          {!isEdit && (
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700">
                Correo electrónico *
              </label>
              <input id="email" name="email" type="email" required
                className="mt-1 block w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 placeholder-gray-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                placeholder="usuario@correo.com" />
            </div>
          )}

          {/* Email en edición — solo lectura como referencia */}
          {isEdit && usuario?.email && (
            <div>
              <label className="block text-sm font-medium text-gray-700">Email</label>
              <p className="mt-1 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-500">
                {usuario.email}
              </p>
            </div>
          )}

          {/* Contraseña */}
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-gray-700">
              {isEdit ? 'Nueva contraseña (dejar vacío para no cambiar)' : 'Contraseña *'}
            </label>
            <div className="relative mt-1">
              <input id="password" name="password"
                type={showPassword ? 'text' : 'password'}
                required={!isEdit}
                minLength={isEdit ? 0 : 6}
                className="block w-full rounded-lg border border-gray-300 px-4 py-3 pr-12 text-gray-900 placeholder-gray-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                placeholder={isEdit ? 'Dejar vacío para mantener la actual' : 'Mínimo 6 caracteres'} />
              <button type="button" onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                aria-label={showPassword ? 'Ocultar' : 'Mostrar'}>
                {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
          </div>

          {/* Rol */}
          <div>
            <label htmlFor="role" className="block text-sm font-medium text-gray-700">Rol *</label>
            <select id="role" name="role" required
              defaultValue={usuario?.role ?? ''}
              className="mt-1 block w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20">
              <option value="">Seleccionar rol</option>
              {roleOptions.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>

          {/* Sucursal */}
          <div>
            <label htmlFor="sucursal_id" className="block text-sm font-medium text-gray-700">Sucursal *</label>
            <select id="sucursal_id" name="sucursal_id" required
              defaultValue={usuario?.sucursal_id ?? ''}
              className="mt-1 block w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20">
              <option value="">Seleccionar sucursal</option>
              {sucursales.filter(s => s.is_active).map(s => (
                <option key={s.id} value={s.id}>{s.nombre}</option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <button type="button" onClick={onClose}
              className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50">
              Cancelar
            </button>
            <button type="submit" disabled={isPending}
              className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50">
              {isPending
                ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />Guardando...</>
                : <><Save className="h-4 w-4" />{isEdit ? 'Guardar cambios' : 'Crear Usuario'}</>
              }
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
