'use client'

import { useState, useEffect } from 'react'

interface DoctorResult {
  id: string
  nombre: string
  especialidad_nombre: string
}

export function useDoctorSearch() {
  const [searchTerm, setSearchTerm] = useState('')
  const [results, setResults] = useState<DoctorResult[]>([])
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    const timer = setTimeout(async () => {
      if (searchTerm.length < 1) {
        setResults([])
        return
      }
      setIsLoading(true)
      try {
        const res = await fetch(`/api/doctores/search?q=${encodeURIComponent(searchTerm)}`)
        const data = await res.json()
        setResults(data ?? [])
      } catch {
        setResults([])
      } finally {
        setIsLoading(false)
      }
    }, 300)

    return () => clearTimeout(timer)
  }, [searchTerm])

  return { searchTerm, setSearchTerm, results, isLoading }
}
