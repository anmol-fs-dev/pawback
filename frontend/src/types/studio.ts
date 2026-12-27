export type TagShape = 'ROUND' | 'BONE' | 'SHIELD' | 'PAW' | 'HEXAGON' | 'MILITARY'
export type CustomizationStatus = 'DRAFT' | 'IN_CART' | 'ORDERED'

export interface TagColourOption {
  name: string
  hex: string
}

export interface TemplateConfiguration {
  dimensions_mm?: string
  bleed_mm?: number
  max_name_length?: number
  supports_phone?: boolean
  supports_message?: boolean
  max_message_length?: number
  fonts?: string[]
  decorations?: string[]
  qr_placement?: string
  qr_placements?: Array<'center' | 'bottom' | 'back'>
  supports_two_sided?: boolean
  colours?: TagColourOption[]
  finishes?: string[]
  shapes?: TagShape[]
}

export interface TagDesignVariant {
  id: string
  design_id: string
  colour: string
  colour_hex: string
  finish: string
  shape: TagShape
  additional_price_paise: number
  is_available: boolean
}

export interface TagDesign {
  id: string
  product_id: string
  product_slug: string
  product_name: string
  product_material: string
  base_price_paise: number
  starting_price_paise: number
  slug: string
  name: string
  description: string
  base_shape: TagShape
  preview_image_url: string | null
  template_configuration: TemplateConfiguration
  is_active: boolean
  display_order: number
  manufacturing_info: string | null
  dimensions: string | null
  stock_quantity: number
  variants: TagDesignVariant[]
  created_at: string
  updated_at: string
}

export interface MaterialCategorySummary {
  product_id: string
  slug: string
  name: string
  material: string
  description: string
  image_url: string | null
  dimensions: string | null
  manufacturing_info: string | null
  stock_quantity: number
  starting_price_paise: number
  design_count: number
  available_finishes: string[]
  available_shapes: TagShape[]
}

export type SetupMode = 'NOW' | 'LATER' | 'GIFT'

export interface TagCustomization {
  id: string
  pet_id: string | null
  pet_name: string | null
  setup_mode?: SetupMode
  qr_tag_id: string
  qr_serial_number?: string
  qr_public_token: string
  qr_public_url: string
  design_id: string
  design_name: string
  product_id: string
  product_name: string
  product_material: string
  variant_id: string | null
  customization_data: {
    shape: TagShape
    colour: string
    colour_hex: string
    finish: string
    pet_name_display: string
    font: string
    decoration: string
    qr_placement?: 'center' | 'bottom' | 'back'
    owner_phone_print?: string | null
    short_message?: string | null
    dimensions_mm?: string
  }
  unit_price_paise: number
  preview_url: string | null
  artwork_url: string | null
  status: CustomizationStatus
  created_at: string
  updated_at: string
}

export interface CartItem {
  id: string
  quantity: number
  line_total_paise: number
  customization: TagCustomization
}

export interface CartSummary {
  items: CartItem[]
  item_count: number
  subtotal_paise: number
  shipping_paise: number
  free_shipping_threshold_paise: number
  tax_paise: number
  total_paise: number
  currency: string
  manufacturing_lead_time_text: string
}

export interface ShippingAddress {
  full_name: string
  phone: string
  address_line1: string
  address_line2?: string
  city: string
  state: string
  postal_code: string
  country: string
}

export interface OrderItem {
  id: string
  product_id: string
  design_id: string | null
  customization_id: string | null
  pet_id: string | null
  qr_tag_id: string
  setup_mode?: SetupMode
  quantity: number
  unit_price_paise: number
  total_price_paise: number
  manufacturing_configuration_snapshot: {
    product_name?: string
    product_material?: string
    design_name?: string
    setup_mode?: SetupMode
    serial_number?: string
    pet_name_registered?: string | null
    qr_token_masked?: string
    qr_public_url?: string
    customization?: TagCustomization['customization_data']
    artwork_url?: string
    manufacturing_lead_time_text?: string
  }
}

export type PaymentState = 'pending' | 'authorized' | 'captured' | 'failed' | 'refunded'
export type FulfilmentStatus =
  | 'awaiting_payment'
  | 'production_queue'
  | 'in_production'
  | 'quality_check'
  | 'ready_to_dispatch'
  | 'dispatched'
  | 'delivered'
  | 'cancelled'

export interface Order {
  id: string
  order_number: string
  subtotal_paise: number
  shipping_paise: number
  tax_paise: number
  total_paise: number
  currency: string
  status: string
  payment_status: string
  payment_state: PaymentState
  fulfilment_status: FulfilmentStatus
  razorpay_order_id?: string | null
  razorpay_payment_id?: string | null
  paid_at?: string | null
  shipping_address_snapshot: ShippingAddress
  notes: string | null
  items: OrderItem[]
  created_at: string
}

export interface CreatePaymentOrderResponse {
  order_id: string
  order_number: string
  razorpay_order_id: string
  razorpay_key_id: string
  amount_paise: number
  currency: string
  mode: 'test'
  payment_state: PaymentState
  fulfilment_status: FulfilmentStatus
  prefill_name: string
  prefill_email: string
  prefill_contact: string
}

export interface PaymentStatusResponse {
  order_id: string
  order_number: string
  subtotal_paise: number
  shipping_paise: number
  tax_paise: number
  total_paise: number
  currency: string
  status: string
  payment_status: string
  payment_state: PaymentState
  fulfilment_status: FulfilmentStatus
  razorpay_order_id: string | null
  razorpay_payment_id: string | null
  paid_at: string | null
  verified_captured: boolean
  can_retry: boolean
  message: string
  shipping_address_snapshot: ShippingAddress
  notes: string | null
  items: OrderItem[]
  created_at: string
  updated_at: string
}

export interface VerifyPaymentResponse {
  verified: boolean
  captured: boolean
  order: PaymentStatusResponse
}
