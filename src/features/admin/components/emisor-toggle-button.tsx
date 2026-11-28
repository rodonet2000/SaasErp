'use client'

import { useTransition } from 'react'
import { toggleEmisorActivo } from '@/actions/emisores'

interface EmisorToggleButtonProps {
  emisorId: string
  isActive: boolean
  isDefault: boolean
}

export function EmisorToggleButton({ emisorId, isActive, isDefault }: EmisorToggleButtonProps) {
  const [isPending, startTransition] = useTransition()

  if (isDefault) {
    return <span className="text-xs text-gray-400">No se puede desactivar</span>
  }

  return (
    <button
      type="button"
      disabled={isPending}
      onClick={() => startTransition(() => { toggleEmisorActivo(emisorId) })}
      className={`rounded-lg border px-3 py-1.5 text-xs font-medium disabled:opacity-50 ${
        isActive
          ? 'border-red-200 bg-white text-red-600 hover:bg-red-50'
          : 'border-green-200 bg-white text-green-600 hover:bg-green-50'
      }`}
    >
      {isPending ? '...' : isActive ? 'Desactivar' : 'Activar'}
    </button>
  )
}
