import * as THREE from 'three'
import {
  makeCoverCanvas, makeBackCanvas, makePagesCanvas, makePageCanvas, makeInsideCoverCanvas, makeGlowCanvas,
  paintImageCover, shade,
} from './covers.js'

export const BOOK = { w: 1, h: 1.5, d: 0.085 }
const CT = 0.012 // cover board thickness
const LT = 0.004 // leaf thickness
const BODY_D = BOOK.d - CT - LT - 0.002

// Geometry shared by every book. Cover and leaf are translated so their origin is the spine hinge.
const bodyGeo = new THREE.BoxGeometry(BOOK.w, BOOK.h, BODY_D)
const coverGeo = new THREE.BoxGeometry(BOOK.w, BOOK.h, CT).translate(BOOK.w / 2, 0, 0)
const leafGeo = new THREE.BoxGeometry(BOOK.w - 0.02, BOOK.h - 0.03, LT).translate((BOOK.w - 0.02) / 2, 0, 0)
const bagGeo = new THREE.BoxGeometry(BOOK.w + 0.07, BOOK.h + 0.06, BOOK.d + 0.035)

let pagesTexture = null
let glowTexture = null
const ease = (x) => x * x * (3 - 2 * x)
const clamp01 = (x) => Math.min(1, Math.max(0, x))

function canvasTexture(canvas, aniso) {
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = aniso
  t.minFilter = THREE.LinearMipmapLinearFilter
  return t
}

export class ComicBook {
  constructor(comic, aniso = 4) {
    this.comic = comic
    this.id = comic.id
    this.aniso = aniso
    this.phase = Math.random() * Math.PI * 2
    this.hover = 0
    this.tilt = { x: 0, y: 0 }
    this.tiltCur = { x: 0, y: 0 }
    this.openTarget = 0 // 0 closed, 1 cover open, 2 first leaf turned
    this.openCur = 0
    this.disposed = false
    this.pageTex = []
    this.tgt = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 0.001, sx: 0, sz: 0 }

    if (!pagesTexture) {
      pagesTexture = new THREE.CanvasTexture(makePagesCanvas())
      pagesTexture.colorSpace = THREE.SRGBColorSpace
      pagesTexture.wrapS = pagesTexture.wrapT = THREE.RepeatWrapping
    }

    this.coverCanvas = makeCoverCanvas(comic)
    this.frontTex = canvasTexture(this.coverCanvas, aniso)
    paintImageCover(comic, this.coverCanvas).then((changed) => {
      if (changed && !this.disposed) this.frontTex.needsUpdate = true
    })
    this.backTex = canvasTexture(makeBackCanvas(comic), aniso)

    const [bg] = comic.palette
    const spine = new THREE.MeshStandardMaterial({ color: new THREE.Color(shade(bg, -0.35)), roughness: 0.6 })
    const edge = new THREE.MeshStandardMaterial({ map: pagesTexture, roughness: 0.9 })
    const boardEdge = new THREE.MeshStandardMaterial({ color: new THREE.Color(shade(bg, -0.2)), roughness: 0.7 })
    const front = new THREE.MeshPhysicalMaterial({ map: this.frontTex, roughness: 0.55, clearcoat: 0.22, clearcoatRoughness: 0.45 })
    const back = new THREE.MeshStandardMaterial({ map: this.backTex, roughness: 0.55 })
    this.inside = new THREE.MeshStandardMaterial({ color: 0xefe4c8, roughness: 0.9 })
    this.page = [1, 2, 3].map(() => new THREE.MeshStandardMaterial({ color: 0xf3e9cf, roughness: 0.9 }))
    const paper = new THREE.MeshStandardMaterial({ color: 0xf0e6cb, roughness: 0.9 })
    this.mats = [spine, edge, boardEdge, front, back, this.inside, paper, ...this.page]

