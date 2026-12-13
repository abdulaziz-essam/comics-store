import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { en, ar } from './dict.js'

const DICTS = { en, ar }
const Ctx = createContext(null)

export function I18nProvider({ children }) {
  const [lang, setLang] = useState(() => (localStorage.getItem('longbox-lang') === 'ar' ? 'ar' : 'en'))

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    localStorage.setItem('longbox-lang', lang)
  }, [lang])

  const t = useCallback(
    (key, vars) => {
      let s = DICTS[lang][key] ?? en[key] ?? key
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v)
      return s
    },
    [lang]
  )
  const fmtDate = useCallback(
    (d, opts = { year: 'numeric', month: 'short', day: 'numeric' }) => {
      const date = d instanceof Date ? d : new Date(d)
      return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(lang === 'ar' ? 'ar-u-nu-latn' : 'en-US', opts)
    },
    [lang]
  )
  const value = useMemo(() => ({ lang, setLang, t, fmtDate, rtl: lang === 'ar' }), [lang, t, fmtDate])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useI18n = () => useContext(Ctx)
