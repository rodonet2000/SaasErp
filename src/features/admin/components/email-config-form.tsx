'use client'

import { useActionState, useState, useTransition } from 'react'
import { testEmailConfig } from '@/actions/email-config'
import {
  Mail, Server, Lock, User, CheckCircle2, XCircle,
  Loader2, Eye, EyeOff, Zap,
} from 'lucide-react'
import { APP_NAME } from '@/shared/lib/constants'

interface Props {
  config: {
    smtp_host: string
    smtp_port: number
    smtp_secure: string
    smtp_user: string
    from_email: string
    from_name: string
    is_active: boolean
    has_password: boolean
  } | null
}

const PRESETS = [
  { label: 'Gmail',   host: 'smtp.gmail.com',      port: 465, secure: 'ssl' },
  { label: 'Outlook', host: 'smtp.office365.com',  port: 587, secure: 'tls' },
  { label: 'Yahoo',   host: 'smtp.mail.yahoo.com', port: 587, secure: 'tls' },
  { label: 'Custom',  host: '',                    port: 587, secure: 'tls' },
]

export function EmailConfigForm({ config }: Props) {
  const [host,     setHost]     = useState(config?.smtp_host    ?? 'smtp.gmail.com')
  const [port,     setPort]     = useState(config?.smtp_port    ?? 465)
  const [secure,   setSecure]   = useState(config?.smtp_secure  ?? 'ssl')
  const [user,     setUser]     = useState(config?.smtp_user    ?? '')
  const [fromMail, setFromMail] = useState(config?.from_email   ?? '')
  const [fromName, setFromName] = useState(config?.from_name    ?? '')
  const [active,   setActive]   = useState(config?.is_active    ?? false)
  const [showPass, setShowPass] = useState(false)
  const [password, setPassword] = useState('')

  const [testResult, testAction, isPending] = useActionState(testEmailConfig, null)
  const [, startTransition] = useTransition()

  function applyPreset(preset: typeof PRESETS[0]) {
    if (preset.host) {
      setHost(preset.host)
      setPort(preset.port)
      setSecure(preset.secure)
    }
  }

  function handleTest() {
    const fd = buildFormData()
    startTransition(() => {
      testAction(fd)
    })
  }

  function buildFormData() {
    const fd = new FormData()
    fd.set('smtp_host',     host)
    fd.set('smtp_port',     String(port))
    fd.set('smtp_secure',   secure)
    fd.set('smtp_user',     user)
    fd.set('smtp_password', password || (config?.has_password ? '__unchanged__' : ''))
    fd.set('from_email',    fromMail)
    fd.set('from_name',     fromName)
    fd.set('is_active',     String(active))
    return fd
  }

  return (
    <div className="space-y-6">
      {/* Presets */}
      <div>
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
          Configuración rápida
        </p>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map(p => (
            <button
              key={p.label}
              type="button"
              onClick={() => applyPreset(p)}
              className="flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:border-brand-400 hover:text-brand-600 transition-colors"
            >
              <Zap className="h-3 w-3" />
              {p.label}
            </button>
          ))}
        </div>

        {host === 'smtp.gmail.com' && (
          <p className="mt-3 rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-800">
            <strong>Gmail:</strong> debes usar una{' '}
            <strong>Contraseña de aplicación</strong> (no tu contraseña normal).
            Actívala en{' '}
            <span className="font-mono">myaccount.google.com → Seguridad → Contraseñas de aplicación</span>.
            Requiere verificación en dos pasos habilitada.
          </p>
        )}
      </div>

      {/* Servidor */}
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="sm:col-span-2">
          <label className="block text-sm font-medium text-gray-700 mb-1">
            <span className="flex items-center gap-1.5"><Server className="h-3.5 w-3.5" />Servidor SMTP</span>
          </label>
          <input
            name="smtp_host"
            value={host}
            onChange={e => setHost(e.target.value)}
            placeholder="smtp.gmail.com"
            className="block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none"
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Puerto</label>
          <input
            name="smtp_port"
            type="number"
            value={port}
            onChange={e => setPort(Number(e.target.value))}
            className="block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none"
            required
          />
        </div>
      </div>

      {/* Seguridad */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Cifrado / Seguridad</label>
        <div className="flex gap-3">
          {(['ssl', 'tls', 'none'] as const).map(opt => (
            <label key={opt} className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="smtp_secure"
                value={opt}
                checked={secure === opt}
                onChange={() => setSecure(opt)}
                className="accent-brand-500"
              />
              <span className="text-sm text-gray-700">
                {opt === 'ssl' ? 'SSL (puerto 465)' : opt === 'tls' ? 'TLS/STARTTLS (puerto 587)' : 'Sin cifrado'}
              </span>
            </label>
          ))}
        </div>
      </div>

      {/* Credenciales */}
      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            <span className="flex items-center gap-1.5"><User className="h-3.5 w-3.5" />Usuario (correo)</span>
          </label>
          <input
            name="smtp_user"
            type="email"
            value={user}
            onChange={e => setUser(e.target.value)}
            placeholder="tu@gmail.com"
            className="block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none"
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            <span className="flex items-center gap-1.5"><Lock className="h-3.5 w-3.5" />
              {config?.has_password ? 'Nueva contraseña (dejar vacío para no cambiar)' : 'Contraseña de aplicación'}
            </span>
          </label>
          <div className="relative">
            <input
              name="smtp_password"
              type={showPass ? 'text' : 'password'}
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder={config?.has_password ? '••••••••••••••••' : 'xxxx xxxx xxxx xxxx'}
              className="block w-full rounded-lg border border-gray-300 pl-3 pr-10 py-2.5 text-sm focus:border-brand-500 focus:outline-none font-mono tracking-wider"
            />
            <button
              type="button"
              onClick={() => setShowPass(v => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Remitente */}
      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            <span className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5" />Correo del remitente</span>
          </label>
          <input
            name="from_email"
            type="email"
            value={fromMail}
            onChange={e => setFromMail(e.target.value)}
            placeholder="noreply@tuclinica.com"
            className="block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none"
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Nombre del remitente</label>
          <input
            name="from_name"
            value={fromName}
            onChange={e => setFromName(e.target.value)}
            placeholder={APP_NAME}
            className="block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none"
            required
          />
        </div>
      </div>

      {/* Activo */}
      <div className="flex items-center justify-between rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
        <div>
          <p className="text-sm font-medium text-gray-800">Activar configuración</p>
          <p className="text-xs text-gray-500">El sistema usará este servidor para enviar correos</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={active}
          onClick={() => setActive(v => !v)}
          className={`relative h-6 w-11 rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 ${
            active ? 'bg-brand-500' : 'bg-gray-300'
          }`}
        >
          <span className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${active ? 'translate-x-5' : 'translate-x-0'}`} />
        </button>
        <input type="hidden" name="is_active" value={String(active)} />
      </div>

      {/* Resultado del test */}
      {testResult && (
        <div className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-sm ${
          testResult.ok
            ? 'border-green-200 bg-green-50 text-green-800'
            : 'border-red-200 bg-red-50 text-red-800'
        }`}>
          {testResult.ok
            ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />
            : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
          }
          <p>{testResult.message}</p>
        </div>
      )}

      {/* Acciones */}
      <div className="flex items-center gap-3 pt-2">
        <button
          type="button"
          onClick={handleTest}
          disabled={isPending}
          className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 transition-colors"
        >
          {isPending
            ? <Loader2 className="h-4 w-4 animate-spin" />
            : <Zap className="h-4 w-4" />
          }
          Probar conexión
        </button>

        <button
          type="submit"
          className="flex items-center gap-2 rounded-lg bg-brand-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-600 transition-colors"
        >
          <Mail className="h-4 w-4" />
          Guardar configuración
        </button>
      </div>
    </div>
  )
}
