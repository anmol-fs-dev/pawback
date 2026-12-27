import type { FulfilmentStatus, PaymentState } from '@/types/studio'

export type BadgeTone = 'default' | 'success' | 'warning' | 'danger' | 'neutral'

export const PAYMENT_STATE_META: Record<PaymentState, { label: string; variant: BadgeTone }> = {
  pending: { label: 'Payment Pending', variant: 'warning' },
  authorized: { label: 'Authorized (Awaiting Capture)', variant: 'warning' },
  captured: { label: 'Paid & Captured', variant: 'success' },
  failed: { label: 'Payment Failed', variant: 'danger' },
  refunded: { label: 'Refunded', variant: 'neutral' },
}

export const FULFILMENT_STATUS_META: Record<
  FulfilmentStatus,
  { label: string; variant: BadgeTone }
> = {
  awaiting_payment: { label: 'Awaiting Payment', variant: 'neutral' },
  production_queue: { label: 'Production Queue', variant: 'default' },
  in_production: { label: 'In Production', variant: 'default' },
  quality_check: { label: 'Quality Check', variant: 'default' },
  ready_to_dispatch: { label: 'Ready to Dispatch', variant: 'default' },
  dispatched: { label: 'Dispatched', variant: 'success' },
  delivered: { label: 'Delivered', variant: 'success' },
  cancelled: { label: 'Cancelled', variant: 'danger' },
}

export function getPaymentStateMeta(state?: string): { label: string; variant: BadgeTone } {
  if (state && state in PAYMENT_STATE_META) {
    return PAYMENT_STATE_META[state as PaymentState]
  }
  return PAYMENT_STATE_META.pending
}

export function getFulfilmentMeta(status?: string): { label: string; variant: BadgeTone } {
  if (status && status in FULFILMENT_STATUS_META) {
    return FULFILMENT_STATUS_META[status as FulfilmentStatus]
  }
  return FULFILMENT_STATUS_META.awaiting_payment
}
