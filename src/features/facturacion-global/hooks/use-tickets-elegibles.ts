'use client'

import { useState, useEffect, useRef } from 'react'
import type { TicketElegible, FiltroTickets } from '../types/global-factura.types'

interface UseTicketsResult {
  tickets:  TicketElegible[]
  loading:  boolean
  error:    string | null
}

export function useTicketsElegibles(filtro: FiltroTickets | null): UseTicketsResult {
  const [tickets, setTickets] = useState<TicketElegible[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState<string | null>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!filtro?.fechaDesde || !filtro?.fechaHasta) {
      setTickets([])
      return
    }

    if (debounceRef.current) clearTimeout(debounceRef.current)

    debounceRef.current = setTimeout(async () => {
      setLoading(true)
      setError(null)
      try {
        const params = new URLSearchParams({
          fechaDesde: filtro.fechaDesde,
          fechaHasta: filtro.fechaHasta,
        })
        if (filtro.metodoPago)  params.set('metodoPago', filtro.metodoPago)
        if (filtro.sucursalId)  params.set('sucursalId', filtro.sucursalId)

        const res = await fetch(`/api/facturacion/global/tickets?${params}`)
        const data = await res.json() as { tickets?: TicketElegible[]; error?: string }

        if (!res.ok) throw new Error(data.error ?? 'Error al cargar tickets')
        setTickets(data.tickets ?? [])
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error desconocido')
        setTickets([])
      } finally {
        setLoading(false)
      }
    }, 300)

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [filtro?.fechaDesde, filtro?.fechaHasta, filtro?.metodoPago, filtro?.sucursalId])

  return { tickets, loading, error }
}
