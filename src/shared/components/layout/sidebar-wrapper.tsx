'use client'

import { usePathname } from 'next/navigation'
import { Sidebar } from '@/shared/components/layout/sidebar'
import type { UserRole } from '@/shared/types/database'

interface SidebarWrapperProps {
  role: UserRole
  mobileOpen: boolean
  onMobileClose: () => void
}

export function SidebarWrapper({ role, mobileOpen, onMobileClose }: SidebarWrapperProps) {
  const pathname = usePathname()
  return (
    <Sidebar
      role={role}
      currentPath={pathname}
      mobileOpen={mobileOpen}
      onMobileClose={onMobileClose}
    />
  )
}
