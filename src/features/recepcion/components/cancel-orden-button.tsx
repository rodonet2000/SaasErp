'use client'

import { useState } from 'react'
import { XCircle, FileX } from 'lucide-react'
import { CancelOrdenModal } from './cancel-orden-modal'

interface Props {
  ordenId: string
  folioTicket: string | null
  total: number
  hasFactura: boolean
  cfdiOnly?: boolean
  esFacturaGlobal?: boolean
  ticketsVinculados?: number
}

export function CancelOrdenButton({
  ordenId, folioTicket, total, hasFactura, cfdiOnly = false,
  esFacturaGlobal = false, ticketsVinculados = 0,
}: Props) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 rounded-lg border border-red-300 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 transition-colors"
      >
        {cfdiOnly
          ? <><FileX className="h-4 w-4" />Cancelar CFDI</>
          : <><XCircle className="h-4 w-4" />Cancelar Orden</>
        }
      </button>

      {open && (
        <CancelOrdenModal
          ordenId={ordenId}
          folioTicket={folioTicket}
          total={total}
          hasFactura={hasFactura}
          cfdiOnly={cfdiOnly}
          esFacturaGlobal={esFacturaGlobal}
          ticketsVinculados={ticketsVinculados}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}
