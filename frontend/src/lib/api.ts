import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { API_BASE_URL } from '@/lib/env'
import { ApiError, type AuthTokenResponse } from '@/types/auth'

// Access token is intentionally kept only in memory (never localStorage) to reduce XSS exposure.
let inMemoryAccessToken: string | null = null
let inMemoryCsrfToken: string | null = null
let onAuthCleared: (() => void) | null = null

export function setAuthTokens(accessToken: string | null, csrfToken?: string | null) {
  inMemoryAccessToken = accessToken
  if (csrfToken !== undefined) {
    inMemoryCsrfToken = csrfToken
  }
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken
}

export function getCsrfToken(): string | null {
  if (inMemoryCsrfToken) return inMemoryCsrfToken
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(/(?:^|;\s*)pawback_csrf=([^;]+)/)
  return match ? decodeURIComponent(match[1]) : null
}

export function registerAuthClearedHandler(handler: () => void) {
  onAuthCleared = handler
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
})

function normalizeAxiosError(error: unknown): ApiError {
  if (error instanceof ApiError) return error
  if (axios.isAxiosError(error)) {
    const axiosErr = error as AxiosError<{
      error?: { code?: string; message?: string; details?: ApiError['details']; request_id?: string }
    }>
    const status = axiosErr.response?.status ?? 0
    const body = axiosErr.response?.data?.error
    if (body) {
      return new ApiError({
        status,
        code: body.code ?? `HTTP_${status}`,
        message: body.message ?? 'Request failed.',
        details: body.details ?? [],
        requestId: body.request_id,
      })
    }
    if (axiosErr.code === 'ECONNABORTED') {
      return new ApiError({
        status: 0,
        code: 'TIMEOUT',
        message: 'The request timed out. Please try again.',
      })
    }
    if (!axiosErr.response) {
      return new ApiError({
        status: 0,
        code: 'NETWORK_ERROR',
        message: 'Unable to reach the server. Please check your connection and try again.',
      })
    }
    return new ApiError({
      status,
      code: `HTTP_${status}`,
      message: axiosErr.message || 'An unexpected error occurred.',
    })
  }
  return new ApiError({
    status: 0,
    code: 'UNKNOWN_ERROR',
    message: error instanceof Error ? error.message : 'An unexpected error occurred.',
  })
}

// Single-flight refresh promise so concurrent 401s trigger only one rotation call.
let pendingRefresh: Promise<AuthTokenResponse | null> | null = null

export async function performTokenRefresh(): Promise<AuthTokenResponse | null> {
  if (pendingRefresh) return pendingRefresh
  const csrf = getCsrfToken()
  if (!csrf) return null

  pendingRefresh = axios
    .post<AuthTokenResponse>(
      `${API_BASE_URL}/auth/refresh`,
      {},
      {
        withCredentials: true,
        headers: { 'X-CSRF-Token': csrf },
        timeout: 10000,
      },
    )
    .then((res) => {
      setAuthTokens(res.data.access_token, res.data.csrf_token)
      return res.data
    })
    .catch(() => {
      setAuthTokens(null, null)
      return null
    })
    .finally(() => {
      pendingRefresh = null
    })

  return pendingRefresh
}

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (inMemoryAccessToken && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${inMemoryAccessToken}`
  }
  const csrf = getCsrfToken()
  if (csrf && config.url?.startsWith('/auth/')) {
    config.headers['X-CSRF-Token'] = csrf
  }
  return config
})

interface RetryConfig extends InternalAxiosRequestConfig {
  _retry?: boolean
}

const SKIP_REFRESH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/verify-email',
]

apiClient.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (!axios.isAxiosError(error)) {
      return Promise.reject(normalizeAxiosError(error))
    }

    const config = error.config as RetryConfig | undefined
    const status = error.response?.status
    const url = config?.url ?? ''
    const shouldSkip = SKIP_REFRESH_PATHS.some((p) => url.includes(p))

    if (status === 401 && config && !config._retry && !shouldSkip) {
      config._retry = true
      const refreshed = await performTokenRefresh()
      if (refreshed) {
        config.headers.Authorization = `Bearer ${refreshed.access_token}`
        return apiClient(config)
      }
      onAuthCleared?.()
    }

    return Promise.reject(normalizeAxiosError(error))
  },
)
