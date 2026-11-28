import { AutofacturaPortal } from '@/features/autofactura/components/autofactura-portal'
import { APP_NAME } from '@/shared/lib/constants'

export const metadata = {
  title: `Autofacturación — ${APP_NAME}`,
}

export default function AutofacturaPage() {
  return <AutofacturaPortal />
}
