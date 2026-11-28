import 'server-only'
import nodemailer from 'nodemailer'
import type { SendMailOptions } from 'nodemailer'
import pool from '@/shared/lib/db/pool'

export interface EmailConfig {
  smtp_host: string
  smtp_port: number
  smtp_secure: string
  smtp_user: string
  smtp_password: string
  from_email: string
  from_name: string
}

export async function getEmailConfig(tenantId: string): Promise<EmailConfig | null> {
  const { rows } = await pool.query<EmailConfig>(
    `SELECT smtp_host, smtp_port, smtp_secure, smtp_user, smtp_password, from_email, from_name
     FROM tenant_email_config
     WHERE tenant_id = $1 AND is_active = true`,
    [tenantId]
  )
  return rows[0] ?? null
}

export function buildTransporter(config: EmailConfig) {
  const secure = config.smtp_secure === 'ssl'
  return nodemailer.createTransport({
    host: config.smtp_host,
    port: config.smtp_port,
    secure,
    ...(config.smtp_secure === 'tls' && { requireTLS: true }),
    auth: {
      user: config.smtp_user,
      pass: config.smtp_password,
    },
    tls: { rejectUnauthorized: false },
  })
}

export async function sendEmail(tenantId: string, options: SendMailOptions) {
  const config = await getEmailConfig(tenantId)
  if (!config) throw new Error('No hay configuración de correo activa para este tenant')

  const transporter = buildTransporter(config)
  const from = `"${config.from_name}" <${config.from_email}>`

  return transporter.sendMail({ from, ...options })
}
