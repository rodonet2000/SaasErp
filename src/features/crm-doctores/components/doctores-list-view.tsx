'use client'

import { useState, useEffect, useCallback, useTransition } from 'react'
import { Plus } from 'lucide-react'
import { DoctorFiltersBar } from './doctor-filters'
import { DoctorTable } from './doctor-table'
import { DoctorForm } from './doctor-form'
import { useDoctorFilters } from '../hooks/use-doctor-filters'
import { getDoctoresConMetricas } from '@/actions/doctores'
import type { DoctorConMetricas } from '@/shared/types/database'

interface DoctoresListViewProps {
  userRole: string
}

export function DoctoresListView({ userRole }: DoctoresListViewProps) {
  const { filters, setFilters, updateFilter, clearFilters } = useDoctorFilters()
  const [data, setData] = useState<DoctorConMetricas[]>([])
  const [count, setCount] = useState(0)
  const [showForm, setShowForm] = useState(false)
  const [editingDoctor, setEditingDoctor] = useState<DoctorConMetricas | undefined>()
  const [isPending, startTransition] = useTransition()

  const fetchData = useCallback(() => {
    startTransition(async () => {
      try {
        const result = await getDoctoresConMetricas(filters)
        if (result.data) {
          setData(result.data as DoctorConMetricas[])
          setCount(result.count)
        }
      } catch {
        // silently ignore — empty state already shown
      }
    })
  }, [filters])

  useEffect(() => { fetchData() }, [fetchData])

  const canCreate = userRole === 'direccion' || userRole === 'asesor' || userRole === 'recepcion' || userRole === 'administracion'

  function handleAdd() { setEditingDoctor(undefined); setShowForm(true) }

  function handleEdit(doctor: DoctorConMetricas) { setEditingDoctor(doctor); setShowForm(true) }

  function handleFormSuccess() { setShowForm(false); setEditingDoctor(undefined); fetchData() }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Doctores</h1>
        {canCreate && (
          <button onClick={handleAdd}
            className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600">
            <Plus className="h-4 w-4" />
            Nuevo Doctor
          </button>
        )}
      </div>

      <DoctorFiltersBar
        filters={filters}
        onFilterChange={updateFilter}
        onClear={clearFilters}
        userRole={userRole}
      />

      <DoctorTable
        data={data}
        count={count}
        filters={filters}
        onFiltersChange={setFilters}
        onEdit={canCreate ? handleEdit : undefined}
        isLoading={isPending}
      />

      {showForm && (
        <DoctorForm
          doctor={editingDoctor}
          userRole={userRole}
          onSuccess={handleFormSuccess}
        />
      )}
    </div>
  )
}
