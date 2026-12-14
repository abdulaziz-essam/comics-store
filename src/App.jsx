import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Header from './components/Header.jsx'
import Hero from './components/Hero.jsx'
import ShopControls from './components/ShopControls.jsx'
import DetailPanel from './components/DetailPanel.jsx'
import CartDrawer from './components/CartDrawer.jsx'
import { loadCatalog, money, lineKey, splitKey } from './data/catalog.js'
import { makeCoverCanvas } from './three/covers.js'
import { useI18n } from './lib/i18n.jsx'
import { useRoute, shareURL } from './lib/useRoute.js'
import { useShopState } from './lib/useShopState.js'
import { usePoints } from './lib/usePoints.js'
import { sfx } from './lib/sound.js'

// three.js and the heavy screens load on demand
const Canvas3D = lazy(() => import('./components/Canvas3D.jsx'))
const Checkout = lazy(() => import('./components/Checkout.jsx'))
const Account = lazy(() => import('./components/Account.jsx'))
const Admin = lazy(() => import('./components/Admin.jsx'))
const Rewards = lazy(() => import('./components/Rewards.jsx'))

function FallbackGrid({ comics, onSelect }) {
  const urls = useMemo(() => comics.map((c) => makeCoverCanvas(c).toDataURL('image/jpeg', 0.8)), [comics])
  return (
    <div className="fallback">
      {comics.map((c, i) => (
        <button key={c.id} onClick={() => onSelect(c.id)}>
          <img src={urls[i]} alt={`${c.title} #${c.issue}`} />
          <span>{money(c.price)}</span>
        </button>
      ))}
    </div>
  )
}

