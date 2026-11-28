'use client'

import { useState } from 'react'
import {
  Link2, Trash2, ExternalLink, Loader2, Download,
  FileText, Activity, Image, Box, File, Plus, Upload
} from 'lucide-react'
import { cn } from '@/shared/lib/utils'

interface ArchivoEstudio {
  id: string
  tipo: string
  nombre: string
  url: string
  size_kb: number | null
  created_at: string
  subido_por: string | null
}

interface ArchivosEstudioProps {
  ordenId: string
  archivos: ArchivoEstudio[]
  canUpload?: boolean
}

const TIPO_OPTIONS = [
  { value: 'pdf_reporte',    label: 'PDF Reporte',       icon: FileText, color: 'text-red-500' },
  { value: 'dicom',          label: 'DICOM',             icon: Activity, color: 'text-blue-500' },
  { value: 'imagen',         label: 'Imagen',            icon: Image,    color: 'text-indigo-500' },
  { value: 'modelo_3d',      label: 'Modelo 3D',         icon: Box,      color: 'text-purple-500' },
  { value: 'otro',           label: 'Otro',              icon: File,     color: 'text-gray-400' },
  { value: 'url_wetransfer', label: 'Enlace WeTransfer', icon: Link2,    color: 'text-emerald-500' },
  { value: 'jpg',            label: 'Imagen JPG',        icon: Image,    color: 'text-indigo-400' },
  { value: 'pdf',            label: 'PDF',               icon: FileText, color: 'text-red-400' },
  { value: 'zip_romexis',    label: 'ZIP Romexis',       icon: Box,      color: 'text-purple-400' },
  { value: 'ondemand',       label: 'OnDemand',          icon: Box,      color: 'text-purple-400' },
  { value: 'fotos',          label: 'Fotos',             icon: Image,    color: 'text-indigo-400' },
]

function tipoIcon(tipo: string) {
  const t = TIPO_OPTIONS.find(o => o.value === tipo) ?? TIPO_OPTIONS[4]
  const Icon = t.icon
  return <Icon className={cn('w-5 h-5 shrink-0', t.color)} />
}

