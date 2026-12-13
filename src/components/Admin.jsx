import { useCallback, useEffect, useState } from 'react'
import { api, assetURL, fileToDataURL } from '../lib/api.js'
import { money } from '../data/catalog.js'
import { useI18n } from '../lib/i18n.jsx'

const STATUSES = ['new', 'packed', 'shipped', 'ready', 'done', 'cancelled']
const BLANK = { title: '', subtitle: '', publisher: 'Indie', issue: 1, price: 3.99, stock: 10, release: new Date().toISOString().slice(0, 10), blurb: '', featured: false, rare: false, image: '', tiers: '' }

const tiersToText = (tiers) => (tiers ?? []).map((t) => `${t.grade}: ${t.price}`).join('\n')
const textToTiers = (s) =>
  s
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const i = l.lastIndexOf(':')
      return { grade: l.slice(0, i).trim(), price: Number(l.slice(i + 1)) }
    })

export default function Admin({ user, go, onSignIn, onChanged, say }) {
  const { t, fmtDate } = useI18n()
  const [tab, setTab] = useState('comics')
  const [comics, setComics] = useState([])
  const [orders, setOrders] = useState([])
  const [form, setForm] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const isAdmin = user?.role === 'admin'

  const reload = useCallback(async () => {
    try {
      const [c, o] = await Promise.all([api('/api/comics'), api('/api/admin/orders')])
      setComics(c.comics ?? [])
      setOrders(o.orders ?? [])
    } catch (e) {
      setErr(e.status === 0 ? t('toast.offline') : e.message)
    }
  }, [t])
  useEffect(() => {
    if (isAdmin) reload()
  }, [isAdmin, reload])

  if (!isAdmin) {
    return (
      <section className="admin page">
        <h1>{t('admin.title')}</h1>
        <p>{t('admin.noAccess')}</p>
        <div className="actions">
          <button className="btn primary" onClick={onSignIn}>{t('admin.signIn')}</button>
          <button className="btn ghost" onClick={() => go('shop')}>{t('admin.back')}</button>
        </div>
      </section>
    )
  }

  const edit = (c) =>
    setForm(c ? { ...c, tiers: tiersToText(c.tiers), image: c.image ?? '' } : { ...BLANK })
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  const upload = async (file) => {
    if (!file) return
    setBusy(true)
    setErr('')
    try {
      const { url } = await api('/api/upload', { method: 'POST', body: { dataUrl: await fileToDataURL(file) } })
      setForm((f) => ({ ...f, image: url }))
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    const body = {
      ...form,
      issue: Number(form.issue),
      price: Number(form.price),
      stock: Number(form.stock),
      tiers: textToTiers(form.tiers),
    }
    try {
      await api(form.id ? `/api/comics/${form.id}` : '/api/comics', { method: form.id ? 'PUT' : 'POST', body })
      setForm(null)
      say(t('admin.saved'))
      await reload()
      onChanged()
    } catch (ex) {
      setErr(ex.message)
    } finally {
      setBusy(false)
    }
  }

  const del = async (c) => {
    if (!window.confirm(t('admin.confirmDelete', { title: `${c.title} #${c.issue}` }))) return
    try {
      await api(`/api/comics/${c.id}`, { method: 'DELETE' })
      await reload()
      onChanged()
    } catch (ex) {
      setErr(ex.message)
    }
  }

  const setStatus = async (o, status) => {
    try {
      await api(`/api/admin/orders/${o.id}`, { method: 'PUT', body: { status } })
      await reload()
      onChanged() // cancelling restores stock
    } catch (ex) {
      setErr(ex.message)
    }
  }

  return (
    <section className="admin page">
      <div className="admin-head">
        <h1>{t('admin.title')}</h1>
        <div className="seg" role="tablist">
          <button role="tab" aria-selected={tab === 'comics'} className={tab === 'comics' ? 'on' : ''} onClick={() => setTab('comics')}>{t('admin.comics')} ({comics.length})</button>
          <button role="tab" aria-selected={tab === 'orders'} className={tab === 'orders' ? 'on' : ''} onClick={() => setTab('orders')}>{t('admin.orders')} ({orders.length})</button>
        </div>
      </div>
      {err && !form && <p className="form-err" role="alert">{err}</p>}

      {tab === 'comics' && !form && (
        <>
          <button className="btn primary" onClick={() => edit(null)}>+ {t('admin.new')}</button>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>{t('admin.col.title')}</th><th>{t('admin.col.price')}</th><th>{t('admin.col.stock')}</th><th /></tr>
              </thead>
              <tbody>
                {comics.map((c) => (
                  <tr key={c.id}>
                    <td>{c.image && <img className="thumb" src={assetURL(c.image)} alt="" />}<b>{c.title}</b> #{c.issue} <small>{c.publisher}</small></td>
                    <td>{money(c.price)}</td>
                    <td className={c.stock <= 0 ? 'bad' : ''}>{c.stock}</td>
                    <td className="row-actions">
                      <button className="link" onClick={() => edit(c)}>{t('admin.editBtn')}</button>
                      <button className="link danger" onClick={() => del(c)}>{t('admin.delete')}</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === 'comics' && form && (
        <form className="admin-form" onSubmit={save}>
          <h2>{form.id ? t('admin.edit') : t('admin.new')}</h2>
          <div className="grid">
            <label>{t('admin.f.title')}<input required value={form.title} onChange={set('title')} /></label>
            <label>{t('admin.f.subtitle')}<input value={form.subtitle} onChange={set('subtitle')} /></label>
            <label>{t('admin.f.publisher')}
              <select value={form.publisher} onChange={set('publisher')}>{['Marvel', 'DC', 'Indie'].map((p) => <option key={p}>{p}</option>)}</select>
            </label>
            <label>{t('admin.f.issue')}<input required type="number" min="0" value={form.issue} onChange={set('issue')} /></label>
            <label>{t('admin.f.price')}<input required type="number" min="0" step="0.01" value={form.price} onChange={set('price')} /></label>
            <label>{t('admin.f.stock')}<input required type="number" min="0" value={form.stock} onChange={set('stock')} /></label>
            <label>{t('admin.f.release')}<input type="date" value={form.release} onChange={set('release')} /></label>
          </div>
          <label>{t('admin.f.blurb')}<textarea rows="3" value={form.blurb} onChange={set('blurb')} /></label>
          <label>{t('admin.f.tiers')}<textarea rows="3" value={form.tiers} onChange={set('tiers')} placeholder="NM 9.4: 48" /><small>{t('admin.f.tiersHelp')}</small></label>
          <div className="checks">
            <label><input type="checkbox" checked={form.featured} onChange={set('featured')} /> {t('admin.f.featured')}</label>
            <label><input type="checkbox" checked={form.rare} onChange={set('rare')} /> {t('admin.f.rare')}</label>
          </div>
          <div className="cover-up">
            <span>{t('admin.f.cover')}</span>
            {form.image && <img className="thumb big" src={assetURL(form.image)} alt="" />}
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => upload(e.target.files[0])} />
            <small>{busy ? t('admin.uploading') : t('admin.f.coverHelp')}</small>
            {form.image && <button type="button" className="link" onClick={() => setForm((f) => ({ ...f, image: '' }))}>{t('admin.f.coverRemove')}</button>}
          </div>
          {err && <p className="form-err" role="alert">{err}</p>}
          <div className="actions">
            <button type="button" className="btn ghost" onClick={() => { setForm(null); setErr('') }}>{t('admin.cancel')}</button>
            <button className="btn primary" disabled={busy}>{busy ? t('admin.saving') : t('admin.save')}</button>
          </div>
        </form>
      )}

      {tab === 'orders' && (
        <div className="table-wrap">
          {orders.length === 0 ? (
            <p>{t('admin.noOrders')}</p>
          ) : (
            <table>
              <thead>
                <tr><th>{t('admin.col.order')}</th><th>{t('admin.col.customer')}</th><th>{t('admin.col.items')}</th><th>{t('admin.col.total')}</th><th>{t('admin.col.status')}</th></tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td><b>{o.number}</b><br /><small>{fmtDate(o.created)} · {t(`fulfil.${o.fulfillment}`)}</small></td>
                    <td>{o.customer.name}<br /><small>{o.customer.email}</small></td>
                    <td>{o.items.map((i) => <div key={i.id + i.grade}>{i.qty}× {i.title} #{i.issue}{i.grade ? ` (${i.grade})` : ''}</div>)}</td>
                    <td>{money(o.total)}<br /><small>{o.payment.method}</small></td>
                    <td>
                      <select value={o.status} onChange={(e) => setStatus(o, e.target.value)} aria-label={t('admin.col.status')} disabled={o.status === 'cancelled'}>
                        {STATUSES.map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </section>
  )
}
