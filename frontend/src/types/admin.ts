import type { PetSpecies, PetStatus } from '@/types/pet'
import type { QRTagStatus } from '@/types/qr'
import type { FoundReportStatus } from '@/types/recovery'

export interface Product {
  id: string
  slug: string
  name: string
  description: string
  material: string
  price_paise: number
  image_url: string | null
  dimensions: string | null
  manufacturing_info: string | null
  stock_quantity: number
  is_active: boolean
  display_order: number
  created_at: string
  updated_at: string
}

export interface ProductPayload {
  slug: string
  name: string
  description: string
  material: string
  price_paise: number
  dimensions?: string | null
  manufacturing_info?: string | null
  stock_quantity: number
  is_active: boolean
  display_order: number
}

export interface AdminAuditLog {
  id: string
  actor_user_id: string | null
  action: string
  entity_type: string
  entity_id: string | null
  details: Record<string, unknown>
  ip_address: string | null
  created_at: string
}

export interface AdminDashboard {
  total_users: number
  active_users: number
  total_pets: number
  active_pets: number
  missing_pets: number
  recovered_pets: number
  archived_pets: number
  active_qr_tags: number
  inactive_or_revoked_qr_tags: number
  total_scans: number
  total_contact_clicks: number
  total_found_reports: number
  open_found_reports: number
  active_products: number
  recent_audit_logs: AdminAuditLog[]
}

export interface AdminPetItem {
  id: string
  name: string
  species: PetSpecies
  breed: string | null
  status: PetStatus
  owner_id: string
  owner_name: string
  owner_email: string
  active_qr_count: number
  created_at: string
}

export interface AdminQRTagItem {
  id: string
  pet_id: string
  pet_name: string
  owner_email: string
  masked_token: string
  label: string | null
  status: QRTagStatus
  created_at: string
  revoked_at: string | null
}

export interface AdminFoundReportItem {
  id: string
  pet_id: string
  pet_name: string
  owner_email: string
  finder_name: string
  finder_phone: string
  finder_email: string | null
  message: string
  location_description: string | null
  latitude: number | null
  longitude: number | null
  location_consent: boolean
  status: FoundReportStatus
  created_at: string
}

export interface DailyMetricPoint {
  date: string
  count: number
}

export interface AdminAnalytics {
  window_days: number
  registrations_by_day: DailyMetricPoint[]
  scans_by_day: DailyMetricPoint[]
  found_reports_by_day: DailyMetricPoint[]
  total_scans: number
  call_clicks: number
  whatsapp_clicks: number
  found_form_opens: number
  total_found_reports: number
  missing_or_recovered_cases: number
  recovered_cases: number
  recovery_rate_percent: number | null
  contact_click_rate_percent: number | null
  data_note: string
}

export interface AdminOrderPaymentAttempt {
  id: string
  razorpay_order_id: string
  razorpay_payment_id: string | null
  amount_paise: number
  currency: string
  status: string
  signature_verified: boolean
  method: string | null
  failure_code: string | null
  failure_reason: string | null
  captured_at: string | null
  created_at: string
}

export interface AdminOrderItemRead {
  id: string
  product_id: string
  customization_id: string | null
  pet_id: string
  qr_tag_id: string
  quantity: number
  unit_price_paise: number
  total_price_paise: number
  manufacturing_configuration_snapshot: {
    product_name?: string
    product_material?: string
    design_name?: string
    pet_name_registered?: string
    qr_token_masked?: string
    customization?: {
      shape?: string
      colour?: string
      finish?: string
      pet_name_display?: string
      font?: string
      decoration?: string
    }
  }
}

export interface AdminOrderItemSummary {
  id: string
  order_number: string
  owner_id: string
  owner_name: string
  owner_email: string
  subtotal_paise: number
  shipping_paise: number
  tax_paise: number
  total_paise: number
  currency: string
  status: string
  payment_status: string
  payment_state: string
  fulfilment_status: string
  razorpay_order_id: string | null
  razorpay_payment_id: string | null
  paid_at: string | null
  shipping_address_snapshot: {
    full_name?: string
    phone?: string
    address_line1?: string
    address_line2?: string
    city?: string
    state?: string
    postal_code?: string
    country?: string
  }
  notes: string | null
  items: AdminOrderItemRead[]
  payments: AdminOrderPaymentAttempt[]
  created_at: string
  updated_at: string
}

export function formatINR(pricePaise: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: pricePaise % 100 === 0 ? 0 : 2,
  }).format(pricePaise / 100)
}
