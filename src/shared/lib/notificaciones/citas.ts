import 'server-only'
import { sendEmail } from '@/shared/lib/email'
import { APP_NAME } from '@/shared/lib/constants'

export interface NotificarCitaParams {
  tenantId: string
  tipo: 'confirmacion' | 'cancelacion'
  paciente: { nombre: string; telefono?: string | null; email?: string | null }
  cita: { fecha: string; hora_inicio: string; sucursal_nombre: string; estudio_nombre?: string | null }
}

export interface NotificarCitaResultado {
  email: 'enviado' | 'fallo' | 'sin_email'
  whatsapp: 'enviado' | 'fallo' | 'sin_telefono' | 'no_configurado'
}

const TITULOS: Record<NotificarCitaParams['tipo'], string> = {
  confirmacion: 'Confirmación de cita',
  cancelacion: 'Cancelación de cita',
}

const VERBOS: Record<NotificarCitaParams['tipo'], string> = {
  confirmacion: 'ha sido confirmada',
  cancelacion: 'ha sido cancelada',
}

const COLORES: Record<NotificarCitaParams['tipo'], string> = {
  confirmacion: '#1e40af',
  cancelacion: '#b91c1c',
}

/**
 * Notifica al paciente por email y WhatsApp (best-effort). Nunca lanza: cada
 * canal se intenta de forma independiente y los fallos se registran en logs.
 */
export async function notificarCita(params: NotificarCitaParams): Promise<NotificarCitaResultado> {
  const email = await enviarEmail(params)
  const whatsapp = await enviarWhatsapp(params)
  return { email, whatsapp }
}

async function enviarEmail(params: NotificarCitaParams): Promise<NotificarCitaResultado['email']> {
  if (!params.paciente.email) return 'sin_email'

  try {
    const titulo = TITULOS[params.tipo]
    const color = COLORES[params.tipo]
    const verbo = VERBOS[params.tipo]

    await sendEmail(params.tenantId, {
      to: params.paciente.email,
      subject: `${titulo} — ${APP_NAME}`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#111">
          <div style="background:${color};padding:20px 24px;border-radius:8px 8px 0 0">
            <h2 style="margin:0;color:#fff;font-size:18px">${titulo}</h2>
            <p style="margin:4px 0 0;color:#fff;opacity:.85;font-size:13px">${APP_NAME}</p>
          </div>
          <div style="border:1px solid #e5e7eb;border-top:none;border-radius:0 0 8px 8px;padding:20px 24px">
            <p style="margin:0 0 16px">Hola <strong>${params.paciente.nombre}</strong>,</p>
            <p style="margin:0 0 16px;color:#374151">Tu cita ${verbo}. Estos son los detalles:</p>

            <table style="border-collapse:collapse;width:100%;margin:0 0 20px;font-size:13px">
              <tr><td style="padding:6px 12px;color:#6b7280;width:35%">Fecha</td><td style="padding:6px 12px;font-weight:600">${params.cita.fecha}</td></tr>
              <tr style="background:#f9fafb"><td style="padding:6px 12px;color:#6b7280">Hora</td><td style="padding:6px 12px;font-weight:600">${params.cita.hora_inicio}</td></tr>
              <tr><td style="padding:6px 12px;color:#6b7280">Sucursal</td><td style="padding:6px 12px">${params.cita.sucursal_nombre}</td></tr>
              ${params.cita.estudio_nombre ? `<tr style="background:#f9fafb"><td style="padding:6px 12px;color:#6b7280">Estudio</td><td style="padding:6px 12px">${params.cita.estudio_nombre}</td></tr>` : ''}
            </table>

            <hr style="border:none;border-top:1px solid #e5e7eb;margin:16px 0"/>
            <p style="color:#9ca3af;font-size:11px;margin:0">Este es un mensaje automático. Por favor no responda a este correo.</p>
          </div>
        </div>
      `,
    })
    return 'enviado'
  } catch (err) {
    console.error('[notificarCita] error al enviar email', err)
    return 'fallo'
  }
}

async function enviarWhatsapp(params: NotificarCitaParams): Promise<NotificarCitaResultado['whatsapp']> {
  if (!params.paciente.telefono) return 'sin_telefono'

  const token = process.env.WHATSAPP_TOKEN
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID
  if (!token || !phoneNumberId) return 'no_configurado'

  try {
    const telefonoE164 = normalizarTelefonoE164Mexico(params.paciente.telefono)
    const verbo = VERBOS[params.tipo]
    const mensaje = `Hola ${params.paciente.nombre}, tu cita en ${APP_NAME} ${params.cita.sucursal_nombre}${
      params.cita.estudio_nombre ? ` para ${params.cita.estudio_nombre}` : ''
    } el ${params.cita.fecha} a las ${params.cita.hora_inicio} ${verbo}.`

    const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: telefonoE164,
        type: 'text',
        text: { body: mensaje },
      }),
    })

    if (!res.ok) {
      const detail = await res.text().catch(() => '')
      console.error('[notificarCita] WhatsApp API respondio con error', res.status, detail)
      return 'fallo'
    }
    return 'enviado'
  } catch (err) {
    console.error('[notificarCita] error al enviar WhatsApp', err)
    return 'fallo'
  }
}

/** Normaliza a E.164 asumiendo Mexico: solo digitos; 10 digitos -> prefijo '52'. */
function normalizarTelefonoE164Mexico(telefono: string): string {
  const digitos = telefono.replace(/\D/g, '')
  if (digitos.length === 10) return `52${digitos}`
  return digitos
}
