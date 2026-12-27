import { AlertCircle, Inbox, Loader2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui'

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div
      className="flex min-h-[220px] flex-col items-center justify-center gap-3 text-[#524E45]"
      role="status"
      aria-live="polite"
    >
      <Loader2 className="h-8 w-8 animate-spin text-[#164E41]" aria-hidden="true" />
      <p className="text-sm font-bold uppercase tracking-wider">{label}</p>
    </div>
  )
}

export function ErrorState({
  title = 'Unable to load data',
  message = 'Something went wrong while contacting the server.',
  onRetry,
}: {
  title?: string
  message?: string
  onRetry?: () => void
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-3xl border-2 border-[#C91C18] bg-[#FCE5E4] p-8 text-center"
    >
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#171717] bg-[#C91C18] text-[#F3EBD8]">
        <AlertCircle className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="text-base font-extrabold text-[#171717]">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-[#524E45]">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Try again
        </Button>
      )}
    </div>
  )
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: React.ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-[#171717]/40 bg-[#FFFDF7] p-10 text-center">
      <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#171717] bg-[#FFD000] text-[#171717]">
        <Inbox className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="text-lg font-extrabold text-[#171717]">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-[#524E45]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