    this.body = new THREE.Mesh(bodyGeo, [edge, spine, edge, edge, this.page[2], back])
    this.body.position.z = BOOK.d / 2 - CT - LT - 0.002 - BODY_D / 2
    this.coverPivot = new THREE.Group()
    this.coverPivot.position.set(-BOOK.w / 2, 0, BOOK.d / 2 - CT / 2)
    this.cover = new THREE.Mesh(coverGeo, [boardEdge, spine, boardEdge, boardEdge, front, this.inside])
    this.coverPivot.add(this.cover)
    this.leafPivot = new THREE.Group()
    this.leafPivot.position.set(-BOOK.w / 2 + 0.005, 0, BOOK.d / 2 - CT - LT / 2)
    this.leaf = new THREE.Mesh(leafGeo, [paper, paper, paper, paper, this.page[0], this.page[1]])
    this.leafPivot.add(this.leaf)

    this.holder = new THREE.Group() // hover tilt + hover lift live here
    this.holder.add(this.body, this.coverPivot, this.leafPivot)
    this.meshes = [this.body, this.cover, this.leaf]
    for (const m of this.meshes) m.userData.book = this

    if (comic.bagged) {
      this.bagMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff, transparent: true, opacity: 0.13, roughness: 0.04, metalness: 0,
        clearcoat: 1, clearcoatRoughness: 0.03, depthWrite: false, envMapIntensity: 2.2,
      })
      this.bag = new THREE.Mesh(bagGeo, this.bagMat)
      this.bag.renderOrder = 3
      this.holder.add(this.bag)
    }

    this.group = new THREE.Group()
    this.group.add(this.holder)

    if (comic.rare) {
      glowTexture ??= new THREE.CanvasTexture(makeGlowCanvas())
      this.glowMat = new THREE.SpriteMaterial({
        map: glowTexture, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0.6,
      })
      this.glow = new THREE.Sprite(this.glowMat)
      this.glow.scale.set(3.3, 3.9, 1)
      this.glow.position.z = -0.35
      this.group.add(this.glow)
    }

    this.group.scale.setScalar(0.001)
    this.group.visible = false
  }

  /** Interior art is only drawn the first time somebody opens the book. */
  ensurePages() {
    if (this.pageTex.length) return
    const pages = [makePageCanvas(this.comic, 1), makePageCanvas(this.comic, 2), makePageCanvas(this.comic, 3)]
    pages.forEach((cv, i) => {
      const t = canvasTexture(cv, this.aniso)
      this.pageTex.push(t)
      this.page[i].map = t
      this.page[i].color.set(0xffffff)
      this.page[i].needsUpdate = true
    })
    const it = canvasTexture(makeInsideCoverCanvas(this.comic), this.aniso)
    this.pageTex.push(it)
    this.inside.map = it
    this.inside.color.set(0xffffff)
    this.inside.needsUpdate = true
  }

  setOpen(level) {
    if (level > 0) this.ensurePages()
    this.openTarget = level
  }

  /** Cover as a data URL (for the fly-to-cart animation). Null if the canvas is cross-origin tainted. */
  coverURL() {
    try {
      return this.coverCanvas.toDataURL('image/jpeg', 0.7)
    } catch {
      return null
    }
  }

  update(dt, t, calm) {
    this.openCur += (this.openTarget - this.openCur) * (1 - Math.exp(-(calm ? 30 : 4.5) * dt))
    if (Math.abs(this.openTarget - this.openCur) < 0.002) this.openCur = this.openTarget
    this.coverPivot.rotation.y = -2.78 * ease(clamp01(this.openCur))
    this.leafPivot.rotation.y = -2.62 * ease(clamp01(this.openCur - 1))
    if (this.bag) this.bag.visible = this.openCur < 0.04
    if (this.glow) this.glowMat.opacity = 0.5 + (calm ? 0 : 0.18 * Math.sin(t * 2 + this.phase))
  }

  dispose() {
    this.disposed = true
    this.frontTex.dispose()
    this.backTex.dispose()
    this.pageTex.forEach((t) => t.dispose())
    this.mats.forEach((m) => m.dispose())
    this.bagMat?.dispose()
    this.glowMat?.dispose()
  }
}
