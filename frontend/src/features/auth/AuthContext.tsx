import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { performTokenRefresh, registerAuthClearedHandler, setAuthTokens } from '@/lib/api'
import { authApi, type LoginPayload, type RegisterPayload } from '@/features/auth/authApi'
import type { User } from '@/types/auth'

interface AuthContextValue {
  user: User | null
  isLoading: boolean
  isAuthenticated: boolean
  login: (payload: LoginPayload) => Promise<User>
  register: (payload: RegisterPayload) => Promise<User>
  logout: () => Promise<void>
  refreshUser: () => Promise<void>
  setUser: (user: User | null) => void
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const queryClient = useQueryClient()

  const clearSession = useCallback(() => {
    setAuthTokens(null, null)
    setUser(null)
    queryClient.clear()
  }, [queryClient])

  useEffect(() => {
    registerAuthClearedHandler(clearSession)
  }, [clearSession])

  // Bootstrap auth session on page reload via rotating HttpOnly refresh cookie.
  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const refreshed = await performTokenRefresh()
        if (active && refreshed) {
          setUser(refreshed.user)
        }
      } finally {
        if (active) setIsLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [])

  const login = useCallback(async (payload: LoginPayload): Promise<User> => {
    const res = await authApi.login(payload)
    setAuthTokens(res.access_token, res.csrf_token)
    setUser(res.user)
    return res.user
  }, [])

  const register = useCallback(async (payload: RegisterPayload): Promise<User> => {
    const res = await authApi.register(payload)
    setAuthTokens(res.access_token, res.csrf_token)
    setUser(res.user)
    return res.user
  }, [])

  const logout = useCallback(async () => {
    try {
      await authApi.logout()
    } finally {
      clearSession()
    }
  }, [clearSession])

  const refreshUser = useCallback(async () => {
    const fresh = await authApi.me()
    setUser(fresh)
  }, [])

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: user !== null,
        login,
        register,
        logout,
        refreshUser,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider.')
  }
  return ctx
}
