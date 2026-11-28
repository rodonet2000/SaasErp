'use client'

import { useState, useEffect, useCallback } from 'react'
import {
  Upload,
  Loader2,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react'
import { formatDate } from '@/shared/lib/utils'

interface CSDInfo {
  no_certificado: string
  valid_from: string
  valid_to: string
  is_active: boolean
}

interface CSDUploadProps {
  emisorId: string
}

export function CSDUpload({ emisorId }: CSDUploadProps) {
  const [csd, setCsd] = useState<CSDInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const [cerFile, setCerFile] = useState<File | null>(null)
  const [keyFile, setKeyFile] = useState<File | null>(null)
  const [password, setPassword] = useState('')

  const loadCSD = useCallback(async () => {
    setLoading(true)
    const res = await fetch(`/api/csd?emisorId=${emisorId}`)
    if (res.ok) {
      const data = await res.json()
      setCsd(data ? (data as CSDInfo) : null)
    }
    setLoading(false)
  }, [emisorId])

  useEffect(() => {
    loadCSD()
  }, [loadCSD])

  const handleUpload = async () => {
    if (!cerFile || !keyFile || !password) {
      setError('Seleccione ambos archivos y la contrasena')
      return
    }

    setUploading(true)
    setError(null)
    setSuccess(null)

    const formData = new FormData()
    formData.append('cer', cerFile)
    formData.append('key', keyFile)
    formData.append('password', password)
    formData.append('emisorId', emisorId)

    try {
      const res = await fetch('/api/csd/upload', {
        method: 'POST',
        body: formData,
      })

      const data = await res.json()

      if (!res.ok || !data.success) {
        setError(data.error ?? 'Error al subir CSD')
        return
      }

      setSuccess(
        `CSD cargado exitosamente. No. Certificado: ${data.noCertificado}`
      )
      setCsd({
        no_certificado: data.noCertificado,
        valid_from: data.validFrom,
        valid_to: data.validTo,
        is_active: true,
      })

      // Reset form
      setCerFile(null)
      setKeyFile(null)
      setPassword('')
    } catch {
      setError('Error de conexion al subir CSD')
    } finally {
      setUploading(false)
    }
  }

  // Check if CSD expires within 30 days
  const expiresWarning =
    csd?.valid_to &&
    new Date(csd.valid_to).getTime() - Date.now() < 30 * 24 * 60 * 60 * 1000

  return (
    <div className="space-y-6">
      {/* Current CSD status */}
      <div className="rounded-lg border border-gray-200 bg-white p-6">
        <h3 className="mb-4 flex items-center gap-2 text-lg font-semibold text-gray-900">
          <ShieldCheck className="h-5 w-5 text-blue-600" />
          Certificado de Sello Digital (CSD)
        </h3>

        {loading ? (
          <p className="text-sm text-gray-400">Cargando estado del CSD...</p>
        ) : csd ? (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-green-500" />
              <span className="text-sm font-medium text-green-700">
                CSD Activo
              </span>
            </div>
            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div>
                <dt className="text-xs text-gray-500">No. Certificado</dt>
                <dd className="mt-1 font-mono text-sm font-medium">
                  {csd.no_certificado}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-gray-500">Valido desde</dt>
                <dd className="mt-1 text-sm font-medium">
                  {formatDate(csd.valid_from)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-gray-500">Valido hasta</dt>
                <dd className="mt-1 text-sm font-medium">
                  {formatDate(csd.valid_to)}
                </dd>
              </div>
            </dl>

            {expiresWarning && (
              <div className="mt-3 flex items-center gap-2 rounded-md bg-amber-50 px-3 py-2">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                <p className="text-sm text-amber-700">
                  Su CSD vence pronto. Renuevelo antes del{' '}
                  {formatDate(csd.valid_to)}.
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-md bg-amber-50 px-3 py-2">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <p className="text-sm text-amber-700">
              No hay CSD configurado. Suba sus certificados para poder timbrar.
            </p>
          </div>
        )}
      </div>

      {/* Upload form */}
      <div className="rounded-lg border border-gray-200 bg-white p-6">
        <h3 className="mb-4 text-lg font-semibold text-gray-900">
          {csd ? 'Actualizar CSD' : 'Subir CSD'}
        </h3>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">
              Archivo .cer
            </label>
            <input
              type="file"
              accept=".cer"
              onChange={(e) => setCerFile(e.target.files?.[0] ?? null)}
              className="mt-1 block w-full text-sm text-gray-500 file:mr-4 file:rounded-md file:border-0 file:bg-blue-50 file:px-4 file:py-2 file:text-sm file:font-medium file:text-blue-700 hover:file:bg-blue-100"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">
              Archivo .key
            </label>
            <input
              type="file"
              accept=".key"
              onChange={(e) => setKeyFile(e.target.files?.[0] ?? null)}
              className="mt-1 block w-full text-sm text-gray-500 file:mr-4 file:rounded-md file:border-0 file:bg-blue-50 file:px-4 file:py-2 file:text-sm file:font-medium file:text-blue-700 hover:file:bg-blue-100"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">
              Contrasena de la llave privada
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              placeholder="Contrasena del SAT"
            />
          </div>

          {error && (
            <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}

          {success && (
            <div className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-700">
              {success}
            </div>
          )}

          <button
            onClick={handleUpload}
            disabled={uploading || !cerFile || !keyFile || !password}
            className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {uploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            {uploading ? 'Subiendo...' : 'Subir certificados'}
          </button>
        </div>
      </div>
    </div>
  )
}
