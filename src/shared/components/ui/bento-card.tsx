import { cn } from '@/shared/lib/utils'

interface BentoCardProps {
  title?: string
  subtitle?: string
  className?: string
  children: React.ReactNode
}

export function BentoCard({ title, subtitle, className, children }: BentoCardProps) {
  return (
    <div className={cn(
      'rounded-bento bg-white border border-gray-100 shadow-sm p-6',
      className
    )}>
      {title && (
        <div className="mb-4">
          <h3 className="text-sm font-medium text-gray-500">{title}</h3>
          {subtitle && <p className="text-xs text-gray-400 mt-0.5">{subtitle}</p>}
        </div>
      )}
      {children}
    </div>
  )
}
