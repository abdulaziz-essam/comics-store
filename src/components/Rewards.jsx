import { money } from '../data/catalog.js'
import { useI18n } from '../lib/i18n.jsx'

const BADGES = { rookie: '●', sidekick: '✦', hero: '★', legend: '♛', icon: '⚡' }

export default function Rewards({ points, user, onSignIn, onShop }) {
  const { t, fmtDate } = useI18n()
  if (!points) {
    return (
      <section className="rewards">
        <p className="rw-card">{t('rw.offline')}</p>
      </section>
    )
  }

  const { levels, earned, balance, pending, level } = points
  const at = levels.findIndex((l) => l.key === level.key)
  const next = levels[at + 1]
  // every step of the road gets the same width, so fill within the current step
  const within = next ? (earned - level.at) / (next.at - level.at) : 0
  const fill = Math.min(1, (at + within) / (levels.length - 1))

  const perks = (l) => [
    ...(l.at === 0 ? [t('perk.earn')] : []),
    ...(l.discountPct ? [t('perk.off', { n: l.discountPct })] : []),
    l.freeShipAt ? t('perk.shipAt', { amount: money(l.freeShipAt) }) : t('perk.shipFree'),
  ]

  return (
    <section className="rewards" aria-label={t('rw.title')}>
      <div className="rw-card rw-head">
        <span className={`rw-badge lv-${level.key}`} aria-hidden="true">{BADGES[level.key]}</span>
        <div className="rw-who">
          <h1>{t('rw.title')}</h1>
          <p>
            <b>{t(`lvl.${level.key}`)}</b> · {next ? t('rw.toNext', { n: next.at - earned, level: t(`lvl.${next.key}`) }) : t('rw.max')}
          </p>
        </div>
        <dl className="rw-nums">
          <div><dt>{t('rw.balance')}</dt><dd>{balance}</dd></div>
          <div><dt>{t('rw.lifetime')}</dt><dd>{earned}</dd></div>
        </dl>
        {pending > 0 && <p className="rw-pending">{t('rw.pending', { n: pending })}</p>}
        {!user && (
          <p className="rw-pending">
            {t('rw.guest', { n: points.welcome })} <button className="btn primary" onClick={onSignIn}>{t('rw.signin')}</button>
          </p>
        )}
      </div>

      <div className="rw-card">
        <h2>{t('rw.road')}</h2>
        <ol className="road" style={{ '--fill': fill, '--steps': levels.length }}>
          {levels.map((l, i) => (
            <li key={l.key} className={`${i <= at ? 'done' : ''} ${i === at && user ? 'here' : ''} ${i === at + 1 ? 'next' : ''}`} style={{ '--i': i }}>
              <span className={`node lv-${l.key}`} aria-hidden="true">{BADGES[l.key]}</span>
              <div className="stop">
                {i === at && user && <em>{t('rw.here')}</em>}
                <strong>{t(`lvl.${l.key}`)}</strong>
                <small>{i <= at ? t('rw.unlocked') : t('rw.locked', { n: l.at })}</small>
                <ul>
                  {perks(l).map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className="rw-cols">
        <div className="rw-card">
          <h2>{t('rw.how')}</h2>
          <ul className="how">
            <li><b>+{points.rate}</b>{t('rw.how.buy', { n: points.rate })}</li>
            <li><b>+{points.welcome}</b>{t('rw.how.welcome', { n: points.welcome })}</li>
            <li><b>+{points.first}</b>{t('rw.how.first', { n: points.first })}</li>
            <li><b>−{points.redeemPoints}</b>{t('rw.how.redeem', { n: points.redeemPoints, amount: money(points.redeemValue) })}</li>
          </ul>
          <button className="btn primary" onClick={onShop}>{t('rw.shop')}</button>
        </div>

        {points.history.length > 0 && (
          <div className="rw-card">
            <h2>{t('rw.history')}</h2>
            <ol className="events">
              {points.history.map((e, i) => (
                <li key={i} className={e.points < 0 ? 'spent' : ''}>
                  <div>
                    <strong>{t(`rw.ev.${e.kind}`, { order: e.order })}</strong>
                    <small>{fmtDate(e.date)}</small>
                  </div>
                  <b dir="ltr">{e.points > 0 ? `+${e.points}` : e.points}</b>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </section>
  )
}
