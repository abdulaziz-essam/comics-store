import { useMemo, useState } from 'react'
import { PUBLISHERS } from '../data/catalog.js'
import { useI18n } from '../lib/i18n.jsx'

export default function ShopControls({ filter, setFilter, query, setQuery, sort, setSort, count, counts, comics, onPick }) {
  const { t } = useI18n()
  const [focus, setFocus] = useState(false)
  const [hi, setHi] = useState(-1)

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    const seen = new Set()
    const out = []
    for (const c of comics) {
      const hay = `${c.title} ${c.subtitle}`.toLowerCase()
      if (hay.includes(q) && !seen.has(c.id)) {
        seen.add(c.id)
        out.push(c)
      }
      if (out.length >= 5) break
    }
    return out
  }, [query, comics])

  const show = focus && suggestions.length > 0
  const onKey = (e) => {
    if (!show) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHi((h) => (h + 1) % suggestions.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHi((h) => (h <= 0 ? suggestions.length - 1 : h - 1))
    } else if (e.key === 'Enter' && hi >= 0) {
      e.preventDefault()
      onPick(suggestions[hi].id)
      setFocus(false)
    } else if (e.key === 'Escape') setFocus(false)
  }

  return (
    <div className="controls">
      <div className="chips" role="group" aria-label={t('chip.group')}>
        {PUBLISHERS.map((p) => (
          <button key={p} className={`chip ${filter === p ? 'on' : ''}`} aria-pressed={filter === p} onClick={() => setFilter(p)}>
            {t(`chip.${p}`)}
            <small>{counts[p] ?? 0}</small>
          </button>
        ))}
      </div>
      <div className="search-row">
        <div className="search-wrap">
          <label className="search">
            <span className="sr-only">{t('search.label')}</span>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setHi(-1)
              }}
              onFocus={() => setFocus(true)}
              onBlur={() => setTimeout(() => setFocus(false), 120)}
              onKeyDown={onKey}
              placeholder={t('search.placeholder')}
              type="search"
              role="combobox"
              aria-expanded={show}
              aria-autocomplete="list"
              aria-controls="suggest"
            />
          </label>
          {show && (
            <ul className="suggest" id="suggest" role="listbox">
              {suggestions.map((c, i) => (
                <li key={c.id} role="option" aria-selected={i === hi}>
                  <button
                    className={i === hi ? 'on' : ''}
                    onMouseDown={(e) => {
                      e.preventDefault()
                      onPick(c.id)
                      setFocus(false)
                    }}
                  >
                    <span className="dot" style={{ background: c.palette[0] }} />
                    <span>
                      {c.title} #{c.issue}
                    </span>
                    <small>{c.publisher}</small>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <label className="sort">
          <span className="sr-only">{t('sort.label')}</span>
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            {['featured', 'new', 'low', 'high', 'az'].map((k) => (
              <option key={k} value={k}>
                {t(`sort.${k}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="count" aria-live="polite">
        {count === 0 ? t(`empty.${filter}`) === `empty.${filter}` ? t('count.none') : t(`empty.${filter}`) : count === 1 ? t('count.one') : t('count.many', { n: count })}
      </p>
    </div>
  )
}
