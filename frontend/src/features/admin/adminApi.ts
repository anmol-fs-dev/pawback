import { apiClient } from '@/lib/api'
import type {
  AdminAnalytics,
  AdminAuditLog,
  AdminDashboard,
  AdminFoundReportItem,
  AdminOrderItemSummary,
  AdminPetItem,
  AdminQRTagItem,
  Product,
  ProductPayload,
} from '@/types/admin'
import type { PaginatedResponse } from '@/types/auth'
import type { PetStatus } from '@/types/pet'
import type { QRTagStatus } from '@/types/qr'
import type { FoundReportStatus } from '@/types/recovery'

export const productsApi = {
  async listPublic(): Promise<Product[]> {
    const { data } = await apiClient.get<Product[]>('/products')
    return data
  },
}

export const adminApi = {
  async dashboard(): Promise<AdminDashboard> {
    const { data } = await apiClient.get<AdminDashboard>('/admin/dashboard')
    return data
  },

  async analytics(windowDays = 14): Promise<AdminAnalytics> {
    const { data } = await apiClient.get<AdminAnalytics>('/admin/analytics', {
      params: { window_days: windowDays },
    })
    return data
  },

  async listPets(params: {
    search?: string
    status?: PetStatus
    page?: number
    page_size?: number
  }): Promise<PaginatedResponse<AdminPetItem>> {
    const { data } = await apiClient.get<PaginatedResponse<AdminPetItem>>('/admin/pets', { params })
    return data
  },

  async archivePet(petId: string, reason?: string): Promise<void> {
    await apiClient.post(`/admin/pets/${petId}/archive`, { reason })
  },

  async listQrTags(params: {
    search?: string
    status?: QRTagStatus
    page?: number
    page_size?: number
  }): Promise<PaginatedResponse<AdminQRTagItem>> {
    const { data } = await apiClient.get<PaginatedResponse<AdminQRTagItem>>('/admin/qr-tags', {
      params,
    })
    return data
  },

  async revokeQrTag(tagId: string, reason?: string): Promise<void> {
    await apiClient.post(`/admin/qr-tags/${tagId}/revoke`, { reason })
  },

  async listReports(params: {
    status?: FoundReportStatus
    page?: number
    page_size?: number
  }): Promise<PaginatedResponse<AdminFoundReportItem>> {
    const { data } = await apiClient.get<PaginatedResponse<AdminFoundReportItem>>('/admin/reports', {
      params,
    })
    return data
  },

  async moderateReport(reportId: string, status: FoundReportStatus): Promise<void> {
    await apiClient.patch(`/admin/reports/${reportId}`, { status })
  },

  async listProducts(): Promise<Product[]> {
    const { data } = await apiClient.get<Product[]>('/admin/products')
    return data
  },

  async createProduct(payload: ProductPayload): Promise<Product> {
    const { data } = await apiClient.post<Product>('/admin/products', payload)
    return data
  },

  async updateProduct(productId: string, payload: Partial<ProductPayload>): Promise<Product> {
    const { data } = await apiClient.put<Product>(`/admin/products/${productId}`, payload)
    return data
  },

  async deactivateProduct(productId: string): Promise<Product> {
    const { data } = await apiClient.delete<Product>(`/admin/products/${productId}`)
    return data
  },

  async listAuditLogs(page = 1): Promise<PaginatedResponse<AdminAuditLog>> {
    const { data } = await apiClient.get<PaginatedResponse<AdminAuditLog>>('/admin/audit-logs', {
      params: { page, page_size: 30 },
    })
    return data
  },

  async listOrders(params: {
    search?: string
    payment_state?: string
    fulfilment_status?: string
    page?: number
    page_size?: number
  }): Promise<PaginatedResponse<AdminOrderItemSummary>> {
    const { data } = await apiClient.get<PaginatedResponse<AdminOrderItemSummary>>(
      '/admin/orders',
      { params },
    )
    return data
  },

  async updateOrderFulfilment(
    orderId: string,
    payload: { fulfilment_status: string; reason?: string },
  ): Promise<AdminOrderItemSummary> {
    const { data } = await apiClient.patch<AdminOrderItemSummary>(
      `/admin/orders/${orderId}/fulfilment`,
      payload,
    )
    return data
  },
}
