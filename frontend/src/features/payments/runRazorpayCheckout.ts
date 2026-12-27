import { loadRazorpayCheckout } from '@/features/payments/loadRazorpay'
import { paymentsApi } from '@/features/payments/paymentsApi'
import { ApiError } from '@/types/auth'
import type { CreatePaymentOrderResponse, VerifyPaymentResponse } from '@/types/studio'

export interface CheckoutCallbacks {
  onOrderCreated?: (order: CreatePaymentOrderResponse) => void
  onVerifying?: () => void
  onVerified: (result: VerifyPaymentResponse) => void
  onDismissed: (order: CreatePaymentOrderResponse) => void
  onFailed: (message: string, order: CreatePaymentOrderResponse) => void
}

/**
 * Loads Razorpay Standard Checkout (Test Mode) on demand, opens the modal,
 * and strictly defers order confirmation until FastAPI verifies HMAC signature
 * and confirms capture status server-side.
 */
export async function launchRazorpayCheckout(
  orderResp: CreatePaymentOrderResponse,
  callbacks: CheckoutCallbacks,
): Promise<void> {
  callbacks.onOrderCreated?.(orderResp)

  const loaded = await loadRazorpayCheckout()
  if (!loaded || !window.Razorpay) {
    callbacks.onFailed(
      'Could not load Razorpay Checkout. Please check your connection and try again.',
      orderResp,
    )
    return
  }

  let settled = false

  const rzp = new window.Razorpay({
    key: orderResp.razorpay_key_id,
    amount: orderResp.amount_paise,
    currency: orderResp.currency,
    name: 'Pawback',
    description: `Custom Pet QR Tag Order (${orderResp.order_number}) — Test Mode`,
    order_id: orderResp.razorpay_order_id,
    prefill: {
      name: orderResp.prefill_name,
      email: orderResp.prefill_email,
      contact: orderResp.prefill_contact,
    },
    theme: {
      color: '#164E41',
    },
    modal: {
      confirm_close: true,
      ondismiss: () => {
        if (!settled) {
          callbacks.onDismissed(orderResp)
        }
      },
    },
    handler: (response) => {
      settled = true
      callbacks.onVerifying?.()
      void (async () => {
        try {
          const verified = await paymentsApi.verifyPayment({
            order_id: orderResp.order_id,
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature,
          })
          callbacks.onVerified(verified)
        } catch (err) {
          const msg =
            err instanceof ApiError
              ? err.message
              : 'We could not confirm your payment yet. You can check your order status or retry.'
          callbacks.onFailed(msg, orderResp)
        }
      })()
    },
  })

  rzp.on('payment.failed', (resp) => {
    settled = true
    const friendly =
      resp?.error?.description ||
      'Payment could not be completed. No duplicate order was created — you can retry safely.'
    // Persist failed attempt server-side for audit trail even when webhooks are not configured.
    void paymentsApi
      .recordFailure({
        order_id: orderResp.order_id,
        razorpay_order_id: resp?.error?.metadata?.order_id || orderResp.razorpay_order_id,
        razorpay_payment_id: resp?.error?.metadata?.payment_id,
        error_code: resp?.error?.code,
        error_description: resp?.error?.description,
      })
      .catch(() => undefined)
    callbacks.onFailed(friendly, orderResp)
  })

  rzp.open()
}