function domainOf(url: string) {
  if (!/^https?:\/\//i.test(url)) return 'Archivo en la nube'
  try { return new URL(url).hostname.replace('www.', '') } catch { return url }
}

export function ArchivosEstudio({ ordenId, archivos: initialArchivos, canUpload = true }: ArchivosEstudioProps) {
  const [archivos, setArchivos] = useState<ArchivoEstudio[]>(initialArchivos)
  const [url, setUrl]         = useState('')
  const [nombre, setNombre]   = useState('')
  const [tipoSel, setTipoSel] = useState('pdf_reporte')
  const [file, setFile]       = useState<File | null>(null)
  const [saving, setSaving]   = useState(false)
  const [error, setError]     = useState('')

  const esEnlace = tipoSel === 'url_wetransfer'

  async function handleAdd() {
    if (esEnlace) {
      await handleAddEnlace()
    } else {
      await handleUploadFile()
    }
  }

  async function handleAddEnlace() {
    const trimUrl    = url.trim()
    const trimNombre = nombre.trim()
    if (!trimUrl || !trimNombre) { setError('URL y nombre son requeridos'); return }
    if (!/^https?:\/\//i.test(trimUrl)) { setError('La URL debe comenzar con http:// o https://'); return }

    setSaving(true)
    setError('')
    try {
      const res = await fetch('/api/archivos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orden_id: ordenId, tipo: tipoSel, nombre: trimNombre, url: trimUrl }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error ?? 'Error al guardar'); return }
      setArchivos(prev => [data, ...prev])
      setUrl('')
      setNombre('')
    } finally {
      setSaving(false)
    }
  }

  async function handleUploadFile() {
    if (!file) { setError('Selecciona un archivo'); return }

    setSaving(true)
    setError('')
    try {
      const formData = new FormData()
      formData.append('orden_id', ordenId)
      formData.append('tipo', tipoSel)
      formData.append('nombre', nombre.trim())
      formData.append('file', file)

      const res = await fetch('/api/archivos/upload', { method: 'POST', body: formData })
      const data = await res.json()
      if (!res.ok) { setError(data.error ?? 'Error al subir el archivo'); return }
      setArchivos(prev => [data, ...prev])
      setNombre('')
      setFile(null)
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('¿Eliminar este archivo?')) return
    const res = await fetch(`/api/archivos?id=${id}`, { method: 'DELETE' })
    if (res.ok) setArchivos(prev => prev.filter(a => a.id !== id))
  }

  return (
    <div className="space-y-4">
      {canUpload && (
        <div className="space-y-3">
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-3">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide flex items-center gap-1.5">
              {esEnlace ? <Link2 className="w-3.5 h-3.5" /> : <Upload className="w-3.5 h-3.5" />}
              {esEnlace ? 'Agregar enlace de descarga' : 'Subir archivo'}
            </p>

            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={tipoSel}
                onChange={e => { setTipoSel(e.target.value); setError('') }}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
              >
                {TIPO_OPTIONS.map(t => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>

              {esEnlace ? (
                <input
                  type="url"
                  value={url}
                  onChange={e => setUrl(e.target.value)}
                  placeholder="https://we.tl/... o cualquier enlace de descarga"
                  className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                />
              ) : (
                <input
                  type="file"
                  onChange={e => setFile(e.target.files?.[0] ?? null)}
                  className="flex-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-brand-600 hover:file:bg-brand-100 focus:border-brand-500 focus:outline-none"
                />
              )}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={nombre}
                onChange={e => setNombre(e.target.value)}
                placeholder="Nombre visible para el doctor (ej: Reporte TAC cráneo)"
                className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                onKeyDown={e => e.key === 'Enter' && handleAdd()}
              />
              <button
                type="button"
                onClick={handleAdd}
                disabled={saving}
                className="flex items-center gap-1.5 rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50 shrink-0"
              >
                {saving
                  ? <><Loader2 className="w-4 h-4 animate-spin" /> {esEnlace ? 'Guardando...' : 'Subiendo...'}</>
                  : <><Plus className="w-4 h-4" /> {esEnlace ? 'Agregar' : 'Subir'}</>
                }
              </button>
            </div>

            {error && (
              <p className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-600">{error}</p>
            )}
          </div>
        </div>
      )}

      {archivos.length === 0 ? (
        <div className="text-center py-8">
          <Link2 className="w-8 h-8 text-gray-300 mx-auto mb-2" />
          <p className="text-sm text-gray-500">
            {canUpload
              ? 'Agrega un enlace o sube un archivo para que el doctor lo consulte'
              : 'No hay archivos disponibles aún'}
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {archivos.map(archivo => (
            <li key={archivo.id} className="flex items-center gap-3 p-3 rounded-lg border border-gray-200 hover:bg-gray-50 group">
              {tipoIcon(archivo.tipo)}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-900 truncate">{archivo.nombre}</p>
                <p className="text-xs text-gray-400 truncate">{domainOf(archivo.url)}</p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <a
                  href={archivo.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-1.5 rounded-lg text-gray-400 hover:text-brand-500 hover:bg-brand-50 transition-colors"
                  title="Abrir"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
                {!/^https?:\/\//i.test(archivo.url) && (
                  <a
                    href={`${archivo.url}?dl=1`}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-brand-500 hover:bg-brand-50 transition-colors"
                    title="Descargar"
                  >
                    <Download className="w-4 h-4" />
                  </a>
                )}
                {canUpload && (
                  <button
                    type="button"
                    onClick={() => handleDelete(archivo.id)}
                    className="p-1.5 rounded-lg text-gray-300 hover:text-red-500 hover:bg-red-50 transition-colors opacity-0 group-hover:opacity-100"
                    title="Eliminar enlace"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
