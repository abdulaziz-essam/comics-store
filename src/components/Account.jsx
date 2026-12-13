import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api.js'
import { money } from '../data/catalog.js'
import { useI18n } from '../lib/i18n.jsx'

export default function Account({ user, onLogin, onRegister, onLogout, onClose, onAdmin, onToast }) {
  const { t, fmtDate } = useI18n()
  const [mode, setMode] = useState('in')
  const [f, setF] = useState({ name: '', email: '', password: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [orders, setOrders] = useState(null)
  const first = useRef(null)
  useEffect(() => first.current?.focus(), [user])
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  useEffect(() => {
    if (!user) return
    let live = true
    api('/api/orders').then((r) => live && setOrders(r.orders ?? [])).catch(() => live && setOrders([]))
    return () => {
      live = false
    }
  }, [user])

  const set = (k) => (e) => setF((v) => ({ ...v, [k]: e.target.value }))
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      if (mode === 'in') await onLogin(f.email, f.password)
      else await onRegister(f.email, f.password, f.name)
      setF({ name: '', email: '', password: '' })
    } catch (ex) {
      setErr(ex.status === 0 ? t('account.offline') : ex.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-wrap">
      <div className="scrim show" onClick={onClose} aria-hidden="true" />
      <div className="modal narrow" role="dialog" aria-modal="true" aria-label={t('account.title')}>
        <button className="icon-btn close" onClick={onClose} aria-label={t('account.close')}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>

        {user ? (
          <div className="acct">
            <h2>{t('account.hello', { name: user.name })}</h2>
            <p className="note">{user.email} · {t(`account.role.${user.role}`)}</p>
            <p className="note">{t('account.sync')}</p>
            <h3>{t('account.orders')}</h3>
            {orders === null ? (
              <p className="note">{t('account.loading')}</p>
            ) : orders.length === 0 ? (
              <p className="note">{t('account.noOrders')}</p>
            ) : (
              <ul className="orders">
                {orders.map((o) => (
                  <li key={o.id}>
                    <b>{o.number}</b>
                    <span>{fmtDate(o.created)}</span>
                    <span className={`pill ${o.status}`}>{t(`status.${o.status}`)}</span>
                    <b>{money(o.total)}</b>
                  </li>
                ))}
              </ul>
            )}
            <div className="actions">
              {user.role === 'admin' && <button className="btn ghost" onClick={onAdmin}>{t('account.adminPage')}</button>}
              <button
                className="btn outline-dark"
                onClick={async () => {
                  await onLogout()
                  onToast(t('toast.signedout'))
                  onClose()
                }}
              >
                {t('account.signout')}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit}>
            <div className="seg wide" role="tablist">
              <button type="button" role="tab" aria-selected={mode === 'in'} className={mode === 'in' ? 'on' : ''} onClick={() => setMode('in')}>{t('account.signin')}</button>
              <button type="button" role="tab" aria-selected={mode === 'up'} className={mode === 'up' ? 'on' : ''} onClick={() => setMode('up')}>{t('account.register')}</button>
            </div>
            <div className="fields">
              {mode === 'up' && <label>{t('account.name')}<input ref={first} required value={f.name} onChange={set('name')} autoComplete="name" /></label>}
              <label>{t('account.email')}<input ref={mode === 'in' ? first : undefined} required type="email" value={f.email} onChange={set('email')} autoComplete="email" /></label>
              <label>{t('account.password')}<input required type="password" minLength={mode === 'up' ? 8 : undefined} value={f.password} onChange={set('password')} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} /></label>
            </div>
            {err && <p className="form-err" role="alert">{err}</p>}
            <button className="btn primary wide" disabled={busy}>{t(mode === 'in' ? 'account.submitIn' : 'account.submitUp')}</button>
          </form>
        )}
      </div>
    </div>
  )
}
