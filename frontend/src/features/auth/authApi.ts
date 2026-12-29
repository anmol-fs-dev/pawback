import { apiClient } from '@/lib/api'
import type {
  AdminUserDetail,
  AuthTokenResponse,
  EmergencyContactMethod,
  MessageResponse,
  PaginatedResponse,
  PreferredContactMethod,
  PreferredLanguage,
  User,
  UserRole,
} from '@/types/auth'

export interface RegisterPayload {
  full_name: string
  email: string
  phone: string
  password: string
  confirm_password: string
  accepted_terms: boolean
}

export interface LoginPayload {
  email: string
  password: string
}

export interface UpdateProfilePayload {
  full_name?: string
  email?: string
  phone?: string
  city?: string | null
  state?: string | null
  preferred_language?: PreferredLanguage
  preferred_contact_method?: PreferredContactMethod
  notify_health_reminders?: boolean
  notify_recovery_alerts?: boolean
  marketing_opt_in?: boolean
  emergency_contact_method?: EmergencyContactMethod | null
}

export const authApi = {
  async register(payload: RegisterPayload): Promise<AuthTokenResponse> {
    const { data } = await apiClient.post<AuthTokenResponse>('/auth/register', payload)
    return data
  },

  async login(payload: LoginPayload): Promise<AuthTokenResponse> {
    const { data } = await apiClient.post<AuthTokenResponse>('/auth/login', payload)
    return data
  },

  async logout(): Promise<MessageResponse> {
    const { data } = await apiClient.post<MessageResponse>('/auth/logout')
    return data
  },

  async me(): Promise<User> {
    const { data } = await apiClient.get<User>('/auth/me')
    return data
  },

  async forgotPassword(email: string): Promise<MessageResponse> {
    const { data } = await apiClient.post<MessageResponse>('/auth/forgot-password', { email })
    return data
  },

  async resetPassword(payload: {
    token: string
    new_password: string
    confirm_password: string
  }): Promise<MessageResponse> {
    const { data } = await apiClient.post<MessageResponse>('/auth/reset-password', payload)
    return data
  },

  async verifyEmail(token: string): Promise<User> {
    const { data } = await apiClient.post<User>('/auth/verify-email', { token })
    return data
  },

  async resendVerification(): Promise<MessageResponse> {
    const { data } = await apiClient.post<MessageResponse>('/auth/resend-verification')
    return data
  },

  async updateProfile(payload: UpdateProfilePayload): Promise<User> {
    const { data } = await apiClient.put<User>('/users/me', payload)
    return data
  },

  async deleteAccount(): Promise<MessageResponse> {
    const { data } = await apiClient.delete<MessageResponse>('/users/me')
    return data
  },
}

export const adminUsersApi = {
  async list(params: {
    search?: string
    role?: UserRole
    is_active?: boolean
    page?: number
    page_size?: number
  }): Promise<PaginatedResponse<AdminUserDetail>> {
    const { data } = await apiClient.get<PaginatedResponse<AdminUserDetail>>('/admin/users', {
      params,
    })
    return data
  },

  async updateStatus(
    userId: string,
    payload: { is_active: boolean; reason?: string },
  ): Promise<AdminUserDetail> {
    const { data } = await apiClient.patch<AdminUserDetail>(
      `/admin/users/${userId}/status`,
      payload,
    )
    return data
  },
}
