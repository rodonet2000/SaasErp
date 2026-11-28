import { NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { generateCFDIPdf } from '@/features/cfdi-engine/pdf-generator'

// GET /api/autofactura/descargar/[id]?tipo=pdf|xml&ticket=SERIE-NNNNN
// Público, sin sesión. El requisito de folio_ticket evita descargas por
// enumeración de UUIDs de invoice.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const url = new URL(request.url)
    const tipo = url.searchParams.get('tipo')
    const ticket = url.searchParams.get('ticket')

    if (!ticket || (tipo !== 'pdf' && tipo !== 'xml')) {
      return NextResponse.json({ error: 'Parámetros inválidos' }, { status: 400 })
    }

    const { rows } = await pool.query<{
      xml_timbrado: string | null
      serie: string
      folio: number
    }>(
      `SELECT i.xml_timbrado, i.serie, i.folio
       FROM invoices i
       JOIN ordenes o ON o.invoice_id = i.id
       WHERE i.id = $1 AND o.folio_ticket = $2 AND i.status = 'stamped'`,
      [id, ticket]
    )

    const invoice = rows[0] ?? null
    if (!invoice || !invoice.xml_timbrado) {
      return NextResponse.json({ error: 'Factura no encontrada' }, { status: 404 })
    }

    const filenameBase = `${invoice.serie}-${invoice.folio}`

    if (tipo === 'xml') {
      return new NextResponse(invoice.xml_timbrado, {
        headers: {
          'Content-Type': 'application/xml',
          'Content-Disposition': `attachment; filename="${filenameBase}.xml"`,
        },
      })
    }

    let pdfBuffer: Buffer
    try {
      pdfBuffer = await generateCFDIPdf(invoice.xml_timbrado)
    } catch (err) {
      console.error('[autofactura/descargar] error al generar PDF:', err instanceof Error ? err.message : err)
      return NextResponse.json({ error: 'No se pudo generar el PDF' }, { status: 500 })
    }

    return new NextResponse(new Uint8Array(pdfBuffer), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filenameBase}.pdf"`,
      },
    })
  } catch (err) {
    console.error('[autofactura/descargar] error:', err instanceof Error ? err.message : err)
    return NextResponse.json({ error: 'No se pudo generar la descarga' }, { status: 500 })
  }
}
