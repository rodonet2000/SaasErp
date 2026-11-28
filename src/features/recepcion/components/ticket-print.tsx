'use client'

import { Printer } from 'lucide-react'

interface TicketPrintProps {
  children: React.ReactNode
  sucursalNombre?: string | null
  folio?: string | null
}

// Sucursales que usan impresora de rollo 80 mm con corte automático
const SUCURSALES_AUTOCUT  = (process.env.NEXT_PUBLIC_SUCURSALES_80MM_AUTOCUT ?? '').split(',').filter(Boolean)
// Series que usan impresora de solo texto 80 mm sin corte automático
const SERIES_TEXT_ONLY    = (process.env.NEXT_PUBLIC_SERIES_TEXTO_80MM ?? '').split(',').filter(Boolean)

function parseSerie(folio: string | null | undefined): string {
  if (!folio) return ''
  const m = folio.match(/^([A-Z]+)/)
  return m ? m[1] : ''
}

export function TicketPrint({ children, sucursalNombre, folio }: TicketPrintProps) {
  const serie       = parseSerie(folio)
  const isTextOnly  = SERIES_TEXT_ONLY.includes(serie)
  const isAutocut   = !isTextOnly && SUCURSALES_AUTOCUT.some(
    s => sucursalNombre?.toLowerCase() === s.toLowerCase()
  )
  const is80mm      = isTextOnly || isAutocut

  const contentWidth = is80mm ? '76mm' : '71mm'
  const contentPad   = '3mm 0 3mm 2mm'

  // CSS diferente según tipo de impresora
  const pageCSS = is80mm
    ? isTextOnly
      // Impresora de solo texto: sin margen de corte, sin page-break forzado
      ? `@page { size: 80mm auto; margin: 0mm 2mm; }`
      // Impresora térmica con corte automático: margen inferior para cutter
      : `@page { size: 80mm auto; margin: 0mm 2mm 12mm 2mm; }`
    : `@page { size: 75mm auto; margin: 0mm 2mm; }`

  function handlePrint() {
    if (isTextOnly) {
      const el = document.getElementById('ticket-content')
      const popup = window.open('', '_blank', 'width=320,height=800,scrollbars=0,menubar=0,toolbar=0,status=0')
      if (!popup || !el) { window.print(); return }
      popup.document.write(
        '<!DOCTYPE html><html><head><meta charset="utf-8"><style>' +
        '@page{size:80mm auto;margin:0;}' +
        'html,body{margin:0;padding:0;width:80mm;background:#fff;}' +
        '</style></head><body>' +
        el.outerHTML +
        '</body></html>'
      )
      popup.document.close()
      popup.focus()
      setTimeout(() => { popup.print(); popup.close() }, 250)
      return
    }
    window.print()
  }

  return (
    <>
      <style>{`
        ${pageCSS}

        @media print {
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            background: white !important;
          }

          /* Oculta todo excepto el ticket */
          body * { visibility: hidden !important; }
          #ticket-content,
          #ticket-content * { visibility: visible !important; }

          #ticket-content {
            position: fixed !important;
            top: 0 !important;
            left: 0 !important;
            width: ${contentWidth} !important;
            margin: 0 !important;
            padding: ${contentPad} !important;
          }

          #ticket-content * {
            color: #000 !important;
            background: transparent !important;
            box-shadow: none !important;
          }

          .no-print { display: none !important; }

          ${isAutocut ? `
          /* Salto de página al final para que el driver ejecute el corte automático */
          #ticket-content::after {
            content: '';
            display: block;
            page-break-after: always;
          }
          ` : ''}
        }
      `}</style>

      {/* Botón imprimir — solo pantalla */}
      <div className="no-print flex justify-center mb-4">
        <button
          type="button"
          onClick={handlePrint}
          className="flex items-center gap-2 rounded-lg bg-gray-900 px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-gray-800"
        >
          <Printer className="h-4 w-4" />
          Imprimir Ticket
        </button>
      </div>

      <div id="ticket-wrapper">
        {children}
      </div>
    </>
  )
}
