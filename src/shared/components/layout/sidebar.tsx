'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  LayoutDashboard,
  Users,
  ClipboardList,
  DollarSign,
  FileText,
  Package,
  BookOpen,
  Building2,
  UserCog,
  AlertTriangle,
  PlusCircle,
  Trophy,
  Wallet,
  ChevronLeft,
  ChevronRight,
  BarChart2,
  MapPin,
  Stethoscope,
  UserCheck,
  Building,
  X,
  Contact,
  Handshake,
  CalendarDays,
  Hash,
  Calculator,
  ScrollText,
  Globe,
  Ban,
  Mail,
  ShieldCheck,
  CalendarRange,
} from 'lucide-react'
import type { UserRole } from '@/shared/types/database'
import { cn } from '@/shared/lib/utils'
import { APP_NAME } from '@/shared/lib/constants'
import type { LucideIcon } from 'lucide-react'

interface NavItem {
  href: string
  label: string
  icon: LucideIcon
}

const NAV_BY_ROLE: Record<UserRole, NavItem[]> = {
  direccion: [
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/agenda', label: 'Agenda', icon: CalendarDays },
    { href: '/doctores', label: 'Doctores', icon: Users },
    { href: '/recepcion', label: 'Recepción', icon: ClipboardList },
    { href: '/finanzas', label: 'Finanzas', icon: DollarSign },
    { href: '/finanzas/corte-caja', label: 'Corte de Caja', icon: Calculator },
    { href: '/finanzas/reporte-ventas', label: 'Rpt. Ventas', icon: ScrollText },
    { href: '/finanzas/totales-dia', label: 'Totales x Día', icon: CalendarRange },
    { href: '/reportes/ventas-doctor', label: 'Ventas x Doctor', icon: FileText },
    { href: '/finanzas/reportes', label: 'Reportes', icon: BarChart2 },
    { href: '/fidelizacion', label: 'Fidelización', icon: Trophy },
    { href: '/cancelaciones', label: 'Cancelaciones', icon: Ban },
    { href: '/facturacion', label: 'Facturación', icon: FileText },
    { href: '/facturacion/global/nueva', label: 'Factura Global', icon: Globe },
    { href: '/facturacion/receptores', label: 'Receptores', icon: Contact },
    { href: '/catalogo', label: 'Catálogo', icon: BookOpen },
    { href: '/inventario', label: 'Inventario', icon: Package },
    { href: '/admin/sucursales', label: 'Sucursales', icon: Building2 },
    { href: '/admin/usuarios', label: 'Usuarios', icon: UserCog },
    { href: '/admin/membresias', label: 'Portal Doctores', icon: Stethoscope },
    { href: '/admin/zonas', label: 'Zonas', icon: MapPin },
    { href: '/admin/especialidades', label: 'Especialidades', icon: Stethoscope },
    { href: '/admin/convenios', label: 'Convenios', icon: Handshake },
    { href: '/admin/asesores', label: 'Asesores', icon: UserCheck },
    { href: '/admin/series', label: 'Series / Folios', icon: Hash },
    { href: '/admin/emisores', label: 'Emisores Fiscales', icon: Building },
    { href: '/admin/correo', label: 'Correo SMTP', icon: Mail },
    { href: '/admin/permisos-menu', label: 'Permisos de Menú', icon: ShieldCheck },
  ],
  asesor: [
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/agenda', label: 'Agenda', icon: CalendarDays },
    { href: '/doctores', label: 'Mi Cartera', icon: Users },
    { href: '/doctores/riesgo', label: 'En Riesgo', icon: AlertTriangle },
    { href: '/reportes/ventas-doctor', label: 'Ventas x Doctor', icon: FileText },
    { href: '/fidelizacion', label: 'Fidelización', icon: Trophy },
  ],
  coordinador: [
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/agenda', label: 'Agenda', icon: CalendarDays },
    { href: '/doctores', label: 'Doctores', icon: Users },
    { href: '/doctores/riesgo', label: 'En Riesgo', icon: AlertTriangle },
    { href: '/reportes/ventas-doctor', label: 'Ventas x Doctor', icon: FileText },
    { href: '/fidelizacion', label: 'Fidelización', icon: Trophy },
    { href: '/admin/membresias', label: 'Portal Doctores', icon: Stethoscope },
    { href: '/coordinador', label: 'Herramientas', icon: UserCog },
  ],
  recepcion: [
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/agenda', label: 'Agenda', icon: CalendarDays },
    { href: '/recepcion/nueva-orden', label: 'Nueva Orden', icon: PlusCircle },
    { href: '/recepcion', label: 'Órdenes del Día', icon: ClipboardList },
    { href: '/doctores', label: 'Doctores', icon: Users },
    { href: '/finanzas/caja-chica', label: 'Gastos Caja', icon: Wallet },
    { href: '/finanzas/corte-caja', label: 'Corte de Caja', icon: Calculator },
    { href: '/finanzas/reporte-ventas', label: 'Rpt. Ventas', icon: ScrollText },
    { href: '/cancelaciones', label: 'Cancelaciones', icon: Ban },
    { href: '/facturacion', label: 'Facturar', icon: FileText },
    { href: '/facturacion/global/nueva', label: 'Factura Global', icon: Globe },
    { href: '/facturacion/receptores', label: 'Receptores', icon: Contact },
    { href: '/recepcion/pacientes', label: 'Pacientes', icon: UserCheck },
    { href: '/catalogo', label: 'Catálogo', icon: BookOpen },
  ],
  administracion: [
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/agenda', label: 'Agenda', icon: CalendarDays },
    { href: '/doctores', label: 'Doctores', icon: Users },
    { href: '/recepcion/nueva-orden', label: 'Nueva Orden', icon: PlusCircle },
    { href: '/recepcion', label: 'Órdenes del Día', icon: ClipboardList },
    { href: '/admin/membresias', label: 'Portal Doctores', icon: Stethoscope },
    { href: '/finanzas/caja-chica', label: 'Gastos Caja', icon: Wallet },
    { href: '/finanzas/corte-caja', label: 'Corte de Caja', icon: Calculator },
    { href: '/finanzas/reporte-ventas', label: 'Rpt. Ventas', icon: ScrollText },
    { href: '/finanzas/reportes', label: 'Reportes', icon: BarChart2 },
    { href: '/cancelaciones', label: 'Cancelaciones', icon: Ban },
    { href: '/facturacion', label: 'Facturación', icon: FileText },
    { href: '/facturacion/global/nueva', label: 'Factura Global', icon: Globe },
    { href: '/facturacion/receptores', label: 'Receptores', icon: Contact },
    { href: '/catalogo', label: 'Catálogo', icon: BookOpen },
    { href: '/inventario', label: 'Inventario', icon: Package },
    { href: '/admin/correo', label: 'Correo SMTP', icon: Mail },
    { href: '/admin/permisos-menu', label: 'Permisos de Menú', icon: ShieldCheck },
  ],
}

