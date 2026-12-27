import { apiClient } from '@/lib/api'
import type {
  CartSummary,
  MaterialCategorySummary,
  Order,
  ShippingAddress,
  TagCustomization,
  TagDesign,
  TagDesignVariant,
  TagShape,
} from '@/types/studio'

export const studioApi = {
  async listCategories(): Promise<MaterialCategorySummary[]> {
    const { data } = await apiClient.get<MaterialCategorySummary[]>('/tag-categories')
    return data
  },

  async listDesigns(params?: {
    product_slug?: string
    colour?: string
    shape?: TagShape
    sort?: 'featured' | 'price_asc' | 'price_desc' | 'name_asc'
  }): Promise<TagDesign[]> {
    const { data } = await apiClient.get<TagDesign[]>('/tag-designs', { params })
    return data
  },

  async getDesign(identifier: string): Promise<TagDesign> {
    const { data } = await apiClient.get<TagDesign>(`/tag-designs/${identifier}`)
    return data
  },

  async createCustomization(payload: {
    pet_id?: string | null
    setup_mode?: 'NOW' | 'LATER' | 'GIFT'
    design_id: string
    qr_tag_id?: string
    tag_label?: string
    shape: TagShape
    colour: string
    finish: string
    pet_name_display: string
    font: string
    decoration: string
    qr_placement?: 'center' | 'bottom' | 'back'
    owner_phone_print?: string | null
    short_message?: string | null
  }): Promise<TagCustomization> {
    const { data } = await apiClient.post<TagCustomization>('/customizations', payload)
    return data
  },

  async fetchArtworkBlob(customizationId: string): Promise<Blob> {
    const { data } = await apiClient.get<Blob>(`/customizations/${customizationId}/artwork`, {
      responseType: 'blob',
    })
    return data
  },

  async getCart(): Promise<CartSummary> {
    const { data } = await apiClient.get<CartSummary>('/cart')
    return data
  },

  async addToCart(customization_id: string, quantity = 1): Promise<CartSummary> {
    const { data } = await apiClient.post<CartSummary>('/cart/items', {
      customization_id,
      quantity,
    })
    return data
  },

  async updateCartItem(itemId: string, quantity: number): Promise<CartSummary> {
    const { data } = await apiClient.patch<CartSummary>(`/cart/items/${itemId}`, { quantity })
    return data
  },

  async removeCartItem(itemId: string): Promise<CartSummary> {
    const { data } = await apiClient.delete<CartSummary>(`/cart/items/${itemId}`)
    return data
  },

  async createOrder(shipping_address: ShippingAddress, notes?: string): Promise<Order> {
    const { data } = await apiClient.post<Order>('/orders', { shipping_address, notes })
    return data
  },

  async listOrders(): Promise<Order[]> {
    const { data } = await apiClient.get<Order[]>('/orders')
    return data
  },

  // Admin Design Management
  async adminListDesigns(): Promise<TagDesign[]> {
    const { data } = await apiClient.get<TagDesign[]>('/admin/tag-designs')
    return data
  },

  async adminCreateDesign(payload: {
    product_id: string
    slug: string
    name: string
    description: string
    base_shape: TagShape
    preview_image_url?: string | null
    template_configuration: Record<string, unknown>
    is_active: boolean
    display_order: number
    variants: Array<{
      colour: string
      colour_hex: string
      finish: string
      shape: TagShape
      additional_price_paise: number
      is_available: boolean
    }>
  }): Promise<TagDesign> {
    const { data } = await apiClient.post<TagDesign>('/admin/tag-designs', payload)
    return data
  },

  async adminUpdateDesign(
    designId: string,
    payload: Partial<{
      name: string
      description: string
      is_active: boolean
      base_shape: TagShape
      display_order: number
    }>,
  ): Promise<TagDesign> {
    const { data } = await apiClient.put<TagDesign>(`/admin/tag-designs/${designId}`, payload)
    return data
  },

  async adminAddVariant(
    designId: string,
    payload: {
      colour: string
      colour_hex: string
      finish: string
      shape: TagShape
      additional_price_paise: number
      is_available: boolean
    },
  ): Promise<TagDesignVariant> {
    const { data } = await apiClient.post<TagDesignVariant>(
      `/admin/tag-designs/${designId}/variants`,
      payload,
    )
    return data
  },
}
