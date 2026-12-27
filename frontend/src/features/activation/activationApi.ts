import { apiClient } from '@/lib/api'
import type {
  ActivateTagResponse,
  ActivationPetInput,
  AdminQRInventoryItem,
  ClaimVerifyResponse,
  OwnerTagSummary,
  PaginatedResult,
  QRInventoryStatus,
  QRSalesChannel,
  RetailBatchRead,
} from '@/types/activation'
import type { QRTagStatus } from '@/types/qr'

export const activationApi = {
  async verifyClaimCode(payload: {
    public_token?: string
    serial_number?: string
    claim_code: string
  }): Promise<ClaimVerifyResponse> {
    const { data } = await apiClient.post<ClaimVerifyResponse>('/activation/verify', payload)
    return data
  },

  async claimTag(payload: {
    claim_session_token: string
    existing_pet_id?: string
    new_pet?: ActivationPetInput
    label?: string
  }): Promise<ActivateTagResponse> {
    const { data } = await apiClient.post<ActivateTagResponse>('/activation/claim', payload)
    return data
  },

  async listMyTags(): Promise<OwnerTagSummary[]> {
    const { data } = await apiClient.get<OwnerTagSummary[]>('/my-tags')
    return data
  },

  async adminListInventory(params?: {
    search?: string
    status?: QRTagStatus | ''
    inventory_status?: QRInventoryStatus | ''
    sales_channel?: QRSalesChannel | ''
    batch_id?: string
    page?: number
    page_size?: number
  }): Promise<PaginatedResult<AdminQRInventoryItem>> {
    const cleaned: Record<string, string | number> = {}
    if (params?.search) cleaned.search = params.search
    if (params?.status) cleaned.status = params.status
    if (params?.inventory_status) cleaned.inventory_status = params.inventory_status
    if (params?.sales_channel) cleaned.sales_channel = params.sales_channel
    if (params?.batch_id) cleaned.batch_id = params.batch_id
    if (params?.page) cleaned.page = params.page
    if (params?.page_size) cleaned.page_size = params.page_size
    const { data } = await apiClient.get<PaginatedResult<AdminQRInventoryItem>>(
      '/admin/qr-inventory',
      { params: cleaned },
    )
    return data
  },

  async adminUpdateTagState(
    tagId: string,
    payload: {
      status?: QRTagStatus
      inventory_status?: QRInventoryStatus
      reason?: string
    },
  ): Promise<AdminQRInventoryItem> {
    const { data } = await apiClient.patch<AdminQRInventoryItem>(
      `/admin/qr-inventory/${tagId}`,
      payload,
    )
    return data
  },

  async adminListBatches(): Promise<RetailBatchRead[]> {
    const { data } = await apiClient.get<RetailBatchRead[]>('/admin/retail-batches')
    return data
  },

  async adminGenerateBatchZip(payload: {
    batch_name: string
    product_id: string
    design_id?: string | null
    quantity: number
    sales_channel: 'RETAIL' | 'PARTNER'
    allocated_partner?: string
    internal_notes?: string
  }): Promise<{ blob: Blob; filename: string }> {
    const resp = await apiClient.post<Blob>('/admin/retail-batches/generate', payload, {
      responseType: 'blob',
    })
    const disposition = String(resp.headers['content-disposition'] ?? '')
    const match = /filename="?([^";]+)"?/i.exec(disposition)
    return {
      blob: resp.data,
      filename: match?.[1] ?? 'pawback-retail-batch.zip',
    }
  },

  async adminAllocateBatch(
    batchId: string,
    payload: { allocated_partner: string; internal_notes?: string },
  ): Promise<RetailBatchRead> {
    const { data } = await apiClient.post<RetailBatchRead>(
      `/admin/retail-batches/${batchId}/allocate`,
      payload,
    )
    return data
  },
}
