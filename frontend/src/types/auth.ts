export type UserRole = 'OWNER' | 'ADMIN' | 'SUPPORT'
export type PreferredContactMethod = 'EMAIL' | 'PHONE' | 'WHATSAPP'

export interface User {
  id: string
  full_name: string
  email: string
  phone: string
  role: UserRole
  email_verified: boolean
  phone_verified: boolean
  is_active: boolean
  profile_photo_url: string | null
  preferred_contact_method: PreferredContactMethod
  created_at: string
  updated_at: string
  last_login_at: string | null
}

export interface AdminUserDetail extends User {
  failed_login_attempts: number
  locked_until: string | null
  terms_accepted_at: string | null
  privacy_accepted_at: string | null
  deleted_at: string | null
}

export interface AuthTokenResponse {
  access_token: string
  token_type: string
  expires_in: number
  csrf_token: string
  user: User
}

export interface PaginatedResponse<T> {
  items: T[]
  total: number
  page: number
  page_size: number
  total_pages: number
}

export interface MessageResponse {
  message: string
}

export interface ApiErrorDetail {
  field: string
  message: string
  type: string
}

export class ApiError extends Error {
  status: number
  code: string
  details: ApiErrorDetail[]
  requestId?: string

  constructor(params: {
    status: number
    code: string
    message: string
    details?: ApiErrorDetail[]
    requestId?: string
  }) {
    super(params.message)
    this.name = 'ApiError'
    this.status = params.status
    this.code = params.code
    this.details = params.details ?? []
    this.requestId = params.requestId
  }
}
