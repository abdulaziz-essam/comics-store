import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react'
import { Stage } from '../three/Stage.js'
import { assetURL } from '../lib/api.js'

const fontsReady = () =>
  Promise.race([
    Promise.all([document.fonts.load('64px Bangers'), document.fonts.load('700 20px "Space Grotesk"')]).catch(() => {}),
    new Promise((r) => setTimeout(r, 1800)),
  ])

// Only fields that change how a book looks. Stock/price changes must not rebuild the whole scene.
const visualKey = (comics) =>
  comics
    .map((c) => [c.id, c.title, c.subtitle, c.issue, c.palette?.join(), c.style, c.image, c.art, c.isNew, c.rare, c.bagged, c.release].join('~'))
    .join('|')

/**
 * Hosts the three.js Stage. All store state flows in as props; the Stage talks back only through
 * the handler callbacks and the imperative handle (project / coverURL / nudge).
 */
const Canvas3D = forwardRef(function Canvas3D(
  { comics, order, mode, base, selectedId, open, panelPx, rtl, theme, bgStyle, character, paused, handlers, onReady, onError },
  ref
) {
  const hostRef = useRef(null)
  const stageRef = useRef(null)
  const handlersRef = useRef(handlers)
  handlersRef.current = handlers
  const comicsRef = useRef(comics)
  comicsRef.current = comics
  const key = useMemo(() => visualKey(comics), [comics])

  useImperativeHandle(ref, () => ({
    project: (id) => stageRef.current?.project(id) ?? null,
    coverURL: (id) => stageRef.current?.coverURL(id) ?? null,
    nudge: (f, s) => stageRef.current?.nudge(f, s),
  }))

  useEffect(() => {
    let stage
    try {
      stage = new Stage(hostRef.current, {
        onSelect: (id) => handlersRef.current.onSelect(id),
        onBackground: () => handlersRef.current.onBackground(),
        onHover: (c) => handlersRef.current.onHover(c),
        onPointer: (x, y) => handlersRef.current.onPointer(x, y),
        onQuickAdd: (id) => handlersRef.current.onQuickAdd(id),
        onCounter: () => handlersRef.current.onCounter(),
      })
    } catch (err) {
      console.warn('WebGL unavailable', err)
      onError?.(err)
      return
    }
    stageRef.current = stage
    return () => {
      stage.dispose()
      stageRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!comicsRef.current.length) return
    let cancelled = false
    fontsReady().then(() => {
      if (cancelled || !stageRef.current) return
      stageRef.current.setComics(comicsRef.current.map((c) => ({ ...c, image: assetURL(c.image) })))
      onReady?.()
    })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  useEffect(() => void stageRef.current?.setRtl(rtl), [rtl])
  useEffect(() => void stageRef.current?.setOrder(order), [order, key])
  useEffect(() => void stageRef.current?.setPanel(panelPx), [panelPx])
  useEffect(() => {
    stageRef.current?.setMode(mode, base)
    stageRef.current?.setSelected(selectedId)
  }, [mode, base, selectedId, key])
  useEffect(() => void stageRef.current?.setOpen(open), [open, selectedId])
  useEffect(() => void stageRef.current?.setPaused(paused), [paused])
  useEffect(() => void stageRef.current?.setTheme(theme), [theme])
  useEffect(() => void stageRef.current?.setBgStyle(bgStyle), [bgStyle])
  useEffect(() => void stageRef.current?.setCharacter(character), [character])

  return <div ref={hostRef} className="stage" aria-hidden="true" />
})

export default Canvas3D
