'use client'

import { useEffect, useRef, useState } from 'react'
import { X, MousePointer2, ZoomIn, Contrast } from 'lucide-react'
import type { App } from 'dwv'

interface DwvViewerProps {
  url: string
  nombre: string
  onClose: () => void
}

const TOOLS = [
  { value: 'Scroll', label: 'Navegar cortes', icon: MousePointer2 },
  { value: 'ZoomAndPan', label: 'Zoom', icon: ZoomIn },
  { value: 'WindowLevel', label: 'Contraste', icon: Contrast },
] as const

type DwvToolName = (typeof TOOLS)[number]['value']

export default function DwvViewer({ url, nombre, onClose }: DwvViewerProps) {
  const divId = useRef(`dwv-layer-${Math.random().toString(36).slice(2, 10)}`).current
  const appRef = useRef<App | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [tool, setTool] = useState<DwvToolName>('Scroll')

  useEffect(() => {
    let cancelled = false

    async function init() {
      const dwv = await import('dwv')
      if (cancelled) return

      const app = new dwv.App()
      appRef.current = app

      const viewConfig = new dwv.ViewConfig(divId)
      const appOptions = new dwv.AppOptions({ '*': [viewConfig] })
      appOptions.tools = {
        Scroll: new dwv.ToolConfig(),
        ZoomAndPan: new dwv.ToolConfig(),
        WindowLevel: new dwv.ToolConfig(),
      }

      app.init(appOptions)

      app.addEventListener('loadend', () => {
        if (!cancelled) setLoading(false)
      })
      app.addEventListener('loaderror', () => {
        if (!cancelled) {
          setLoading(false)
          setErrorMsg('No se pudo cargar el archivo en el visor. Descárgalo para verlo en tu software local.')
        }
      })
      app.addEventListener('error', () => {
        if (!cancelled) {
          setLoading(false)
          setErrorMsg('No se pudo cargar el archivo en el visor. Descárgalo para verlo en tu software local.')
        }
      })

      app.setTool('Scroll')
      app.loadURLs([url])
    }

    init().catch(() => {
      if (!cancelled) {
        setLoading(false)
        setErrorMsg('No se pudo inicializar el visor DICOM.')
      }
    })

    return () => {
      cancelled = true
      appRef.current?.reset()
      appRef.current = null
    }
  }, [url, divId])

  function handleToolChange(next: DwvToolName) {
    setTool(next)
    appRef.current?.setTool(next)
  }

  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col">
      <div className="flex items-center justify-between gap-3 px-4 py-3 bg-gray-900 text-white">
        <p className="text-sm font-medium truncate">{nombre}</p>
        <div className="flex items-center gap-1">
          {TOOLS.map(t => {
            const Icon = t.icon
            return (
              <button
                key={t.value}
                type="button"
                onClick={() => handleToolChange(t.value)}
                className={`p-2 rounded-lg transition-colors ${
                  tool === t.value ? 'bg-brand-500 text-white' : 'text-gray-300 hover:bg-gray-800'
                }`}
                title={t.label}
              >
                <Icon className="w-4 h-4" />
              </button>
            )
          })}
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-gray-300 hover:bg-gray-800 hover:text-white transition-colors ml-2"
            title="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="relative flex-1 min-h-0">
        <div id={divId} className="absolute inset-0" />
        {loading && !errorMsg && (
          <div className="absolute inset-0 flex items-center justify-center text-white text-sm">
            Cargando visor DICOM...
          </div>
        )}
        {errorMsg && (
          <div className="absolute inset-0 flex items-center justify-center px-6">
            <p className="text-center text-sm text-white/90 max-w-sm">{errorMsg}</p>
          </div>
        )}
      </div>

      <div className="px-4 py-2 bg-gray-900 text-xs text-gray-400 text-center">
        Usa el mouse para navegar cortes, hacer zoom o ajustar contraste según la herramienta seleccionada.
      </div>
    </div>
  )
}
