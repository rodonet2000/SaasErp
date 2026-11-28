'use client'

import { useState, useTransition, useEffect } from 'react'
import {
  Package, BarChart3, ArrowLeftRight, ShoppingCart, Truck, BookOpen,
  FileBarChart, ListChecks
} from 'lucide-react'
import { cn } from '@/shared/lib/utils'
import { CatalogoInsumos } from './catalogo-insumos'
import { CatalogoProveedores } from './catalogo-proveedores'
import { ExistenciasView } from './existencias-view'
import { MovimientosList } from './movimientos-list'
import { ComprasView } from './compras-view'
import { KardexView } from './kardex-view'
import { getExistencias, getMovimientos, getOrdenesCompra } from '@/actions/inventario'
import { ReporteExistencias } from './reporte-existencias'
import { ReporteMovimientosDetalle } from './reporte-movimientos-detalle'
import type {
  Insumo, Proveedor, OrdenCompra, InventarioExistencia,
  InventarioMovimiento, Sucursal
} from '@/shared/types/database'

type Tab = 'existencias' | 'movimientos' | 'compras' | 'kardex' | 'insumos' | 'proveedores' | 'rpt_existencias' | 'rpt_movimientos'

interface Props {
  insumos: Insumo[]
  proveedores: Proveedor[]
  ordenes: OrdenCompra[]
  existencias: InventarioExistencia[]
  sucursales: Sucursal[]
}

const TABS = [
  { id: 'existencias',  label: 'Existencias',  icon: Package },
  { id: 'movimientos',  label: 'Movimientos',  icon: ArrowLeftRight },
  { id: 'compras',      label: 'Compras',      icon: ShoppingCart },
  { id: 'kardex',       label: 'Kardex',       icon: BarChart3 },
  { id: 'insumos',          label: 'Catálogo',      icon: BookOpen },
  { id: 'proveedores',      label: 'Proveedores',   icon: Truck },
  { id: 'rpt_existencias',  label: 'Rpt. Stock',    icon: FileBarChart },
  { id: 'rpt_movimientos',  label: 'Rpt. Movimientos', icon: ListChecks },
] as const

export function InventarioTabs({ insumos: initInsumos, proveedores: initProveedores, ordenes: initOrdenes, existencias: initExistencias, sucursales }: Props) {
  const [tab, setTab]               = useState<Tab>('existencias')
  const [sucursalFiltro, setSucursal] = useState('')
  const [existencias, setExistencias] = useState(initExistencias)
  const [movimientos, setMovimientos] = useState<InventarioMovimiento[]>([])
  const [ordenes, setOrdenes]         = useState(initOrdenes)
  const [insumos, setInsumos]         = useState(initInsumos)
  const [proveedores, setProveedores] = useState(initProveedores)
  const [_, start]                    = useTransition()

  async function refreshExistencias(sucId = sucursalFiltro) {
    const data = await getExistencias(sucId || undefined)
    setExistencias(data as InventarioExistencia[])
  }

  async function refreshMovimientos() {
    const data = await getMovimientos({ sucursalId: sucursalFiltro || undefined, limit: 200 })
    setMovimientos(data as InventarioMovimiento[])
  }

  async function refreshOrdenes() {
    const data = await getOrdenesCompra()
    setOrdenes(data as OrdenCompra[])
  }

  async function refreshInsumos() {
    const res = await fetch('/api/inventario/insumos')
    if (res.ok) setInsumos(await res.json())
  }

  async function refreshProveedores() {
    const res = await fetch('/api/inventario/proveedores')
    if (res.ok) setProveedores(await res.json())
  }

  useEffect(() => {
    if (tab === 'movimientos') refreshMovimientos()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, sucursalFiltro])

  function handleSucursalChange(id: string) {
    setSucursal(id)
    start(async () => { await refreshExistencias(id) })
  }

  function handleRefreshAll() {
    refreshExistencias()
    refreshOrdenes()
  }

  return (
    <div className="space-y-5">
      {/* Tab nav */}
      <div className="flex flex-wrap gap-1 rounded-xl border border-gray-200 bg-gray-100 p-1">
        {TABS.map(t => {
          const Icon = t.icon
          return (
            <button key={t.id} onClick={() => setTab(t.id as Tab)}
              className={cn(
                'flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-all',
                tab === t.id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
              )}>
              <Icon className="h-4 w-4" />
              <span className="hidden sm:inline">{t.label}</span>
            </button>
          )
        })}
      </div>

      {/* Contenido */}
      {tab === 'existencias' && (
        <ExistenciasView
          existencias={existencias}
          insumos={insumos}
          sucursales={sucursales}
          sucursalActual={sucursalFiltro}
          onSucursalChange={handleSucursalChange}
          onRefresh={handleRefreshAll}
        />
      )}
      {tab === 'movimientos' && <MovimientosList movimientos={movimientos} />}
      {tab === 'compras' && (
        <ComprasView
          ordenes={ordenes}
          proveedores={proveedores}
          insumos={insumos}
          sucursales={sucursales}
          onRefresh={handleRefreshAll}
        />
      )}
      {tab === 'kardex' && <KardexView insumos={insumos} sucursales={sucursales} />}
      {tab === 'insumos' && <CatalogoInsumos insumos={insumos} />}
      {tab === 'proveedores' && <CatalogoProveedores proveedores={proveedores} />}
      {tab === 'rpt_existencias' && <ReporteExistencias sucursales={sucursales} />}
      {tab === 'rpt_movimientos' && <ReporteMovimientosDetalle insumos={insumos} sucursales={sucursales} />}
    </div>
  )
}
