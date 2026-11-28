'use client'

import { useState, useCallback, useMemo } from 'react'
import type { DashboardQueryFilters } from '../types/dashboard.types'

function mesActualInicio() {
  const hoy = new Date()
  return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-01`
}

function hoy() {
  return new Date().toISOString().split('T')[0]
}

export function useDashboardFilters(defaultSucursalId?: string) {
  const [fechaDesde, setFechaDesde] = useState(mesActualInicio)
  const [fechaHasta, setFechaHasta] = useState(hoy)
  const [sucursalId, setSucursalId] = useState<string | undefined>(defaultSucursalId)

  // useMemo estabiliza la referencia — solo cambia cuando cambian los valores reales
  const filters: DashboardQueryFilters = useMemo(
    () => ({ fechaDesde, fechaHasta, sucursalId }),
    [fechaDesde, fechaHasta, sucursalId]
  )

  const reset = useCallback(() => {
    setFechaDesde(mesActualInicio())
    setFechaHasta(hoy())
    setSucursalId(defaultSucursalId)
  }, [defaultSucursalId])

  return { filters, fechaDesde, setFechaDesde, fechaHasta, setFechaHasta, sucursalId, setSucursalId, reset }
}
