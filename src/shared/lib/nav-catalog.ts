import type { UserRole } from '@/shared/types/database'

export interface NavCatalogItem {
  href: string
  label: string
  grupo: string
}

export const ALL_NAV_ITEMS: NavCatalogItem[] = [
  // General
  { href: '/dashboard',                label: 'Dashboard',         grupo: 'General' },
  { href: '/agenda',                   label: 'Agenda',            grupo: 'General' },
  // Recepción
  { href: '/recepcion/nueva-orden',    label: 'Nueva Orden',       grupo: 'Recepción' },
  { href: '/recepcion',                label: 'Órdenes del Día',   grupo: 'Recepción' },
  { href: '/recepcion/pacientes',      label: 'Pacientes',         grupo: 'Recepción' },
  { href: '/cancelaciones',            label: 'Cancelaciones',     grupo: 'Recepción' },
  // Doctores
  { href: '/doctores',                 label: 'Doctores',          grupo: 'Doctores' },
  { href: '/doctores/riesgo',          label: 'En Riesgo',         grupo: 'Doctores' },
  { href: '/fidelizacion',             label: 'Fidelización',      grupo: 'Doctores' },
  { href: '/coordinador',              label: 'Herramientas',      grupo: 'Doctores' },
  // Finanzas
  { href: '/finanzas',                 label: 'Finanzas',          grupo: 'Finanzas' },
  { href: '/finanzas/caja-chica',      label: 'Gastos Caja',       grupo: 'Finanzas' },
  { href: '/finanzas/corte-caja',      label: 'Corte de Caja',     grupo: 'Finanzas' },
  { href: '/finanzas/reporte-ventas',  label: 'Rpt. Ventas',       grupo: 'Finanzas' },
  { href: '/finanzas/totales-dia',     label: 'Totales x Día',     grupo: 'Finanzas' },
  { href: '/finanzas/reportes',        label: 'Reportes',          grupo: 'Finanzas' },
  { href: '/reportes/ventas-doctor',   label: 'Ventas x Doctor',   grupo: 'Finanzas' },
  // Facturación
  { href: '/facturacion',              label: 'Facturación',       grupo: 'Facturación' },
  { href: '/facturacion/global/nueva', label: 'Factura Global',    grupo: 'Facturación' },
  { href: '/facturacion/receptores',   label: 'Receptores',        grupo: 'Facturación' },
  // Catálogos
  { href: '/catalogo',                 label: 'Catálogo',          grupo: 'Catálogos' },
  { href: '/inventario',               label: 'Inventario',        grupo: 'Catálogos' },
  // Administración
  { href: '/admin/sucursales',         label: 'Sucursales',        grupo: 'Administración' },
  { href: '/admin/usuarios',           label: 'Usuarios',          grupo: 'Administración' },
  { href: '/admin/membresias',         label: 'Portal Doctores',   grupo: 'Administración' },
  { href: '/admin/zonas',              label: 'Zonas',             grupo: 'Administración' },
  { href: '/admin/especialidades',     label: 'Especialidades',    grupo: 'Administración' },
  { href: '/admin/convenios',          label: 'Convenios',         grupo: 'Administración' },
  { href: '/admin/asesores',           label: 'Asesores',          grupo: 'Administración' },
  { href: '/admin/series',             label: 'Series / Folios',   grupo: 'Administración' },
  { href: '/admin/emisores',           label: 'Emisores Fiscales', grupo: 'Administración' },
  { href: '/admin/correo',             label: 'Correo SMTP',       grupo: 'Administración' },
  { href: '/admin/permisos-menu',      label: 'Permisos de Menú',  grupo: 'Administración' },
]

// Default hrefs per role — mirrors the hardcoded sidebar NAV_BY_ROLE
export const DEFAULT_NAV_HREFS: Record<UserRole, string[]> = {
  direccion: [
    '/dashboard', '/agenda', '/doctores', '/recepcion', '/finanzas',
    '/finanzas/corte-caja', '/finanzas/reporte-ventas', '/finanzas/totales-dia',
    '/reportes/ventas-doctor',
    '/finanzas/reportes', '/fidelizacion', '/cancelaciones', '/facturacion',
    '/facturacion/global/nueva', '/facturacion/receptores', '/catalogo', '/inventario',
    '/admin/sucursales', '/admin/usuarios', '/admin/membresias', '/admin/zonas',
    '/admin/especialidades', '/admin/convenios', '/admin/asesores', '/admin/series',
    '/admin/emisores', '/admin/correo', '/admin/permisos-menu',
  ],
  asesor: [
    '/dashboard', '/agenda', '/doctores', '/doctores/riesgo',
    '/reportes/ventas-doctor', '/fidelizacion',
  ],
  coordinador: [
    '/dashboard', '/agenda', '/doctores', '/doctores/riesgo',
    '/reportes/ventas-doctor', '/fidelizacion', '/admin/membresias', '/coordinador',
  ],
  recepcion: [
    '/dashboard', '/agenda', '/recepcion/nueva-orden', '/recepcion',
    '/doctores', '/finanzas/caja-chica', '/finanzas/corte-caja',
    '/finanzas/reporte-ventas', '/cancelaciones', '/facturacion',
    '/facturacion/global/nueva', '/facturacion/receptores', '/recepcion/pacientes', '/catalogo',
  ],
  administracion: [
    '/dashboard', '/agenda', '/doctores', '/recepcion/nueva-orden', '/recepcion',
    '/admin/membresias', '/finanzas/caja-chica', '/finanzas/corte-caja',
    '/finanzas/reporte-ventas', '/finanzas/reportes', '/cancelaciones', '/facturacion',
    '/facturacion/global/nueva', '/facturacion/receptores', '/catalogo', '/inventario',
    '/admin/correo', '/admin/permisos-menu',
  ],
}
