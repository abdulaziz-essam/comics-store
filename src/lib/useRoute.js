import { useCallback, useEffect, useState } from 'react'

// Hash routes: #/  #/shop  #/shop/<id>  #/collection  #/collection/<id>  #/rewards  #/admin
function parse() {
  const [, view = '', id] = window.location.hash.replace(/^#/, '').split('/')
  const v = ['shop', 'collection', 'rewards', 'admin'].includes(view) ? view : 'home'
  return { view: v, id: v === 'shop' || v === 'collection' ? (id ? decodeURIComponent(id) : null) : null }
}

export function useRoute() {
  const [route, setRoute] = useState(parse)
  useEffect(() => {
    const on = () => setRoute(parse())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  const go = useCallback((view, id) => {
    const next = view === 'home' ? '#/' : `#/${view}${id ? '/' + encodeURIComponent(id) : ''}`
    if (window.location.hash !== next) window.location.hash = next
  }, [])
  return [route, go]
}

export const shareURL = (view, id) => `${window.location.origin}${window.location.pathname}#/${view}/${encodeURIComponent(id)}`
