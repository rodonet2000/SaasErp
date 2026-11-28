'use client'

import { useState, useCallback } from 'react'
import type { DoctorFilters } from '@/shared/types/database'

export function useDoctorFilters() {
  const [filters, setFilters] = useState<DoctorFilters>({
    page: 1,
    per_page: 25,
    sort_by: 'nombre',
    sort_dir: 'asc',
  })

  const updateFilter = useCallback(
    (key: keyof DoctorFilters, value: string | number | undefined) => {
      setFilters((prev) => ({ ...prev, [key]: value, page: 1 }))
    },
    []
  )

  const clearFilters = useCallback(() => {
    setFilters({ page: 1, per_page: 25, sort_by: 'nombre', sort_dir: 'asc' })
  }, [])

  return { filters, setFilters, updateFilter, clearFilters }
}
