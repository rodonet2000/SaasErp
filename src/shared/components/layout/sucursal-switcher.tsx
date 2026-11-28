'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown, Building2, Check } from 'lucide-react'
import { cambiarSucursalActiva } from '@/actions/sucursal-activa'
import { cn } from '@/shared/lib/utils'

interface Sucursal {
  id: string
  nombre: string
}

interface SucursalSwitcherProps {
  sucursales: Sucursal[]
  activeSucursalId: string | null
  activeSucursalNombre: string
}

export function SucursalSwitcher({ sucursales, activeSucursalId, activeSucursalNombre }: SucursalSwitcherProps) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [isPending, startTransition] = useTransition()

  function handleSelect(id: string) {
    setOpen(false)
    startTransition(async () => {
      await cambiarSucursalActiva(id)
      router.refresh()
    })
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        disabled={isPending}
        className={cn(
          'flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700 transition-colors hover:bg-brand-100',
          isPending && 'opacity-60 cursor-wait'
        )}
      >
        <Building2 className="h-3.5 w-3.5" />
        <span className="max-w-[140px] truncate">{activeSucursalNombre}</span>
        <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-180')} />
      </button>

      {open && (
        <>
          {/* Backdrop */}
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />

          {/* Dropdown */}
          <div className="absolute right-0 top-full z-20 mt-1 min-w-[200px] rounded-xl border border-gray-200 bg-white py-1 shadow-lg">
            <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
              Cambiar sucursal
            </p>
            {sucursales.map((s) => (
              <button
                key={s.id}
                onClick={() => handleSelect(s.id)}
                className="flex w-full items-center justify-between px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
              >
                <span>{s.nombre}</span>
                {s.id === activeSucursalId && (
                  <Check className="h-4 w-4 text-brand-600" />
                )}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
