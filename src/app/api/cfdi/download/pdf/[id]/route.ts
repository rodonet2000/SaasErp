import { NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { generateCFDIPdf } from '@/features/cfdi-engine/pdf-generator'

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
    }

    const { id } = await params
    
    // Get invoice
    const res = await pool.query(
      'SELECT * FROM invoices WHERE id = $1 AND tenant_id = (SELECT tenant_id FROM profiles WHERE id = $2)',
      [id, session.userId]
    )
    
    const invoice = res.rows[0]
    if (!invoice) {
      return NextResponse.json({ error: 'Factura no encontrada' }, { status: 404 })
    }

    if (!invoice.xml_timbrado) {
      return NextResponse.json({ error: 'Factura no tiene XML timbrado' }, { status: 400 })
    }

    // Generate PDF
    let pdfBuffer: Buffer
    try {
      pdfBuffer = await generateCFDIPdf(invoice.xml_timbrado)
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err)
      console.error('Error generando PDF:', detail)
      return NextResponse.json({ error: 'Error procesando el XML para generar el PDF', detail }, { status: 500 })
    }

    // @ts-ignore
    return new NextResponse(new Uint8Array(pdfBuffer), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="factura_${invoice.serie}-${invoice.folio}.pdf"`,
      },
    })
  } catch (error) {
    console.error('Download PDF error:', error)
    return NextResponse.json({ error: 'Error interno' }, { status: 500 })
  }
}
