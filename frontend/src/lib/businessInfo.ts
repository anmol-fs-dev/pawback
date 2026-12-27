/**
 * Single source of truth for Pawback business, support, and policy configuration.
 * Keep placeholders clearly marked until the business owner supplies verified real details —
 * never publish fabricated addresses, phone numbers, GSTINs, or SLA promises.
 */
export const BUSINESS_INFO = {
  brandName: 'Pawback',
  legalEntityName: null as string | null, // Owner to confirm legal entity name
  gstNumber: null as string | null, // Owner to confirm if GST-registered
  supportEmail: null as string | null, // Owner to confirm official support email
  supportPhone: null as string | null, // Owner to confirm optional WhatsApp/phone
  supportHours: null as string | null, // Owner to confirm support hours
  businessAddress: null as string | null, // Owner to confirm registered address
  manufacturingLeadTime: '2–4 business days after artwork verification (configured default)',
  transitEstimate: null as string | null, // Owner to confirm pan-India courier transit days
  returnWindowNote: null as string | null, // Owner to confirm cancellation & defect replacement window
}
