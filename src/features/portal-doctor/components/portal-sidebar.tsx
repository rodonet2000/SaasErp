'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  LayoutDashboard,
  CalendarPlus,
  FolderOpen,
  Activity,
  BarChart3,
  BookOpen,
  Award,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Stethoscope,
  X,
  Lock,
} from 'lucide-react'
import { cn } from '@/shared/lib/utils'
import type { TierMembresia } from '@/shared/types/portal.types'
import { TIER_PERMISSIONS, TIER_LABELS, TIER_COLORS } from '@/shared/types/portal.types'
import { portalSignOut } from '@/actions/portal-auth'
import type { LucideIcon } from 'lucide-react'

interface NavItem {
  href: string
  label: string
  icon: LucideIcon
  requiredPermission?: keyof typeof TIER_PERMISSIONS.esencial
}

const NAV_ITEMS: NavItem[] = [
  { href: '/portal', label: 'Inicio', icon: LayoutDashboard },
  { href: '/portal/agendar', label: 'Agendar Paciente', icon: CalendarPlus, requiredPermission: 'agendamiento' },
  { href: '/portal/estudios', label: 'Mis Estudios', icon: FolderOpen, requiredPermission: 'estudios_recientes' },
  { href: '/portal/tracker', label: 'Tracker de Estudios', icon: Activity, requiredPermission: 'tracker' },
  { href: '/portal/reportes', label: 'Reportes', icon: BarChart3, requiredPermission: 'reporte_mensual' },
  { href: '/portal/membresia', label: 'Mi Membresía', icon: Award, requiredPermission: 'tier_progress' },
  { href: '/portal/biblioteca', label: 'Casos Clínicos', icon: BookOpen, requiredPermission: 'biblioteca_casos' },
]

interface PortalSidebarProps {
  tier: TierMembresia
  doctorNombre: string
}

export function PortalSidebar({ tier, doctorNombre }: PortalSidebarProps) {
  const pathname = usePathname()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const tierColors = TIER_COLORS[tier]
  const permissions = TIER_PERMISSIONS[tier]

  const navContent = (
    <nav className="flex-1 space-y-0.5 px-3 py-4">
      {NAV_ITEMS.map((item) => {
        const hasAccess = !item.requiredPermission || permissions[item.requiredPermission]
        const isActive = pathname === item.href ||
          (item.href !== '/portal' && pathname.startsWith(item.href))
        const Icon = item.icon

        if (!hasAccess) {
          return (
            <div
              key={item.href}
              className={cn(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-gray-400 cursor-not-allowed',
                collapsed && 'justify-center'
              )}
              title={collapsed ? `${item.label} (requiere tier superior)` : undefined}
            >
              <Icon className="h-5 w-5 shrink-0 opacity-40" />
              {!collapsed && (
                <span className="flex-1 opacity-40">{item.label}</span>
              )}
              {!collapsed && <Lock className="h-3.5 w-3.5 opacity-30" />}
            </div>
          )
        }

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileOpen(false)}
            className={cn(
              'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
              isActive
                ? 'bg-brand-50 text-brand-600'
                : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
            )}
            title={collapsed ? item.label : undefined}
          >
            <Icon className="h-5 w-5 shrink-0" />
            {!collapsed && <span>{item.label}</span>}
          </Link>
        )
      })}
    </nav>
  )

  const tierBadge = (
    <div className={cn('mx-3 mb-2 px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-2', tierColors.bg, tierColors.text, tierColors.border)}>
      <Award className="h-3.5 w-3.5" />
      {!collapsed && <span>Membresía {TIER_LABELS[tier]}</span>}
    </div>
  )

  const signOutBtn = (
    <form action={portalSignOut} className="px-3 pb-4">
      <button
        type="submit"
        className={cn(
          'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-gray-500 hover:bg-red-50 hover:text-red-600 transition-colors w-full',
          collapsed && 'justify-center'
        )}
        title={collapsed ? 'Cerrar sesión' : undefined}
      >
        <LogOut className="h-5 w-5 shrink-0" />
        {!collapsed && 'Cerrar sesión'}
      </button>
    </form>
  )

  const sidebarInner = (
    <>
      <div className="flex h-16 items-center justify-between border-b border-gray-200 px-4">
        {!collapsed && (
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-brand-500 rounded-lg flex items-center justify-center">
              <Stethoscope className="w-4 h-4 text-white" />
            </div>
            <div>
              <p className="text-xs font-bold text-gray-800 leading-tight">Portal</p>
              <p className="text-xs text-gray-500 truncate max-w-[110px]">{doctorNombre}</p>
            </div>
          </div>
        )}
        <button
          onClick={() => setCollapsed(!collapsed)}
          className={cn('rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600', collapsed && 'mx-auto')}
          aria-label={collapsed ? 'Expandir' : 'Colapsar'}
        >
          {collapsed ? <ChevronRight className="h-5 w-5" /> : <ChevronLeft className="h-5 w-5" />}
        </button>
      </div>
      {tierBadge}
      {navContent}
      {signOutBtn}
    </>
  )

  return (
    <>
      {/* Mobile overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setMobileOpen(false)} />
      )}

      {/* Mobile sidebar */}
      <aside className={cn(
        'fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-gray-200 bg-white transition-transform lg:hidden',
        mobileOpen ? 'translate-x-0' : '-translate-x-full'
      )}>
        <div className="flex h-16 items-center justify-between border-b border-gray-200 px-4">
          <span className="text-sm font-bold text-brand-500">Portal del Doctor</span>
          <button onClick={() => setMobileOpen(false)} className="p-1 rounded-lg text-gray-400 hover:bg-gray-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        {tierBadge}
        {navContent}
        {signOutBtn}
      </aside>

      {/* Desktop sidebar */}
      <aside className={cn(
        'hidden flex-col border-r border-gray-200 bg-white transition-all lg:flex',
        collapsed ? 'w-[72px]' : 'w-64'
      )}>
        {sidebarInner}
      </aside>

      {/* Hidden toggle for mobile */}
      <input
        type="checkbox"
        id="portal-mobile-sidebar"
        className="peer hidden"
        checked={mobileOpen}
        onChange={(e) => setMobileOpen(e.target.checked)}
      />
    </>
  )
}
