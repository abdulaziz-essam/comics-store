import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../lib/i18n.jsx'
import { isSoundOn, setSound, sfx } from '../lib/sound.js'

const Icon = ({ d, children }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d ? <path d={d} /> : children}
  </svg>
)

export default function Header({ view, go, cartCount, bump, cartRef, onCart, onAccount, user, source, isAdmin, bgStyle, setBgStyle, points }) {
  const { t, lang, setLang } = useI18n()
  const [menu, setMenu] = useState(false)
  const [sound, setSoundState] = useState(isSoundOn)
  const menuRef = useRef(null)

  useEffect(() => {
    if (!menu) return
    const off = (e) => !menuRef.current?.contains(e.target) && setMenu(false)
    const esc = (e) => e.key === 'Escape' && setMenu(false)
    document.addEventListener('pointerdown', off)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', off)
      document.removeEventListener('keydown', esc)
    }
  }, [menu])

  const toggleSound = () => {
    const next = !sound
    setSound(next)
    setSoundState(next)
    if (next) sfx('add')
  }

  return (
    <header className="header">
      <button className="logo" onClick={() => go('home')} aria-label={t('hdr.logo')}>
        <span className="logo-bolt" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="26" height="26">
            <path d="M36 6 20 36h10l-4 22 20-32H34z" fill="#e23636" stroke="#14111f" strokeWidth="4" strokeLinejoin="round" />
          </svg>
        </span>
        <span className="logo-text">LONGBOX</span>
      </button>

      <nav className="nav" aria-label={t('nav.label')}>
        <button className={view === 'home' ? 'on' : ''} onClick={() => go('home')}>{t('nav.home')}</button>
        <button className={view === 'shop' ? 'on' : ''} onClick={() => go('shop')}>{t('nav.shop')}</button>
        <button className={view === 'collection' ? 'on' : ''} onClick={() => go('collection')}>{t('nav.collection')}</button>
        <button className={view === 'rewards' ? 'on' : ''} onClick={() => go('rewards')}>
          {t('nav.rewards')}
          {user && points && <b className="nav-pts">{points.balance}</b>}
        </button>
        {isAdmin && <button className={`admin-link ${view === 'admin' ? 'on' : ''}`} onClick={() => go('admin')}>{t('nav.admin')}</button>}
      </nav>

      <div className="header-right">
        {source !== 'api' && (
          <span className="badge" title={t(source === 'legacy' ? 'badge.legacyTip' : 'badge.demoTip')}>
            {t(source === 'legacy' ? 'badge.legacy' : 'badge.demo')}
          </span>
        )}

        <div className="menu-wrap" ref={menuRef}>
          <button className="round-btn" onClick={() => setMenu((m) => !m)} aria-label={t('hdr.settings')} aria-expanded={menu}>
            <Icon>
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
            </Icon>
          </button>
          {menu && (
            <div className="popover" role="menu">
              <p className="popover-title">{t('set.title')}</p>
              <div className="pop-row">
                <span>{t('set.language')}</span>
                <div className="seg" role="group" aria-label={t('set.language')}>
                  <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')} lang="en">English</button>
                  <button className={lang === 'ar' ? 'on' : ''} onClick={() => setLang('ar')} lang="ar">العربية</button>
                </div>
              </div>
              <div className="pop-row col">
                <span>{t('set.bg')}</span>
                <div className="seg" role="group" aria-label={t('set.bg')}>
                  {['wolf', 'city', 'aurora', 'halftone'].map((b) => (
                    <button key={b} className={bgStyle === b ? 'on' : ''} onClick={() => setBgStyle(b)}>{t(`bg.${b}`)}</button>
                  ))}
                </div>
              </div>
              <div className="pop-row">
                <span>{t('set.sound')}</span>
                <button className={`switch ${sound ? 'on' : ''}`} role="switch" aria-checked={sound} onClick={toggleSound}>
                  {t(sound ? 'set.on' : 'set.off')}
                </button>
              </div>
            </div>
          )}
        </div>

        <button className={`round-btn ${user ? 'signed' : ''}`} onClick={onAccount} aria-label={user ? `${t('hdr.account')}: ${user.name}` : t('hdr.signin')}>
          {user ? <b>{user.name.trim()[0]?.toUpperCase()}</b> : <Icon><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></Icon>}
        </button>

        <button ref={cartRef} key={bump} className={`cart-btn ${bump ? 'bump' : ''}`} onClick={onCart} aria-label={t('hdr.cart', { n: cartCount })}>
          <Icon>
            <path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6" />
            <circle cx="10" cy="20.5" r="1.3" />
            <circle cx="17" cy="20.5" r="1.3" />
          </Icon>
          <span className="cart-label">{t('hdr.cartText')}</span>
          {cartCount > 0 && <b className="cart-count">{cartCount}</b>}
        </button>
      </div>
    </header>
  )
}
