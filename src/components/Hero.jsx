import { useMemo } from 'react'
import { useI18n } from '../lib/i18n.jsx'
import { nextWednesday } from '../data/catalog.js'

const Arrow = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flip-rtl">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
)

export default function Hero({ go, total }) {
  const { t, fmtDate } = useI18n()
  const drop = useMemo(() => {
    const d = nextWednesday()
    const days = Math.round((d - new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())) / 86400000)
    return { d, days }
  }, [])
  const when = drop.days === 0 ? t('hero.dropToday') : drop.days === 1 ? t('hero.dropTomorrow') : t('hero.dropIn', { n: drop.days })

  return (
    <section className="hero" aria-labelledby="hero-title">
      <p className="eyebrow">
        <span className="pulse" aria-hidden="true" /> {t('hero.eyebrow')}
      </p>
      <h1 id="hero-title">
        <span>{t('hero.t1')}</span>
        <span className="accent">{t('hero.t2')}</span>
      </h1>
      <p className="lede">{t('hero.lede', { n: total })}</p>
      <div className="cta-row">
        <button className="btn primary" onClick={() => go('shop')}>
          {t('hero.cta')}
          <Arrow />
        </button>
        <button className="btn outline" onClick={() => go('collection')}>
          {t('hero.cta2')}
        </button>
      </div>
      <p className="hint">{t('hero.hint')}</p>
      <p className="drop">
        <b>{t('hero.drop', { date: fmtDate(drop.d, { weekday: 'long', month: 'short', day: 'numeric' }) })}</b> · {when}
      </p>
    </section>
  )
}
