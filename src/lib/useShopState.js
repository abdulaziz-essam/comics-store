import { useCallback, useEffect, useRef, useState } from 'react'
import { api, getToken, setToken } from './api.js'

const KEY = 'longbox-state-v2'
const EMPTY = { cart: {}, wishlist: [], pull: [] }

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY))
    return { cart: s?.cart ?? {}, wishlist: s?.wishlist ?? [], pull: s?.pull ?? [] }
  } catch {
    return EMPTY
  }
}

const union = (a, b) => [...new Set([...(a ?? []), ...(b ?? [])])]

/** Cart, wishlist and pull list: kept in localStorage and mirrored to the account when signed in. */
export function useShopState() {
  const [state, setState] = useState(load)
  const [user, setUser] = useState(null)
  const synced = useRef(false)

  useEffect(() => localStorage.setItem(KEY, JSON.stringify(state)), [state])

  const merge = useCallback((server) => {
    setState((s) => {
      const cart = { ...(server?.cart ?? {}) }
      for (const [k, q] of Object.entries(s.cart)) cart[k] = Math.max(cart[k] ?? 0, q)
      return { cart, wishlist: union(s.wishlist, server?.wishlist), pull: union(s.pull, server?.pull) }
    })
  }, [])

  // restore a saved session
  useEffect(() => {
    if (!getToken()) return
    api('/api/me')
      .then((r) => {
        setUser(r.user)
        merge(r.state)
      })
      .catch((e) => {
        if (e.status === 401) setToken(null) // expired or revoked; a network error keeps the token
      })
  }, [merge])

  // mirror to the account (debounced)
  useEffect(() => {
    if (!user) {
      synced.current = false
      return
    }
    const id = setTimeout(() => {
      api('/api/me/state', { method: 'PUT', body: state }).catch(() => {})
    }, 700)
    return () => clearTimeout(id)
  }, [state, user])

  const signedIn = useCallback(
    (r) => {
      setToken(r.token)
      setUser(r.user)
      merge(r.state)
    },
    [merge]
  )

  const login = useCallback(async (email, password) => signedIn(await api('/api/auth/login', { method: 'POST', body: { email, password } })), [signedIn])
  const register = useCallback(async (email, password, name) => signedIn(await api('/api/auth/register', { method: 'POST', body: { email, password, name } })), [signedIn])
  const logout = useCallback(async () => {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {})
    setToken(null)
    setUser(null)
  }, [])

  const addLine = useCallback((key, max, qty = 1) => {
    setState((s) => ({ ...s, cart: { ...s.cart, [key]: Math.min(max, (s.cart[key] ?? 0) + qty) } }))
  }, [])
  const setQty = useCallback((key, qty) => {
    setState((s) => {
      const cart = { ...s.cart }
      if (qty <= 0) delete cart[key]
      else cart[key] = qty
      return { ...s, cart }
    })
  }, [])
  const clearCart = useCallback(() => setState((s) => ({ ...s, cart: {} })), [])
  const toggle = useCallback((field, value) => {
    setState((s) => ({ ...s, [field]: s[field].includes(value) ? s[field].filter((x) => x !== value) : [...s[field], value] }))
  }, [])

  return { state, user, login, register, logout, addLine, setQty, clearCart, toggle }
}