// Mapa de todos los ítems posibles (para asignaciones cross-rol)
const ALL_ITEMS_MAP: Record<string, NavItem> = Object.values(NAV_BY_ROLE)
  .flat()
  .reduce<Record<string, NavItem>>((acc, item) => {
    if (!acc[item.href]) acc[item.href] = item
    return acc
  }, {})

interface SidebarProps {
  role: UserRole
  currentPath: string
  mobileOpen: boolean
  onMobileClose: () => void
  enabledHrefs?: string[] | null
}

export function Sidebar({ role, currentPath, mobileOpen, onMobileClose, enabledHrefs }: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false)

  const items = enabledHrefs
    ? enabledHrefs
        .map(href => NAV_BY_ROLE[role].find(i => i.href === href) ?? ALL_ITEMS_MAP[href] ?? null)
        .filter((x): x is NavItem => x !== null)
    : NAV_BY_ROLE[role]

  const navContent = (
    <nav className="flex-1 space-y-1 px-3 py-4">
      {items.map((item) => {
        const isActive = currentPath === item.href ||
          (item.href !== '/dashboard' && currentPath.startsWith(item.href))
        const Icon = item.icon
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => onMobileClose()}
            className={cn(
              'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
              isActive
                ? 'bg-brand-50 text-brand-500'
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

  return (
    <>
      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => onMobileClose()}
        />
      )}

      {/* Mobile sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-gray-200 bg-white transition-transform lg:hidden',
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-gray-200 px-4">
          <span className="text-lg font-bold text-brand-500">{APP_NAME}</span>
          <button
            onClick={() => onMobileClose()}
            className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            aria-label="Cerrar menú"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {navContent}
      </aside>

      {/* Desktop sidebar */}
      <aside
        className={cn(
          'hidden flex-col border-r border-gray-200 bg-white transition-all lg:flex',
          collapsed ? 'w-[72px]' : 'w-64'
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-gray-200 px-4">
          {!collapsed && (
            <span className="text-lg font-bold text-brand-500">{APP_NAME}</span>
          )}
          <button
            onClick={() => setCollapsed(!collapsed)}
            className={cn(
              'rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600',
              collapsed && 'mx-auto'
            )}
            aria-label={collapsed ? 'Expandir menú' : 'Colapsar menú'}
          >
            {collapsed ? (
              <ChevronRight className="h-5 w-5" />
            ) : (
              <ChevronLeft className="h-5 w-5" />
            )}
          </button>
        </div>
        {navContent}
      </aside>

    </>
  )
}
