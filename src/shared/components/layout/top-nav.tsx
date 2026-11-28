'use client'

import { Menu, LogOut } from 'lucide-react'
import { APP_NAME, ROLE_LABELS } from '@/shared/lib/constants'
import { signout } from '@/actions/auth'
import { SucursalSwitcher } from './sucursal-switcher'
import type { UserRole } from '@/shared/types/database'
import { cn } from '@/shared/lib/utils'

const ROLE_BADGE_COLORS: Record<UserRole, string> = {
  direccion:    'bg-brand-100  text-brand-700',
  asesor:       'bg-accent-100 text-accent-700',
  coordinador:  'bg-teal-100   text-teal-700',
  recepcion:    'bg-amber-100  text-amber-700',
  administracion: 'bg-purple-100 text-purple-700',
}

interface Sucursal {
  id: string
  nombre: string
}

interface TopNavProps {
  user: {
    full_name: string
    role: UserRole
    sucursal_nombre: string
  }
  sucursales?: Sucursal[]
  activeSucursalId?: string | null
  onMenuToggle?: () => void
}

export function TopNav({ user, sucursales = [], activeSucursalId = null, onMenuToggle }: TopNavProps) {
  return (
    <header className="flex h-16 shrink-0 items-center justify-between border-b border-gray-200 bg-white px-4 lg:px-6">
      {/* Left section */}
      <div className="flex items-center gap-3">
        <button
          onClick={onMenuToggle}
          className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600 lg:hidden"
          aria-label="Abrir menú"
        >
          <Menu className="h-5 w-5" />
        </button>
        <span className="text-lg font-semibold text-gray-900 lg:hidden">{APP_NAME}</span>
      </div>

      {/* Right section */}
      <div className="flex items-center gap-3">
        {/* Switcher para direccion / badge fijo para otros roles */}
        {user.role === 'direccion' && sucursales.length > 0 ? (
          <SucursalSwitcher
            sucursales={sucursales}
            activeSucursalId={activeSucursalId}
            activeSucursalNombre={user.sucursal_nombre}
          />
        ) : (
          <span className="hidden rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600 sm:inline-block">
            {user.sucursal_nombre}
          </span>
        )}

        <span className="text-sm font-medium text-gray-700">
          {user.full_name}
        </span>

        <span
          className={cn(
            'rounded-full px-2.5 py-0.5 text-xs font-medium',
            ROLE_BADGE_COLORS[user.role]
          )}
        >
          {ROLE_LABELS[user.role]}
        </span>

        <form action={signout}>
          <button
            type="submit"
            className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
          >
            <LogOut className="h-5 w-5" />
          </button>
        </form>
      </div>
    </header>
  )
}
