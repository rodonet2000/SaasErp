import { AlertCircle, AlertTriangle } from 'lucide-react'
import type { TimbresStatus } from '@/shared/lib/db/timbres'

interface TimbresAlertProps {
  timbres: TimbresStatus | null
}

// Banner informativo para personal de recepción/dirección — no bloquea nada
// por sí mismo, el bloqueo real ocurre en el servidor (rutas de timbrado).
// Se muestra en las páginas de facturación para avisar antes de intentar.
export function TimbresAlert({ timbres }: TimbresAlertProps) {
  if (!timbres) return null

  if (timbres.disponibles <= 0) {
    return (
      <div className="mb-6 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
        <div>
          <p className="text-sm font-semibold text-red-800">Sin timbres disponibles</p>
          <p className="mt-1 text-sm text-red-700">
            No es posible timbrar facturas en ninguna serie. Contacta a dirección para recargar el paquete de timbres CFDI.
          </p>
        </div>
      </div>
    )
  }

  if (timbres.disponibles <= timbres.alertaUmbral) {
    return (
      <div className="mb-6 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
        <div>
          <p className="text-sm font-semibold text-amber-800">Timbres bajos</p>
          <p className="mt-1 text-sm text-amber-700">
            Quedan {timbres.disponibles.toLocaleString('es-MX')} timbres CFDI disponibles. Avisa a dirección para recargar pronto.
          </p>
        </div>
      </div>
    )
  }

  return null
}
