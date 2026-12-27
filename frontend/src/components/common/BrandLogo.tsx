import { PawPrint } from 'lucide-react'
import { cn } from '@/lib/utils'

interface BrandLogoProps {
  className?: string
  showSubtitle?: boolean
  inverted?: boolean
}

export function BrandLogo({ className, showSubtitle = false, inverted = false }: BrandLogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 group', className)}>
      <span
        className={cn(
          'flex h-9 w-9 items-center justify-center rounded-full border-2 transition-transform duration-200 group-hover:-rotate-12',
          inverted
            ? 'border-[#F3EBD8] bg-[#FFD000] text-[#171717]'
            : 'border-[#171717] bg-[#FFD000] text-[#171717] shadow-[2px_2px_0_0_#171717]',
        )}
      >
        <PawPrint className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
      </span>
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            'font-editorial text-2xl uppercase tracking-wide',
            inverted ? 'text-[#F3EBD8]' : 'text-[#171717]',
          )}
        >
          PAWBACK
        </span>
        {showSubtitle && (
          <span
            className={cn(
              'mt-0.5 text-[10px] font-bold uppercase tracking-[0.14em]',
              inverted ? 'text-[#F3EBD8]/75' : 'text-[#164E41]',
            )}
          >
            Smart Pet QR Tags
          </span>
        )}
      </span>
    </span>
  )
}
