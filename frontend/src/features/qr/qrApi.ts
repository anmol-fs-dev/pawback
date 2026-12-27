import { apiClient } from '@/lib/api'
import type { PublicPetLookupResponse, QRTag } from '@/types/qr'

export const qrApi = {
  async listForPet(petId: string): Promise<QRTag[]> {
    const { data } = await apiClient.get<QRTag[]>(`/pets/${petId}/qr-tags`)
    return data
  },

  async createForPet(petId: string, label?: string): Promise<QRTag> {
    const { data } = await apiClient.post<QRTag>(`/pets/${petId}/qr-tags`, {
      label: label?.trim() || undefined,
    })
    return data
  },

  async fetchBlob(tagId: string, kind: 'png' | 'svg' | 'artwork'): Promise<Blob> {
    const url =
      kind === 'artwork' ? `/qr-tags/${tagId}/artwork` : `/qr-tags/${tagId}/download?format=${kind}`
    const { data } = await apiClient.get<Blob>(url, { responseType: 'blob' })
    return data
  },

  async deactivate(tagId: string): Promise<QRTag> {
    const { data } = await apiClient.post<QRTag>(`/qr-tags/${tagId}/deactivate`)
    return data
  },

  async replace(tagId: string, payload?: { label?: string; activate_immediately?: boolean }): Promise<QRTag> {
    const { data } = await apiClient.post<QRTag>(`/qr-tags/${tagId}/replace`, payload ?? {})
    return data
  },

  async lookupPublic(token: string): Promise<PublicPetLookupResponse> {
    const { data } = await apiClient.get<PublicPetLookupResponse>(`/public/pets/${token}`)
    return data
  },
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
}
