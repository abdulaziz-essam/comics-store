import { useEffect, useRef } from 'react'
import { money, priceFor } from '../data/catalog.js'
import { useI18n } from '../lib/i18n.jsx'

export const FREE_SHIP = 30
export const POINTS_PER_DOLLAR = 10

export default function CartDrawer({ open, items, onClose, onQty, onClear, onCheckout, onShop, points, signedIn }) {
  const { t } = useI18n()
  const ref = useRef(null)
  useEffect(() => {
    if (open) ref.current?.focus()
  }, [open])

  const subtotal = items.reduce((s, i) => s + priceFor(i.comic, i.grade) * i.qty, 0)
  // the level perk can lower (or remove) the free delivery threshold
  const gap = (points?.level.freeShipAt ?? FREE_SHIP) - subtotal
  const earn = Math.floor(subtotal * (1 - (points?.level.discountPct ?? 0) / 100) * POINTS_PER_DOLLAR)

  return (
    <>
      <div className={`scrim ${open ? 'show' : ''}`} onClick={onClose} aria-hidden="true" />
      <aside className={`drawer ${open ? 'open' : ''}`} aria-label={t('cart.label')} aria-hidden={!open} inert={!open}>
        <div className="drawer-head">
          <h2>{t('cart.title')}</h2>
          <button ref={ref} className="icon-btn" onClick={onClose} aria-label={t('cart.close')}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        {items.length === 0 ? (
          <div className="empty">
            <p>{t('cart.empty')}</p>
            <button className="btn primary" onClick={onShop}>{t('cart.browse')}</button>
          </div>
        ) : (
          <>
            <ul className="lines">
              {items.map(({ key, comic, grade, qty }) => {
                const unit = priceFor(comic, grade)
                return (
                  <li key={key}>
                    <span className="swatch" style={{ background: `linear-gradient(160deg, ${comic.palette[0]}, ${comic.palette[2]})`, color: comic.palette[1] }}>
                      #{comic.issue}
                    </span>
                    <div className="line-info">
                      <strong>{comic.title}</strong>
                      <small>{grade ? `${comic.subtitle || comic.publisher} · ${grade}` : comic.subtitle || comic.publisher}</small>
                      <div className="qty">
                        <button onClick={() => onQty(key, qty - 1)} aria-label={t('cart.remove1', { title: comic.title })}>−</button>
                        <span aria-live="polite">{qty}</span>
                        <button onClick={() => onQty(key, qty + 1)} disabled={qty >= comic.stock} aria-label={t('cart.add1', { title: comic.title })}>+</button>
                      </div>
                    </div>
                    <span className="line-total">{money(unit * qty)}</span>
                  </li>
                )
              })}
            </ul>
            <div className="drawer-foot">
              <p className={`ship-note ${gap <= 0 ? 'ok' : ''}`}>{gap <= 0 ? t('cart.freeShipOk') : t('cart.freeShip', { amount: money(gap) })}</p>
              <p className="earn-note">★ {t(signedIn ? 'cart.earn' : 'cart.earnGuest', { n: earn })}</p>
              <div className="subtotal">
                <span>{t('cart.subtotal')}</span>
                <strong>{money(subtotal)}</strong>
              </div>
              <button className="btn primary wide" onClick={onCheckout}>{t('cart.checkout')}</button>
              <button className="link" onClick={onClear}>{t('cart.clear')}</button>
            </div>
          </>
        )}
      </aside>
    </>
  )
}
