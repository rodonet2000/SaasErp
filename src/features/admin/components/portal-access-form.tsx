'use client'

import { useState, useTransition } from 'react'
import { KeyRound, Loader2, CheckCircle2, UserCheck, Eye, EyeOff } from 'lucide-react'
import { createDoctorAccount } from '@/actions/admin'

interface PortalAccessFormProps {
  doctorId: string
  doctorNombre: string
  doctorEmail: string | null
  existingAccount: { email: string; is_active: boolean } | null
}

export function PortalAccessForm({ doctorId, doctorNombre, doctorEmail, existingAccount }: PortalAccessFormProps) {
  const [open, setOpen] = useState(false)
  const [showPwd, setShowPwd] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [isPending, startTransition] = useTransition()

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    const fd = new FormData(e.currentTarget)
    startTransition(async () => {
      const result = await createDoctorAccount({
        doctor_id: doctorId,
        email: fd.get('email') as string,
        password: fd.get('password') as string,
        full_name: fd.get('full_name') as string,
      })
      if (result && 'error' in result && result.error) {
        setError(result.error)
      } else {
        setSuccess(true)
        setTimeout(() => { setOpen(false); setSuccess(false) }, 1800)
      }
    })
  }

  const isUpdate = Boolean(existingAccount)

  return (
    <>
      <button
        type="button"
        onClick={() => { setOpen(true); setError(''); setSuccess(false) }}
        className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
          existingAccount
            ? 'bg-violet-50 text-violet-700 hover:bg-violet-100 border border-violet-200'
            : 'bg-brand-50 text-brand-700 hover:bg-brand-100 border border-brand-200'
        }`}
      >
        {existingAccount
          ? <><KeyRound className="h-3 w-3" /> Resetear acceso</>
          : <><UserCheck className="h-3 w-3" /> Crear acceso portal</>
        }
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b px-6 py-4">
              <h2 className="text-base font-semibold text-gray-900">
                {isUpdate ? 'Resetear acceso portal' : 'Crear acceso portal'}
              </h2>
              <button onClick={() => setOpen(false)} className="rounded p-1 text-gray-400 hover:text-gray-600 text-lg leading-none">×</button>
            </div>

            {success ? (
              <div className="flex flex-col items-center gap-3 py-10 px-6">
                <CheckCircle2 className="h-12 w-12 text-green-500" />
                <p className="text-gray-700 font-medium text-center">
                  {isUpdate ? 'Acceso actualizado correctamente' : 'Cuenta de portal creada correctamente'}
                </p>
                <p className="text-xs text-gray-400 text-center">
                  El doctor ya puede ingresar en <strong>{`${process.env.NEXT_PUBLIC_SITE_URL ?? 'https://example.com'}/portal-login`}</strong>
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Doctor</label>
                  <p className="text-sm font-semibold text-gray-800">{doctorNombre}</p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Nombre para el portal *</label>
                  <input
                    name="full_name"
                    required
                    defaultValue={existingAccount?.email ? doctorNombre : doctorNombre}
                    placeholder="Dr. Juan Pérez"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Correo electrónico *</label>
                  <input
                    name="email"
                    type="email"
                    required
                    defaultValue={existingAccount?.email ?? doctorEmail ?? ''}
                    placeholder="doctor@correo.com"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">
                    {isUpdate ? 'Nueva contraseña' : 'Contraseña'} *
                  </label>
                  <div className="relative">
                    <input
                      name="password"
                      type={showPwd ? 'text' : 'password'}
                      required
                      minLength={6}
                      placeholder="Mínimo 6 caracteres"
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 pr-10 text-sm focus:border-brand-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwd(v => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    >
                      {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <p className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-600">{error}</p>
                )}

                <div className="flex justify-end gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="rounded-lg bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isPending}
                    className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-50"
                  >
                    {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                    {isUpdate ? 'Actualizar acceso' : 'Crear acceso'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  )
}
