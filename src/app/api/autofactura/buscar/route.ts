import { NextResponse } from 'next/server'
import { z } from 'zod'
import pool from '@/shared/lib/db/pool'
import { normalizarFolioTicket, buscarOrdenPorTicket, validarTicket } from '@/features/autofactura/lib/ticket'
import type { TicketBuscadoResponse } from '@/features/autofactura/types'

const buscarSchema = z.object({
  serie: z.string().trim().min(1, 'Serie requerida').max(10, 'Serie inválida'),
  folio: z.coerce.number().int().positive('Folio inválido'),
  total: z.coerce.number().min(0, 'Total inválido'),
})

// POST /api/autofactura/buscar — endpoint público, sin sesión.
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null)
    const parsed = buscarSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Verifica los datos capturados' }, { status: 400 })
    }
    const { serie, folio, total } = parsed.data
    const folioTicket = normalizarFolioTicket(serie, folio)

    const orden = await buscarOrdenPorTicket(pool, folioTicket)
    const validationError = validarTicket(orden, total)
    if (validationError) {
      return NextResponse.json({ error: validationError.error }, { status: validationError.status })
    }

    const o = orden! // validarTicket ya garantiza que no es null cuando no hay error

    const response: TicketBuscadoResponse = {
      folio_ticket: folioTicket,
      fecha: new Date(o.fecha).toISOString(),
      sucursal: o.sucursal_nombre,
      total: Number(o.total),
      items: o.items.map((it) => ({
        concepto: it.concepto,
        cantidad: Number(it.cantidad),
        importe: Number(it.importe),
      })),
    }

    return NextResponse.json(response)
  } catch (err) {
    console.error('[autofactura/buscar] error:', err instanceof Error ? err.message : err)
    return NextResponse.json(
      { error: 'Ocurrió un error al buscar el ticket. Intenta de nuevo.' },
      { status: 500 }
    )
  }
}
