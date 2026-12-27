import { apiClient } from '@/lib/api'
import type {
  CreatePaymentOrderResponse,
  PaymentStatusResponse,
  ShippingAddress,
  VerifyPaymentResponse,
} from '@/types/studio'

export const paymentsApi = {
  async createOrder(payload: {
    order_id?: string
    shipping_address?: ShippingAddress
    notes?: string
    idempotency_key?: string
    expected_total_paise?: number
  }): Promise<CreatePaymentOrderResponse> {
    const headers = payload.idempotency_key
      ? { 'Idempotency-Key': payload.idempotency_key }
      : undefined
    const { data } = await apiClient.post<CreatePaymentOrderResponse>(
      '/payments/create-order',
      payload,
      { headers },
    )
    return data
  },

  async verifyPayment(payload: {
    order_id: string
    razorpay_order_id: string
    razorpay_payment_id: string
    razorpay_signature: string
  }): Promise<VerifyPaymentResponse> {
    const { data } = await apiClient.post<VerifyPaymentResponse>('/payments/verify', payload)
    return data
  },

  async recordFailure(payload: {
    order_id: string
    razorpay_order_id: string
    razorpay_payment_id?: string
    error_code?: string
    error_description?: string
    method?: string
  }): Promise<PaymentStatusResponse> {
    const { data } = await apiClient.post<PaymentStatusResponse>(
      '/payments/record-failure',
      payload,
    )
    return data
  },

  async getStatus(orderId: string): Promise<PaymentStatusResponse> {
    const { data } = await apiClient.get<PaymentStatusResponse>(`/payments/status/${orderId}`)
    return data
  },
}
