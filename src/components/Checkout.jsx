import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api.js'
import { money, priceFor } from '../data/catalog.js'
import { useI18n } from '../lib/i18n.jsx'
import { FREE_SHIP } from './CartDrawer.jsx'

// Demo checkout. The server prices everything itself and uses a mock payment provider:
// no card data is ever collected here.
export default function Checkout({ items, user, onClose, onDone, onError }) {
  const { t } = useI18n()
  const [fulfil, setFulfil] = useState('pickup')
  const [pay, setPay] = useState('store')
  const [f, setF] = useState({ name: user?.name ?? '', email: user?.email ?? '', phone: '', address: '' })
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(null)
  const [err, setErr] = useState('')
  const first = useRef(null)
  useEffect(() => first.current?.focus(), [])
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && !busy && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [busy, onClose])

  const subtotal = items.reduce((s, i) => s + priceFor(i.comic, i.grade) * i.qty, 0)
  const shipping = fulfil === 'delivery' && subtotal < FREE_SHIP ? 3.99 : 0
  const set = (k) => (e) => setF((v) => ({ ...v, [k]: e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      const order = await api('/api/orders', {
        method: 'POST',
        body: {
          items: items.map((i) => ({ id: i.comic.id, grade: i.grade ?? '', qty: i.qty })),
          customer: { name: f.name, email: f.email, phone: f.phone, address: fulfil === 'delivery' ? f.address : '' },
          fulfillment: fulfil,
          payment: { method: pay },
        },
      })
      setDone(order)
      onDone(order)
    } catch (ex) {
      if (ex.status === 0) onError()
      setErr(ex.status === 0 ? t('toast.offline') : ex.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-wrap">
      <div className="scrim show" onClick={() => !busy && onClose()} aria-hidden="true" />
      <div className="modal" role="dialog" aria-modal="true" aria-label={t('checkout.title')}>
        <button className="icon-btn close" onClick={onClose} aria-label={t('checkout.close')} disabled={busy}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>

        {done ? (
          <div className="done">
            <div className="done-badge" aria-hidden="true">✓</div>
            <h2>{t('checkout.doneTitle')}</h2>
            <p>{t('checkout.doneBody', { n: done.number, email: done.customer.email })}</p>
            <p className="note">{t('checkout.doneNote')}</p>
            <button className="btn primary" onClick={onClose}>{t('checkout.continue')}</button>
          </div>
        ) : (
          <form onSubmit={submit}>
            <h2>{t('checkout.title')}</h2>

            <fieldset className="opts">
              <legend>{t('checkout.fulfil')}</legend>
              {[['pickup', 'checkout.pickup', 'checkout.pickupNote'], ['delivery', 'checkout.delivery', 'checkout.deliveryNote']].map(([v, a, b]) => (
                <label key={v} className={fulfil === v ? 'on' : ''}>
                  <input type="radio" name="fulfil" checked={fulfil === v} onChange={() => setFulfil(v)} />
                  <span><b>{t(a)}</b><small>{t(b)}</small></span>
                </label>
              ))}
            </fieldset>

            <div className="fields">
              <label>{t('checkout.name')}<input ref={first} required value={f.name} onChange={set('name')} autoComplete="name" /></label>
              <label>{t('checkout.email')}<input required type="email" value={f.email} onChange={set('email')} autoComplete="email" /></label>
              <label>{t('checkout.phone')}<input type="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" /></label>
              {fulfil === 'delivery' && (
                <label>{t('checkout.address')}<textarea required rows="2" value={f.address} onChange={set('address')} autoComplete="street-address" /></label>
              )}
            </div>

            <fieldset className="opts">
              <legend>{t('checkout.payment')}</legend>
              {[['store', 'checkout.payStore', 'checkout.payStoreNote'], ['demo-card', 'checkout.payDemo', 'checkout.payDemoNote']].map(([v, a, b]) => (
                <label key={v} className={pay === v ? 'on' : ''}>
                  <input type="radio" name="pay" checked={pay === v} onChange={() => setPay(v)} />
                  <span><b>{t(a)}</b><small>{t(b)}</small></span>
                </label>
              ))}
            </fieldset>

            <div className="summary">
              <h3>{t('checkout.summary')}</h3>
              <ul>
                {items.map((i) => (
                  <li key={i.key}>
                    <span>{i.qty}× {i.comic.title} #{i.comic.issue}{i.grade ? ` (${i.grade})` : ''}</span>
                    <b>{money(priceFor(i.comic, i.grade) * i.qty)}</b>
                  </li>
                ))}
              </ul>
              <div className="row"><span>{t('cart.subtotal')}</span><b>{money(subtotal)}</b></div>
              <div className="row"><span>{t('checkout.shipping')}</span><b>{shipping ? money(shipping) : t('checkout.free')}</b></div>
              <div className="row total"><span>{t('checkout.total')}</span><b>{money(subtotal + shipping)}</b></div>
            </div>

            {err && <p className="form-err" role="alert">{err}</p>}
            <div className="actions">
              <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>{t('checkout.cancel')}</button>
              <button className="btn primary" disabled={busy}>{busy ? t('checkout.placing') : t('checkout.place')}</button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
