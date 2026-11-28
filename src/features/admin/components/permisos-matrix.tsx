'use client'

import { useState, useTransition } from 'react'
import { ALL_NAV_ITEMS } from '@/shared/lib/nav-catalog'
import { toggleMenuPermiso } from '@/actions/menu-permisos'
import { ROLE_LABELS } from '@/shared/lib/constants'
import { cn } from '@/shared/lib/utils'
import { Loader2, Info } from 'lucide-react'

const ROLES = ['direccion', 'administracion', 'recepcion', 'coordinador', 'asesor'] as const
type Role = typeof ROLES[number]

interface Props {
  initialPermisos: Record<string, Record<string, boolean>>
}

export function PermisosMatrix({ initialPermisos }: Props) {
  const [permisos, setPermisos] = useState(initialPermisos)
  const [, startTransition] = useTransition()
  const [saving, setSaving] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const grupos = [...new Set(ALL_NAV_ITEMS.map(i => i.grupo))]

  function isAvailableForRole(href: string, role: Role) {
    // An item is "available" for a role if it appears in the initial permisos config for that role
    return href in (initialPermisos[role] ?? {})
  }

  function toggle(role: Role, href: string) {
    if (!isAvailableForRole(href, role)) return
    const current = permisos[role]?.[href] ?? false
    const next = !current
    const key = `${role}:${href}`

    setPermisos(prev => ({ ...prev, [role]: { ...prev[role], [href]: next } }))
    setSaving(key)
    setError(null)

    startTransition(async () => {
      try {
        await toggleMenuPermiso(role, href, next)
      } catch (e) {
        setPermisos(prev => ({ ...prev, [role]: { ...prev[role], [href]: current } }))
        setError(e instanceof Error ? e.message : 'Error al guardar')
      } finally {
        setSaving(null)
      }
    })
  }

  const enabledCount = (role: Role) =>
    Object.values(permisos[role] ?? {}).filter(Boolean).length

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex items-center gap-2">
          <Info className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {/* Contadores por rol */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {ROLES.map(role => (
          <div key={role} className="rounded-xl border border-gray-200 bg-white p-3 text-center">
            <p className="text-xs text-gray-500 mb-1 truncate">{ROLE_LABELS[role] ?? role}</p>
            <p className="text-2xl font-bold text-brand-500">{enabledCount(role)}</p>
            <p className="text-xs text-gray-400">ítems activos</p>
          </div>
        ))}
      </div>

      {/* Matriz */}
      <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="px-4 py-3 text-left font-semibold text-gray-700 w-64 sticky left-0 bg-gray-50 z-10">
                  Ítem del Menú
                </th>
                {ROLES.map(role => (
                  <th
                    key={role}
                    className="px-3 py-3 text-center font-semibold text-gray-700 min-w-[120px]"
                  >
                    <span className="block">{ROLE_LABELS[role] ?? role}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {grupos.map(grupo => (
                <>
                  <tr key={`g-${grupo}`}>
                    <td
                      colSpan={ROLES.length + 1}
                      className="px-4 py-2 bg-brand-50 border-y border-brand-100 text-xs font-bold text-brand-700 uppercase tracking-wider"
                    >
                      {grupo}
                    </td>
                  </tr>
                  {ALL_NAV_ITEMS.filter(i => i.grupo === grupo).map(item => (
                    <tr
                      key={item.href}
                      className="border-b border-gray-100 hover:bg-gray-50/50 transition-colors"
                    >
                      <td className="px-4 py-2.5 sticky left-0 bg-white group-hover:bg-gray-50/50">
                        <p className="font-medium text-gray-900 text-sm">{item.label}</p>
                        <p className="text-xs text-gray-400 font-mono">{item.href}</p>
                      </td>
                      {ROLES.map(role => {
                        const available = isAvailableForRole(item.href, role)
                        const enabled   = permisos[role]?.[item.href] ?? false
                        const key       = `${role}:${item.href}`
                        const isSaving  = saving === key

                        if (!available) {
                          return (
                            <td key={role} className="px-3 py-2.5 text-center">
                              <span className="text-gray-200 text-lg select-none">—</span>
                            </td>
                          )
                        }

                        return (
                          <td key={role} className="px-3 py-2.5 text-center">
                            <button
                              type="button"
                              onClick={() => toggle(role, item.href)}
                              disabled={isSaving}
                              aria-label={`${enabled ? 'Desactivar' : 'Activar'} "${item.label}" para ${ROLE_LABELS[role]}`}
                              className={cn(
                                'relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200',
                                'focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-1',
                                enabled ? 'bg-brand-500' : 'bg-gray-200',
                                isSaving && 'opacity-50 cursor-not-allowed'
                              )}
                            >
                              <span
                                className={cn(
                                  'inline-block h-4 w-4 rounded-full bg-white shadow transition-transform duration-200',
                                  enabled ? 'translate-x-6' : 'translate-x-1'
                                )}
                              />
                              {isSaving && (
                                <Loader2 className="absolute inset-0 m-auto w-3 h-3 animate-spin text-white pointer-events-none" />
                              )}
                            </button>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </>
              ))}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 bg-gray-50 border-t border-gray-200 flex items-center gap-2">
          <Info className="w-4 h-4 text-gray-400 shrink-0" />
          <p className="text-xs text-gray-500">
            Los cambios se guardan al instante. El usuario verá el menú actualizado en su próxima navegación.
            <span className="ml-1 text-gray-400">— = no disponible para ese rol.</span>
          </p>
        </div>
      </div>
    </div>
  )
}
