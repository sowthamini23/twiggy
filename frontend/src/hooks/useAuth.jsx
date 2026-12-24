import { createContext, useContext, useEffect, useState } from 'react'
import { fetchMe, getStoredToken, loginUser, registerUser, setStoredToken } from '../services/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  const refreshUser = async () => {
    const token = getStoredToken()
    if (!token) {
      setUser(null)
      setLoading(false)
      return
    }
    try {
      const data = await fetchMe()
      setUser(data)
    } catch {
      setStoredToken(null)
      setUser(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    refreshUser()
  }, [])

  const login = async (email, password) => {
    const res = await loginUser({ email, password })
    setStoredToken(res.token)
    setUser(res.user)
    return res.user
  }

  const register = async (payload) => {
    const res = await registerUser(payload)
    setStoredToken(res.token)
    setUser(res.user)
    return res.user
  }

  const logout = () => {
    setStoredToken(null)
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, setUser, loading, login, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
