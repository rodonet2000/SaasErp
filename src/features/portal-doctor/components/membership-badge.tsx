import { Award } from 'lucide-react'
import { cn } from '@/shared/lib/utils'
import type { TierMembresia } from '@/shared/types/portal.types'
import { TIER_LABELS, TIER_COLORS } from '@/shared/types/portal.types'

interface MembershipBadgeProps {
  tier: TierMembresia
  size?: 'sm' | 'md' | 'lg'
  showLabel?: boolean
  className?: string
}

export function MembershipBadge({ tier, size = 'md', showLabel = true, className }: MembershipBadgeProps) {
  const colors = TIER_COLORS[tier]
  const sizeClasses = {
    sm: 'text-xs px-2 py-0.5 gap-1',
    md: 'text-sm px-3 py-1 gap-1.5',
    lg: 'text-base px-4 py-1.5 gap-2',
  }
  const iconSizes = { sm: 'h-3 w-3', md: 'h-4 w-4', lg: 'h-5 w-5' }

  return (
    <span className={cn(
      'inline-flex items-center rounded-full border font-semibold',
      sizeClasses[size],
      colors.bg,
      colors.text,
      colors.border,
      className
    )}>
      <Award className={iconSizes[size]} />
      {showLabel && `Membresía ${TIER_LABELS[tier]}`}
    </span>
  )
}
