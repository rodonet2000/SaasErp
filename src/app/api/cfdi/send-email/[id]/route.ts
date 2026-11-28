import { NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { getEmailConfig, buildTransporter } from '@/shared/lib/email'
import { generateCFDIPdf } from '@/features/cfdi-engine/pdf-generator'
import { FORMAS_PAGO_SAT, METODOS_PAGO_SAT, USOS_CFDI_SAT, REGIMENES_SAT } from '@/shared/lib/constants'

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
    }

    const { id } = await params

    // Obtener factura + email del receptor
    const { rows } = await pool.query<{
      uuid_fiscal: string
      xml_timbrado: string
      serie: string
      folio: number
      receptor_email: string | null
      receptor_nombre: string
      emisor_nombre: string
      total: number
      subtotal: number
      total_impuestos: number
      forma_pago: string
      metodo_pago: string
      uso_cfdi: string
      regimen_fiscal: string | null
      tenant_id: string
    }>(
      `SELECT
         i.uuid_fiscal, i.xml_timbrado, i.serie, i.folio,
         i.emisor_nombre, i.total, i.subtotal, i.total_impuestos,
         i.forma_pago, i.metodo_pago, i.uso_cfdi,
         rf.email AS receptor_email,
         rf.razon_social AS receptor_nombre,
         rf.regimen_fiscal,
         i.tenant_id
       FROM invoices i
       LEFT JOIN receptores_fiscal rf ON rf.id = i.receptor_id
       WHERE i.id = $1`,
      [id]
    )

    const invoice = rows[0] ?? null

    if (!invoice) {
      return NextResponse.json({ error: 'Factura no encontrada' }, { status: 404 })
    }

    // Verificar que el usuario pertenece al mismo tenant
    const { rows: profileRows } = await pool.query<{ tenant_id: string }>(
      'SELECT tenant_id FROM profiles WHERE id = $1',
      [session.userId]
    )
    if (profileRows[0]?.tenant_id !== invoice.tenant_id) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
    }

    if (!invoice.xml_timbrado) {
      return NextResponse.json({ error: 'La factura no tiene XML timbrado' }, { status: 400 })
    }

    if (!invoice.receptor_email) {
      return NextResponse.json(
        { error: 'El receptor no tiene correo registrado. Agregue el correo en Configuracion → Receptores.' },
        { status: 400 }
      )
    }

    // Generar PDF
    let pdfBuffer: Buffer
    try {
      pdfBuffer = await generateCFDIPdf(invoice.xml_timbrado)
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err)
      return NextResponse.json({ error: 'Error al generar el PDF', detail }, { status: 500 })
    }

    const folio = `${invoice.serie}-${invoice.folio}`
    const uuid  = invoice.uuid_fiscal ?? ''

    const formaPagoDesc   = invoice.forma_pago
      ? `${invoice.forma_pago} — ${FORMAS_PAGO_SAT[invoice.forma_pago] ?? invoice.forma_pago}`
      : '—'
    const metodoPagoDesc  = invoice.metodo_pago
      ? (METODOS_PAGO_SAT[invoice.metodo_pago] ?? invoice.metodo_pago)
      : '—'
    const usoCFDIDesc     = invoice.uso_cfdi
      ? (USOS_CFDI_SAT[invoice.uso_cfdi] ?? invoice.uso_cfdi)
      : '—'
    const regimenDesc     = invoice.regimen_fiscal
      ? (REGIMENES_SAT[invoice.regimen_fiscal] ?? invoice.regimen_fiscal)
      : '—'
    const totalFmt = `$${Number(invoice.total).toLocaleString('es-MX', { minimumFractionDigits: 2 })}`
    const subtotalFmt = `$${Number(invoice.subtotal).toLocaleString('es-MX', { minimumFractionDigits: 2 })}`
    const ivaFmt = `$${Number(invoice.total_impuestos).toLocaleString('es-MX', { minimumFractionDigits: 2 })}`

    // Obtener configuración SMTP del tenant desde la BD
    const emailConfig = await getEmailConfig(invoice.tenant_id)
    if (!emailConfig) {
      return NextResponse.json(
        { error: 'No hay configuración de correo activa. Configure el servidor SMTP en Administración → Correo Electrónico.' },
        { status: 400 }
      )
    }

    const transporter = buildTransporter(emailConfig)

    await transporter.sendMail({
      from: `"${emailConfig.from_name}" <${emailConfig.from_email}>`,
      to: invoice.receptor_email,
      subject: `Factura Electrónica ${folio} — ${invoice.emisor_nombre}`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:620px;margin:auto;color:#111">
          <div style="background:#1e40af;padding:20px 24px;border-radius:8px 8px 0 0">
            <h2 style="margin:0;color:#fff;font-size:18px">Factura Electrónica CFDI 4.0</h2>
            <p style="margin:4px 0 0;color:#bfdbfe;font-size:13px">${invoice.emisor_nombre}</p>
          </div>
          <div style="border:1px solid #e5e7eb;border-top:none;border-radius:0 0 8px 8px;padding:20px 24px">
            <p style="margin:0 0 16px">Estimado(a) <strong>${invoice.receptor_nombre}</strong>,</p>
            <p style="margin:0 0 12px;color:#374151">Adjunto encontrará su Comprobante Fiscal Digital (CFDI) con los siguientes datos:</p>

            <table style="border-collapse:collapse;width:100%;margin:0 0 20px;font-size:13px">
              <tr style="background:#f1f5f9">
                <td colspan="2" style="padding:8px 12px;font-weight:700;color:#1e40af;font-size:12px;text-transform:uppercase;letter-spacing:.5px">
                  Datos del Comprobante
                </td>
              </tr>
              <tr><td style="padding:6px 12px;color:#6b7280;width:40%">Folio</td><td style="padding:6px 12px;font-weight:600">${folio}</td></tr>
              <tr style="background:#f9fafb"><td style="padding:6px 12px;color:#6b7280">UUID Fiscal</td><td style="padding:6px 12px;font-family:monospace;font-size:12px;word-break:break-all">${uuid}</td></tr>
              <tr><td style="padding:6px 12px;color:#6b7280">Subtotal</td><td style="padding:6px 12px">${subtotalFmt}</td></tr>
              <tr style="background:#f9fafb"><td style="padding:6px 12px;color:#6b7280">IVA</td><td style="padding:6px 12px">${ivaFmt}</td></tr>
              <tr style="border-top:2px solid #1e40af"><td style="padding:8px 12px;color:#1e40af;font-weight:700">Total</td><td style="padding:8px 12px;font-weight:700;color:#1e40af;font-size:15px">${totalFmt}</td></tr>

              <tr style="background:#f1f5f9">
                <td colspan="2" style="padding:8px 12px;font-weight:700;color:#1e40af;font-size:12px;text-transform:uppercase;letter-spacing:.5px">
                  Condiciones de Pago
                </td>
              </tr>
              <tr><td style="padding:6px 12px;color:#6b7280">Forma de Pago</td><td style="padding:6px 12px">${formaPagoDesc}</td></tr>
              <tr style="background:#f9fafb"><td style="padding:6px 12px;color:#6b7280">Método de Pago</td><td style="padding:6px 12px">${metodoPagoDesc}</td></tr>

              <tr style="background:#f1f5f9">
                <td colspan="2" style="padding:8px 12px;font-weight:700;color:#1e40af;font-size:12px;text-transform:uppercase;letter-spacing:.5px">
                  Datos Fiscales del Receptor
                </td>
              </tr>
              <tr><td style="padding:6px 12px;color:#6b7280">Uso del CFDI</td><td style="padding:6px 12px">${usoCFDIDesc}</td></tr>
              <tr style="background:#f9fafb"><td style="padding:6px 12px;color:#6b7280">Régimen Fiscal</td><td style="padding:6px 12px">${regimenDesc}</td></tr>
            </table>

            <p style="color:#6b7280;font-size:12px;margin:0 0 8px">
              Se adjuntan dos archivos: el <strong>XML</strong> del CFDI (para su registro contable) y la representación impresa en <strong>PDF</strong>.
            </p>
            <hr style="border:none;border-top:1px solid #e5e7eb;margin:16px 0"/>
            <p style="color:#9ca3af;font-size:11px;margin:0">Este correo fue generado automáticamente. Por favor no responda a este mensaje.</p>
          </div>
        </div>
      `,
      attachments: [
        {
          filename: `${folio}_${uuid}.xml`,
          content: Buffer.from(invoice.xml_timbrado, 'utf8'),
          contentType: 'application/xml',
        },
        {
          filename: `${folio}_${uuid}.pdf`,
          content: pdfBuffer,
          contentType: 'application/pdf',
        },
      ],
    })

    return NextResponse.json({ success: true, sentTo: invoice.receptor_email })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: 'Error al enviar el correo', detail: message }, { status: 500 })
  }
}
