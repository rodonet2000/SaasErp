'use client'

import { useState } from 'react'
import { usePathname } from 'next/navigation'
import { Sidebar } from './sidebar'
import { TopNav } from './top-nav'
import type { UserRole } from '@/shared/types/database'

interface AppShellProps {
  children: React.ReactNode
  role: UserRole
  user: {
    full_name: string
    role: UserRole
    sucursal_nombre: string
  }
  sucursales: { id: string; nombre: string }[]
  activeSucursalId: string | null
  enabledHrefs?: string[] | null
}

export function AppShell({ children, role, user, sucursales, activeSucursalId, enabledHrefs }: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const pathname = usePathname()

  return (
    <div className="flex h-screen bg-gray-50">
      <Sidebar
        role={role}
        currentPath={pathname}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
        enabledHrefs={enabledHrefs}
      />
      <div className="flex flex-1 flex-col overflow-hidden">
        <TopNav
          user={user}
          sucursales={sucursales}
          activeSucursalId={activeSucursalId}
          onMenuToggle={() => setMobileOpen(prev => !prev)}
        />
        <main className="flex-1 overflow-y-auto p-6">
          {children}
        </main>
      </div>
    </div>
  )
}
