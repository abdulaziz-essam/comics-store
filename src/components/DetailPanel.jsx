import { useEffect, useRef, useState } from 'react'
import { money, priceFor } from '../data/catalog.js'
import { useI18n } from '../lib/i18n.jsx'
import { CHARACTERS } from '../three/themes.js'

const Heart = ({ on }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 21s-7.5-4.6-9.3-9.2C1.5 8.5 3.3 5 6.8 5c2 0 3.5 1.1 5.2 3 1.7-1.9 3.2-3 5.2-3 3.5 0 5.3 3.5 4.1 6.8C19.5 16.4 12 21 12 21z" />
  </svg>
)

export default function DetailPanel({ comic, qtyFor, wished, followed, open, onOpen, onAdd, onWish, onFollow, onShare, onClose, onPrev, onNext }) {
  const { t, fmtDate } = useI18n()
  const closeRef = useRef(null)
  const tiered = Boolean(comic.tiers?.length)
  const [grade, setGrade] = useState(null)

  useEffect(() => {
    closeRef.current?.focus()
    setGrade(null)
  }, [comic.id])

  const out = comic.stock <= 0
  const low = comic.stock > 0 && comic.stock <= 5
  const inCart = qtyFor(grade)
  const chosen = tiered ? grade : null
  const price = priceFor(comic, chosen)
  const needGrade = tiered && !grade
  const date = comic.release ? fmtDate(comic.release) : ''

  return (
    <aside className="detail" role="dialog" aria-label={t('detail.label', { title: comic.title })} style={CHARACTERS[comic.series] ? { '--red': CHARACTERS[comic.series].accent } : undefined}>
      <button ref={closeRef} className="icon-btn close" onClick={onClose} aria-label={t('detail.close')}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>

      <p className="tag" style={{ '--c': comic.palette[0] }}>
        {comic.publisher} · {t('detail.issue', { n: comic.issue })}
        {comic.isNew && <b className="mini new">{t('detail.new')}</b>}
        {comic.rare && <b className="mini rare">{t('detail.rare')}</b>}
      </p>
      <h2>{comic.title}</h2>
      {comic.subtitle && <p className="subtitle">{comic.subtitle}</p>}
      <p className="blurb">{comic.blurb}</p>

      <div className="tools">
        <button className={`tool ${wished ? 'on' : ''}`} onClick={onWish} aria-pressed={wished}>
          <Heart on={wished} />
          {t(wished ? 'detail.unwish' : 'detail.wish')}
        </button>
        <button className={`tool ${followed ? 'on' : ''}`} onClick={onFollow} aria-pressed={followed}>
          {t(followed ? 'detail.unfollow' : 'detail.follow')}
        </button>
        <button className="tool" onClick={onShare}>
          {t('detail.share')}
        </button>
      </div>

      <dl className="facts">
        {date && (
          <div>
            <dt>{t('detail.released')}</dt>
            <dd>{date}</dd>
          </div>
        )}
        <div>
          <dt>{t('detail.stock')}</dt>
          <dd className={out ? 'bad' : low ? 'warn' : ''}>
            {out ? t('detail.out') : low ? t('detail.low', { n: comic.stock }) : t('detail.instock', { n: comic.stock })}
          </dd>
        </div>
        <div>
          <dt>{t('detail.format')}</dt>
          <dd>{t(tiered ? 'detail.backIssue' : 'detail.single')}</dd>
        </div>
      </dl>

      {tiered && (
        <fieldset className="grades">
          <legend>{t('detail.condition')}</legend>
          {comic.tiers.map((g) => (
            <label key={g.grade} className={grade === g.grade ? 'on' : ''}>
              <input type="radio" name="grade" checked={grade === g.grade} onChange={() => setGrade(g.grade)} />
              <span>{g.grade}</span>
              <b>{money(g.price)}</b>
            </label>
          ))}
        </fieldset>
      )}

      <button className="btn ghost peek" onClick={onOpen} aria-pressed={open > 0}>
        {t(open === 0 ? 'detail.peek' : open === 1 ? 'detail.turn' : 'detail.closeBook')}
      </button>

      <div className="buy">
        <div className="price">
          {tiered && needGrade && <small>{t('detail.from')} </small>}
          {money(price)}
        </div>
        <button className="btn primary" disabled={out || needGrade || inCart >= comic.stock} onClick={() => onAdd(comic, chosen)}>
          {out ? t('detail.out') : inCart ? t('detail.addAnother', { n: inCart }) : t('detail.add')}
        </button>
      </div>

      <div className="pager">
        <button className="btn ghost" onClick={onPrev}>{t('detail.prev')}</button>
        <span className="hint">{t('detail.spin')}</span>
        <button className="btn ghost" onClick={onNext}>{t('detail.next')}</button>
      </div>
    </aside>
  )
}
