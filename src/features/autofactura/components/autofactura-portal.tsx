'use client'

import { useState } from 'react'
import { Check } from 'lucide-react'
import { cn } from '@/shared/lib/utils'
import { PasoTicket } from './paso-ticket'
import { PasoFiscal } from './paso-fiscal'
import { PasoExito } from './paso-exito'
import type { FacturarResponse, TicketBuscadoResponse } from '@/features/autofactura/types'

type Paso = 1 | 2 | 3

const PASOS: Array<{ n: Paso; label: string }> = [
  { n: 1, label: 'Ticket' },
  { n: 2, label: 'Datos fiscales' },
  { n: 3, label: 'Factura' },
]

export function AutofacturaPortal() {
  const [paso, setPaso] = useState<Paso>(1)

  const [ticket, setTicket] = useState<TicketBuscadoResponse | null>(null)
  const [serie, setSerie] = useState('')
  const [folio, setFolio] = useState('')
  const [total, setTotal] = useState('')

  const [resultado, setResultado] = useState<FacturarResponse | null>(null)
  const [emailReceptor, setEmailReceptor] = useState('')

  return (
    <div className="space-y-6">
      <StepIndicator pasoActual={paso} />

      {paso === 1 && (
        <PasoTicket
          onEncontrado={(ticketEncontrado, s, f, t) => {
            setTicket(ticketEncontrado)
            setSerie(s)
            setFolio(f)
            setTotal(t)
            setPaso(2)
          }}
        />
      )}

      {paso === 2 && ticket && (
        <PasoFiscal
          ticket={ticket}
          serie={serie}
          folio={folio}
          total={total}
          onFacturado={(resultadoFactura, email) => {
            setResultado(resultadoFactura)
            setEmailReceptor(email)
            setPaso(3)
          }}
        />
      )}

      {paso === 3 && resultado && ticket && (
        <PasoExito resultado={resultado} email={emailReceptor} folioTicket={ticket.folio_ticket} />
      )}
    </div>
  )
}

function StepIndicator({ pasoActual }: { pasoActual: Paso }) {
  return (
    <div className="flex items-center justify-center gap-2">
      {PASOS.map((p, idx) => (
        <div key={p.n} className="flex items-center gap-2">
          <div className="flex items-center gap-2">
            <div
              className={cn(
                'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                pasoActual > p.n
                  ? 'bg-brand-500 text-white'
                  : pasoActual === p.n
                    ? 'bg-brand-100 text-brand-700 ring-2 ring-brand-500'
                    : 'bg-gray-100 text-gray-400'
              )}
            >
              {pasoActual > p.n ? <Check className="h-4 w-4" /> : p.n}
            </div>
            <span
              className={cn(
                'hidden text-sm font-medium sm:inline',
                pasoActual >= p.n ? 'text-gray-900' : 'text-gray-400'
              )}
            >
              {p.label}
            </span>
          </div>
          {idx < PASOS.length - 1 && (
            <div className={cn('h-px w-6 sm:w-10', pasoActual > p.n ? 'bg-brand-500' : 'bg-gray-200')} />
          )}
        </div>
      ))}
    </div>
  )
}
