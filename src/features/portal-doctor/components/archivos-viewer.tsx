'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import {
  FileText, Image as ImageIcon, Box, ExternalLink, Download, X, ScanEye,
} from 'lucide-react'
const DwvViewer = dynamic(() => import('./dwv-viewer'), { ssr: false })

interface ArchivoViewerItem {
  id: string
  tipo: string
  nombre: string
  url: string
  mime_type?: string | null
}

interface ArchivosViewerProps {
  archivos: ArchivoViewerItem[]
}

const TIPOS_IMAGEN = ['jpg', 'imagen', 'fotos']
const TIPOS_PDF = ['pdf', 'pdf_reporte']
const TIPOS_DICOM = ['dicom', 'zip_romexis', 'ondemand', 'modelo_3d']

function esImagen(a: ArchivoViewerItem) {
  return TIPOS_IMAGEN.includes(a.tipo) || !!a.mime_type?.startsWith('image/')
}
function esPdf(a: ArchivoViewerItem) {
  return TIPOS_PDF.includes(a.tipo)
}
function esDicom(a: ArchivoViewerItem) {
  return TIPOS_DICOM.includes(a.tipo)
}
function esEnlaceExterno(a: ArchivoViewerItem) {
  return a.tipo === 'url_wetransfer' || (!esImagen(a) && !esPdf(a) && !esDicom(a) && /^https?:\/\//i.test(a.url))
}

export function ArchivosViewer({ archivos }: ArchivosViewerProps) {
  const [lightbox, setLightbox] = useState<ArchivoViewerItem | null>(null)
  const [dwvArchivo, setDwvArchivo] = useState<ArchivoViewerItem | null>(null)

  const imagenes = archivos.filter(esImagen)
  const pdfs = archivos.filter(a => esPdf(a) && !esImagen(a))
  const dicoms = archivos.filter(a => esDicom(a) && !esImagen(a) && !esPdf(a))
  const enlaces = archivos.filter(a => esEnlaceExterno(a) && !esImagen(a) && !esPdf(a) && !esDicom(a))

  if (archivos.length === 0) return null

  return (
    <div className="space-y-4">
      {imagenes.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Imágenes</p>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {imagenes.map(archivo => (
              <button
                key={archivo.id}
                type="button"
                onClick={() => setLightbox(archivo)}
                className="relative aspect-square rounded-lg overflow-hidden border border-gray-200 hover:ring-2 hover:ring-brand-400 transition-all group"
                title={archivo.nombre}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={archivo.url} alt={archivo.nombre} className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors" />
              </button>
            ))}
          </div>
        </div>
      )}

      {pdfs.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Reportes PDF</p>
          <ul className="space-y-2">
            {pdfs.map(archivo => (
              <li key={archivo.id} className="flex items-center gap-3 p-3 rounded-lg border border-gray-200 hover:bg-gray-50">
                <FileText className="w-5 h-5 text-red-500 shrink-0" />
                <p className="flex-1 min-w-0 text-sm font-medium text-gray-900 truncate">{archivo.nombre}</p>
                <a
                  href={archivo.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-1.5 rounded-lg text-gray-400 hover:text-brand-500 hover:bg-brand-50 transition-colors"
                  title="Ver PDF"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
                <a
                  href={`${archivo.url}?dl=1`}
                  className="p-1.5 rounded-lg text-gray-400 hover:text-brand-500 hover:bg-brand-50 transition-colors"
                  title="Descargar"
                >
                  <Download className="w-4 h-4" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      {dicoms.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Estudios DICOM / 3D</p>
          <ul className="space-y-2">
            {dicoms.map(archivo => (
              <li key={archivo.id} className="flex items-center gap-3 p-3 rounded-lg border border-gray-200 hover:bg-gray-50">
                <Box className="w-5 h-5 text-purple-500 shrink-0" />
                <p className="flex-1 min-w-0 text-sm font-medium text-gray-900 truncate">{archivo.nombre}</p>
                <button
                  type="button"
                  onClick={() => setDwvArchivo(archivo)}
                  className="flex items-center gap-1.5 rounded-lg bg-brand-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-600 transition-colors shrink-0"
                >
                  <ScanEye className="w-3.5 h-3.5" /> Abrir en visor DICOM
                </button>
                <a
                  href={`${archivo.url}?dl=1`}
                  className="p-1.5 rounded-lg text-gray-400 hover:text-brand-500 hover:bg-brand-50 transition-colors"
                  title="Descargar"
                >
                  <Download className="w-4 h-4" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      {enlaces.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Enlaces externos</p>
          <ul className="space-y-2">
            {enlaces.map(archivo => (
              <li key={archivo.id}>
                <a
                  href={archivo.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 p-3 rounded-lg border border-gray-200 hover:border-brand-300 hover:bg-brand-50 transition-colors group"
                >
                  <ImageIcon className="w-5 h-5 text-gray-400 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">{archivo.nombre}</p>
                    <p className="text-xs text-gray-400 truncate">{archivo.url}</p>
                  </div>
                  <ExternalLink className="w-4 h-4 text-gray-400 group-hover:text-brand-500 shrink-0 transition-colors" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      {lightbox && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <button
            type="button"
            onClick={() => setLightbox(null)}
            className="absolute top-4 right-4 p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors"
            title="Cerrar"
          >
            <X className="w-6 h-6" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightbox.url}
            alt={lightbox.nombre}
            className="max-w-full max-h-full object-contain rounded-lg"
            onClick={e => e.stopPropagation()}
          />
        </div>
      )}

      {dwvArchivo && (
        <DwvViewer
          url={dwvArchivo.url}
          nombre={dwvArchivo.nombre}
          onClose={() => setDwvArchivo(null)}
        />
      )}
    </div>
  )
}