export default function App() {
  const { t, rtl } = useI18n()
  const [route, go] = useRoute()
  const shop = useShopState()
  const { state, user } = shop

  const [comics, setComics] = useState([])
  const [source, setSource] = useState('loading')
  const [filter, setFilter] = useState('All')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('featured')
  const [cartOpen, setCartOpen] = useState(false)
  const [checkout, setCheckout] = useState(false)
  const [account, setAccount] = useState(false)
  const [bgStyle, setBgStyle] = useState(() => localStorage.getItem('longbox-bg') || 'wolf')
  const [colTab, setColTab] = useState('all')
  const [openLvl, setOpenLvl] = useState(0)
  const [bump, setBump] = useState(0)
  const [toast, setToast] = useState('')
  const [owned, setOwned] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('longbox-owned')) ?? []
    } catch {
      return []
    }
  })
  const [ready, setReady] = useState(false)
  const [noGL, setNoGL] = useState(false)
  const [tip, setTip] = useState(null)
  const tipRef = useRef(null)
  const stageRef = useRef(null)
  const cartBtnRef = useRef(null)
  const toastTimer = useRef(0)

  const refresh = useCallback(() => {
    loadCatalog().then(({ comics, source }) => {
      setComics(comics)
      setSource(source)
    })
  }, [])
  useEffect(() => {
    refresh()
  }, [refresh])

  const say = useCallback((msg) => {
    setToast(msg)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 2800)
  }, [])

  const byId = useMemo(() => new Map(comics.map((c) => [c.id, c])), [comics])
  const pullSet = useMemo(() => new Set(state.pull), [state.pull])
  const wishSet = useMemo(() => new Set(state.wishlist), [state.wishlist])

  const counts = useMemo(() => {
    const o = { All: comics.length, New: 0, Back: 0, Saved: 0, Pull: 0 }
    for (const c of comics) {
      o[c.publisher] = (o[c.publisher] ?? 0) + 1
      if (c.isNew) o.New++
      if (c.tiers) o.Back++
      if (wishSet.has(c.id)) o.Saved++
      if (pullSet.has(c.series)) o.Pull++
    }
    return o
  }, [comics, wishSet, pullSet])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    const pass = {
      All: () => true,
      New: (c) => c.isNew,
      Back: (c) => Boolean(c.tiers),
      Saved: (c) => wishSet.has(c.id),
      Pull: (c) => pullSet.has(c.series),
    }[filter] ?? ((c) => c.publisher === filter)
    const list = comics.filter((c) => pass(c) && (!q || `${c.title} ${c.subtitle}`.toLowerCase().includes(q)))
    const by = {
      featured: () => 0,
      new: (a, b) => String(b.release).localeCompare(String(a.release)),
      low: (a, b) => a.price - b.price,
      high: (a, b) => b.price - a.price,
      az: (a, b) => a.title.localeCompare(b.title),
    }[sort]
    return [...list].sort(by)
  }, [comics, filter, query, sort, wishSet, pullSet])

  const view = route.view
  const [points, refreshPoints] = usePoints(user?.id, view)
  // "My collection": comics you saved with the heart or bought
  const collection = useMemo(() => comics.filter((c) => wishSet.has(c.id) || owned.includes(c.id)), [comics, wishSet, owned])
  const shown = useMemo(
    () => collection.filter((c) => (colTab === 'saved' ? wishSet.has(c.id) : colTab === 'bought' ? owned.includes(c.id) : true)),
    [collection, colTab, wishSet, owned]
  )
  const order = useMemo(() => (view === 'rewards' ? [] : view === 'collection' ? shown.map((c) => c.id) : visible.map((c) => c.id)), [view, collection, visible])
  const selected = (view === 'shop' || view === 'collection') && route.id ? byId.get(route.id) ?? null : null
  const selectedId = selected?.id ?? null
  const base = 'shelf'
  const mode = selected ? 'detail' : view === 'shop' || view === 'collection' || view === 'rewards' ? 'shelf' : 'hero'

  useEffect(() => setOpenLvl(0), [selectedId])
  useEffect(() => {
    if (!selected) return
    document.title = `${selected.title} #${selected.issue} · Longbox Comics`
    return () => {
      document.title = 'Longbox Comics'
    }
  }, [selected])

  const cartItems = useMemo(
    () =>
      Object.entries(state.cart).flatMap(([key, qty]) => {
        const { id, grade } = splitKey(key)
        const comic = byId.get(id)
        return comic && qty > 0 ? [{ key, comic, grade, qty }] : []
      }),
    [state.cart, byId]
  )
  const cartCount = cartItems.reduce((s, i) => s + i.qty, 0)

  const open = useCallback((id) => go(view === 'collection' ? 'collection' : 'shop', id), [go, view])
  const close = useCallback(() => go(view === 'collection' ? 'collection' : 'shop'), [go, view])
  const step = useCallback(
    (dir) => {
      if (!selectedId || !order.length) return
      const i = order.indexOf(selectedId)
      go(view, order[(i + dir + order.length) % order.length] ?? order[0])
    },
    [order, selectedId, go, view]
  )

  const fly = useCallback((id) => {
    const from = stageRef.current?.project(id)
    const url = stageRef.current?.coverURL(id)
    const to = cartBtnRef.current?.getBoundingClientRect()
    if (!from || !to || !url || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const img = document.createElement('img')
    img.src = url
    img.alt = ''
    Object.assign(img.style, {
      position: 'fixed', left: `${from.x}px`, top: `${from.y}px`, width: `${from.width}px`, height: `${from.height}px`,
      zIndex: 60, pointerEvents: 'none', borderRadius: '4px', boxShadow: '0 12px 30px rgba(0,0,0,.5)', transformOrigin: 'center',
    })
    document.body.appendChild(img)
    const dx = to.left + to.width / 2 - (from.x + from.width / 2)
    const dy = to.top + to.height / 2 - (from.y + from.height / 2)
    const a = img.animate(
      [
        { transform: 'translate(0,0) scale(1) rotate(0)', opacity: 1 },
        { transform: `translate(${dx * 0.55}px, ${dy * 0.55 - 70}px) scale(.55) rotate(-8deg)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${dx}px, ${dy}px) scale(.08) rotate(14deg)`, opacity: 0.25 },
      ],
      { duration: 650, easing: 'cubic-bezier(.5,0,.75,.4)' }
    )
    a.onfinish = a.oncancel = () => img.remove()
  }, [])

  const addToCart = useCallback(
    (comic, grade) => {
      if (comic.stock <= 0) return say(t('toast.soldout', { title: comic.title }))
      if (comic.tiers?.length && !grade) return say(t('toast.pickGrade'))
      shop.addLine(lineKey(comic.id, grade), comic.stock)
      fly(comic.id)
      sfx('add')
      setBump((b) => b + 1)
      say(t('toast.added', { title: comic.title, n: comic.issue }))
    },
    [shop, fly, say, t]
  )

  const quickAdd = useCallback(
    (id) => {
      const c = byId.get(id)
      if (!c) return
      if (c.tiers?.length) {
        say(t('toast.pickGrade'))
        open(id)
      } else addToCart(c, null)
    },
    [byId, addToCart, say, t, open]
  )

  const toggleOpen = () => {
    setOpenLvl((l) => {
      const n = (l + 1) % 3
      sfx(n === 0 ? 'open' : n === 1 ? 'open' : 'flip')
      return n
    })
  }

  const share = async () => {
    try {
      await navigator.clipboard.writeText(shareURL(view === 'collection' ? 'collection' : 'shop', selectedId))
      say(t('toast.copied'))
    } catch {
      window.prompt(t('detail.share'), shareURL('shop', selectedId))
    }
  }

  const wish = (c) => {
    shop.toggle('wishlist', c.id)
    say(t(wishSet.has(c.id) ? 'toast.unwished' : 'toast.wished'))
  }
  const follow = (c) => {
    shop.toggle('pull', c.series)
    say(t(pullSet.has(c.series) ? 'toast.unfollowed' : 'toast.followed', { title: c.title }))
  }

  const anyModal = checkout || account
  useEffect(() => {
    const onKey = (e) => {
      if (anyModal || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return
      if (e.key === 'Escape') {
        if (cartOpen) setCartOpen(false)
        else if (selectedId) close()
      }
      if (selectedId && !cartOpen) {
        if (e.key === 'ArrowRight') step(rtl ? -1 : 1)
        if (e.key === 'ArrowLeft') step(rtl ? 1 : -1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [anyModal, cartOpen, selectedId, close, step, rtl])

  const handlers = useMemo(
    () => ({
      onSelect: open,
      onBackground: close,
      onHover: (c) => {
        setTip(c)
        if (c) sfx('hover')
      },
      onPointer: (x, y) => {
        if (tipRef.current) tipRef.current.style.transform = `translate(${x + 16}px, ${y + 16}px)`
      },
      onQuickAdd: quickAdd,
    }),
    [open, close, quickAdd]
  )

  const startCheckout = () => {
    setCartOpen(false)
    setCheckout(true)
  }

  return (
    <div className={`app mode-${mode} view-${view}`}>
      <Suspense fallback={null}>
        <Canvas3D
          ref={stageRef}
          comics={comics}
          order={order}
          mode={mode}
          base={base}
          selectedId={selectedId}
          open={openLvl}
          panelPx={460}
          rtl={rtl}
          theme={view}
          character={selected?.series ?? null}
          bgStyle={bgStyle}
          paused={view === 'admin'}
          handlers={handlers}
          onReady={() => setReady(true)}
          onError={() => setNoGL(true)}
        />
      </Suspense>

      <div className={`loader ${ready || noGL ? 'done' : ''}`} role="status">
        <span className="loader-bolt" aria-hidden="true">⚡</span>
        <span>{t('loader.text')}</span>
      </div>

      <Header
        view={view}
        go={(v) => {
          setCartOpen(false)
          go(v)
        }}
        cartCount={cartCount}
        bump={bump}
        cartRef={cartBtnRef}
        onCart={() => setCartOpen(true)}
        onAccount={() => setAccount(true)}
        user={user}
        source={source}
        isAdmin={user?.role === 'admin'}
        bgStyle={bgStyle}
        points={points}
        setBgStyle={(b) => {
          setBgStyle(b)
          localStorage.setItem('longbox-bg', b)
        }}
      />

      <main className="overlay">
        {mode === 'hero' && view === 'home' && <Hero go={go} total={comics.length} />}

        {view === 'rewards' && (
          <Suspense fallback={null}>
            <Rewards points={points} user={user} onSignIn={() => setAccount(true)} onShop={() => go('shop')} />
          </Suspense>
        )}

        {view === 'admin' && (
          <Suspense fallback={null}>
            <Admin user={user} go={go} onSignIn={() => setAccount(true)} onChanged={refresh} say={say} />
          </Suspense>
        )}

        {mode === 'shelf' && view === 'shop' && (
          <>
            <ShopControls
              filter={filter}
              setFilter={setFilter}
              query={query}
              setQuery={setQuery}
              sort={sort}
              setSort={setSort}
              count={visible.length}
              counts={counts}
              comics={comics}
              onPick={open}
            />
            {visible.length > 6 && (
              <p className="drag-hint" aria-hidden="true">
                <span>←</span> {t('hint.drag')} <span>→</span>
              </p>
            )}
          </>
        )}

        {mode === 'shelf' && view === 'collection' && (
          <>
            <div className="controls collection">
              <h1 className="col-title">{t('col.title')}</h1>
              <ul className="stats">
                <li><b>{collection.length}</b><span>{t('col.comics')}</span></li>
                <li><b>{collection.filter((c) => wishSet.has(c.id)).length}</b><span>{t('col.saved')}</span></li>
                <li><b>{collection.filter((c) => owned.includes(c.id)).length}</b><span>{t('col.bought')}</span></li>
                <li><b>{money(collection.reduce((s, c) => s + c.price, 0))}</b><span>{t('col.value')}</span></li>
              </ul>
              <div className="chips" role="tablist">
                {['all', 'saved', 'bought'].map((k) => (
                  <button key={k} role="tab" aria-selected={colTab === k} className={`chip big ${colTab === k ? 'on' : ''}`} onClick={() => setColTab(k)}>
                    {t(`col.tab.${k}`)}
                  </button>
                ))}
              </div>
            </div>
            {shown.length === 0 && (
              <div className="room-empty">
                <p>{collection.length === 0 ? t('room.empty') : t('col.emptyTab')}</p>
                <button className="btn primary" onClick={() => go('shop')}>{t('cart.browse')}</button>
              </div>
            )}
            {shown.length > 6 && (
              <p className="drag-hint" aria-hidden="true">
                <span>←</span> {t('hint.drag')} <span>→</span>
              </p>
            )}
          </>
        )}

        {selected && (
          <DetailPanel
            comic={selected}
            qtyFor={(grade) => state.cart[lineKey(selected.id, grade)] ?? 0}
            wished={wishSet.has(selected.id)}
            followed={pullSet.has(selected.series)}
            open={openLvl}
            onOpen={toggleOpen}
            onAdd={addToCart}
            onWish={() => wish(selected)}
            onFollow={() => follow(selected)}
            onShare={share}
            onClose={close}
            onPrev={() => step(-1)}
            onNext={() => step(1)}
          />
        )}
      </main>

      {/* Keyboard / screen-reader access to the 3D shelf */}
      <ul className="sr-only" aria-label="Comics">
        {(view === 'collection' ? shown : visible).map((c) => (
          <li key={c.id}>
            <button onClick={() => open(c.id)}>
              {c.title} {c.subtitle} #{c.issue}, {money(c.price)}
            </button>
          </li>
        ))}
      </ul>

      {noGL && mode !== 'detail' && view !== 'admin' && view !== 'home' && <FallbackGrid comics={view === 'collection' ? shown : visible} onSelect={open} />}

      <div ref={tipRef} className={`tip ${tip && !selected ? 'show' : ''}`} aria-hidden="true">
        {tip && (
          <>
            <strong>{tip.title}</strong>
            <span>
              #{tip.issue} · {tip.tiers ? `${t('detail.from')} ${money(tip.price)}` : money(tip.price)}
            </span>
            <em>{t('hint.shift')}</em>
          </>
        )}
      </div>

      <CartDrawer
        open={cartOpen}
        items={cartItems}
        onClose={() => setCartOpen(false)}
        onQty={shop.setQty}
        onClear={shop.clearCart}
        onShop={() => {
          setCartOpen(false)
          go('shop')
        }}
        onCheckout={startCheckout}
        points={points}
        signedIn={Boolean(user)}
      />

      <Suspense fallback={null}>
        {checkout && (
          <Checkout
            items={cartItems}
            user={user}
            points={points}
            onClose={() => setCheckout(false)}
            onDone={(o) => {
              sfx('cash')
              const ids = [...new Set([...owned, ...o.items.map((i) => i.id)])]
              setOwned(ids)
              localStorage.setItem('longbox-owned', JSON.stringify(ids))
              shop.clearCart()
              say(t('toast.ordered', { n: o.number }))
              refresh()
              refreshPoints()
            }}
            onError={() => setSource((s) => (s === 'api' ? 'demo' : s))}
          />
        )}
        {account && (
          <Account
            user={user}
            onLogin={async (e, p) => {
              await shop.login(e, p)
            }}
            onRegister={async (e, p, n) => {
              await shop.register(e, p, n)
            }}
            onLogout={shop.logout}
            onClose={() => setAccount(false)}
            onAdmin={() => {
              setAccount(false)
              go('admin')
            }}
            onToast={say}
          />
        )}
      </Suspense>

      <div className={`toast ${toast ? 'show' : ''}`} role="status" aria-live="polite">
        {toast}
      </div>
    </div>
  )
}
