// Things to tap and labels: HTML tags pinned to 3D points, and a glow on named parts of the boat.
//
//   spots.set([{ id, at, label, sub, state, dot, side, onTap }])   replace the hotspots
//       at:    'part:mast' (centre of a boat part) | 'a_masthead' (a boat anchor) | [x, y, z] world | { boat: [x, y, z] } boat frame
//              | Object3D | () => Vector3
//       state: 'idle' | 'pulse' (asks to be tapped) | 'done' | 'ghost' (faint) | 'on' (selected)
//       side:  where the text sits from the dot: 'r' (default) | 'l' | 't' | 'b'
//   spots.update(id, patch) · spots.clear()
//   spots.pin(id, at, content, { side, className }) / spots.unpin(id)    content: string or React node, not tappable
//   spots.highlight(['mast', 'boom'], { color = 0xffb020 }) / spots.highlight(null)
//   spots.onPart(fn(partName, hit) | null)        a tap on any named part of the boat (also fires the spot at 'part:<name>')
//   spots.onMiss(fn | null)                       a tap on nothing
//
// The React layer (SpotsLayer in Stage3D.jsx) renders the tags; this class moves them every frame.
import * as THREE from 'three'
import { ORDER } from './const.js'

export class Spots {
  constructor(world) {
    this.world = world
    this.items = []           // hotspots and pins, in one list
    this.version = 0
    this._subs = new Set()
    this._els = new Map()     // id → HTMLElement (set by the React layer)
    this._hl = []             // glow meshes
    this._partFn = null; this._missFn = null
    this._ray = new THREE.Raycaster()
    this._ray.layers.enable(1) // batched boat parts live on layer 1 (merge.js)
    world.onTick((dt, t) => this._tick(dt, t), ORDER.spots)
    world.canvas.addEventListener('click', (e) => this._click(e))
    world.canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') this._hover(e) })
  }
  subscribe = (f) => { this._subs.add(f); return () => this._subs.delete(f) }
  snapshot = () => this.version
  _changed() { this.version++; for (const f of this._subs) f() }

  reset() { this.items = []; this._partFn = null; this._missFn = null; this.highlight(null); this._changed() }
  clear() { this.items = this.items.filter((i) => i.pin); this._changed() }
  set(list) {
    this.items = [...this.items.filter((i) => i.pin), ...list.map((s) => ({ state: 'idle', dot: true, ...s }))]
    this._changed()
  }
  update(id, patch) { const i = this.items.find((x) => x.id === id); if (i) { Object.assign(i, patch); this._changed() } }
  pin(id, at, content, opts = {}) {
    this.items = this.items.filter((i) => i.id !== id)
    this.items.push({ id, at, content, pin: true, ...opts })
    this._changed()
  }
  unpin(id) { const n = this.items.length; this.items = this.items.filter((i) => i.id !== id); if (n !== this.items.length) this._changed() }
  onPart(fn) { this._partFn = fn }
  onMiss(fn) { this._missFn = fn }

  /** World position of an `at` (false if it cannot be found yet, e.g. the model is still loading). */
  locate(at, out) {
    const b = this.world.boat
    if (typeof at === 'function') { const v = at(out); return v ? out.copy(v) : false }
    if (typeof at === 'string') {
      if (at.startsWith('part:')) {
        const o = b?.part?.(at.slice(5)); if (!o) return false
        if (!o.userData._centre) { o.updateWorldMatrix(true, true); const box = new THREE.Box3().setFromObject(o); o.userData._centre = o.worldToLocal(box.getCenter(new THREE.Vector3())) }
        return o.localToWorld(out.copy(o.userData._centre))
      }
      return b?.anchor?.(at, out) || false
    }
    if (Array.isArray(at)) return out.set(at[0], at[1], at[2])
    if (at?.isObject3D) return at.getWorldPosition(out)
    if (at?.isVector3) return out.copy(at)
    if (at?.boat) { out.set(at.boat[0], at.boat[1], at.boat[2]); return b?.group ? b.group.localToWorld(out) : out }
    return false
  }

  _tick(dt, t) {
    const w = this.world, cam = w.camera, W = w.width, H = w.height
    for (const it of this.items) {
      const el = this._els.get(it.id)
      if (!el) continue
      const p = this.locate(it.at, _p)
      if (!p) { el.style.visibility = 'hidden'; continue }
      p.project(cam)
      const behind = p.z > 1 || p.z < -1
      const x = (p.x * 0.5 + 0.5) * W, y = (-p.y * 0.5 + 0.5) * H
      if (behind || x < -40 || x > W + 40 || y < -40 || y > H + 40) { el.style.visibility = 'hidden'; continue }
      el.style.visibility = ''
      el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`
      it._x = x; it._y = y
    }
    this._layout(W, H)
    // One tag every few frames is checked against the boat: a tag whose point is behind the hull or a sail fades back
    // (it stays tappable). `occlude: false` on an item keeps it at full strength.
    if (this.items.length && (this._occN = (this._occN || 0) + 1) % 5 === 0 && w.boat?.group?.visible) {
      const it = this.items[(this._occI = ((this._occI || 0) + 1) % this.items.length)], el = it && this._els.get(it.id)
      if (el && it.occlude !== false && el.style.visibility !== 'hidden' && this.locate(it.at, _p)) {
        const d = _p.distanceTo(cam.position)
        _occ.set(cam.position, _q.copy(_p).sub(cam.position).normalize()); _occ.far = d - Math.max(0.35, d * 0.03); _occ.near = cam.near
        const own = typeof it.at === 'string' && it.at.startsWith('part:') ? w.boat.part?.(it.at.slice(5)) : it.at?.isObject3D ? it.at : null // a part never hides its own tag
        const inOwn = (o) => { for (; o; o = o.parent) if (o === own) return true; return false }
        const hit = _occ.intersectObject(w.boat.group, true).some((h) => !h.object.userData._hl && h.object.visible !== false && !h.object.isLine && !h.object.material?.transparent && !(own && inOwn(h.object)))
        if (el._occ !== hit) { el._occ = hit; el.classList.toggle('w3d-occluded', hit) }
      } else if (el && el._occ && it.occlude === false) { el._occ = false; el.classList.remove('w3d-occluded') }
    }
    if (this._hlWant && !this._hlWant.done && t - (this._hlTry || 0) > 0.3) { this._hlTry = t; this.highlight(this._hlWant.parts, this._hlWant) }
    if (this._hl.length) {
      this._hlLine.uniforms.uRes.value.set(W, H)
      const k = 0.5 + 0.5 * Math.sin(t * 4.2)
      this._hlTint.opacity = 0.2 + 0.22 * k
      this._hlLine.uniforms.uK.value = 0.75 + 0.25 * k
    }
  }

  // ---------- tags keep clear of the edges and of each other ----------
  // Each frame: a tag flips to the side that has room, is pushed back inside the picture (the dot stays on its point),
  // and tags that would lie on top of one another are nudged apart; one that still has no room folds to its dot
  // (hover, focus or selecting it brings the text back). Selected ('on') and pulsing spots get their place first.
  _layout(W, H) {
    const els = this._els, list = _lay; list.length = 0
    const remeasure = this._layV !== this.version || (this._layN = (this._layN || 0) + 1) % 45 === 0
    this._layV = this.version
    for (const it of this.items) {
      const el = els.get(it.id)
      if (!el || el.style.visibility === 'hidden') continue
      const body = el._body || (el._body = el.querySelector('.w3d-tag, .w3d-pin-body'))
      if (!body) continue
      if (remeasure || !el._bw) { el._bw = body.offsetWidth; el._bh = body.offsetHeight }
      if (!el._bw) continue
      list.push(it)
    }
    if (!list.length) return
    list.sort((a, b) => _rank(a) - _rank(b))
    const placed = _rects; let n = 0
    const M = 3
    // a hint lying over the picture is in the way as well
    if (remeasure) {
      this._hint = null
      const cv = this.world.canvas, hint = cv.closest('.w3d')?.querySelector('.w3d-hint')
      if (hint && getComputedStyle(hint).position === 'absolute') {
        const a = cv.getBoundingClientRect(), b = hint.getBoundingClientRect()
        if (b.width && b.right > a.left && b.left < a.right && b.bottom > a.top && b.top < a.bottom) this._hint = [b.left - a.left, b.top - a.top, b.right - a.left, b.bottom - a.top]
      }
    }
    if (this._hint) { const r = placed[n] || (placed[n] = [0, 0, 0, 0]); for (let i = 0; i < 4; i++) r[i] = this._hint[i]; n++ }
    // the dots themselves are in the way too (a tag never sits on another spot's dot)
    for (const it of this.items) {
      if (it.pin || it.dot === false || it._x == null) continue
      const el = els.get(it.id)
      if (!el || el.style.visibility === 'hidden') continue
      const r = placed[n] || (placed[n] = [0, 0, 0, 0]); r[0] = it._x - 7; r[1] = it._y - 7; r[2] = it._x + 7; r[3] = it._y + 7; n++
    }
    for (const it of list) {
      const el = els.get(it.id), w = el._bw, h = el._bh, x = it._x, y = it._y
      const off = it.pin ? 10 : 13
      let side = it.side || 'r'
      if (it.className && it.className.includes('w3d-fxlabel')) side = it.side === 't' ? 'ct' : 'c'
      else if (!it.pin && it.dot === false) side = 'c'
      // flip left / right to the side with room
      if (!it.side) {
        const flip = x + off + w > W - M && x - off - w >= M ? true : x + off + w <= W - M ? false : x > W / 2
        if (el._flip !== flip) { el._flip = flip; el.classList.toggle('w3d-flip', flip) }
        if (flip) side = 'l'
      }
      let l, t
      if (side === 'r') { l = x + off; t = y - h / 2 } else if (side === 'l') { l = x - off - w; t = y - h / 2 }
      else if (side === 't') { l = x - w / 2; t = y - (it.pin ? 6 : off) - h } else if (side === 'b') { l = x - w / 2; t = y + off }
      else if (side === 'ct') { l = x - w / 2; t = y - h } else { l = x - w / 2; t = y - h / 2 }
      // back inside the picture
      let dx = l < M ? M - l : l + w > W - M ? W - M - (l + w) : 0
      let dy = t < M ? M - t : t + h > H - M ? H - M - (t + h) : 0
      if (w > W - 2 * M) dx = M - l
      let fold = false
      if (!(it.className && it.className.includes('w3d-fxlabel'))) {
        // clear of the tags already placed: try a nudge up or down, else fold
        const hit = (yy) => { for (let i = 0; i < n; i++) { const r = placed[i]; if (l + dx < r[2] + 2 && l + dx + w > r[0] - 2 && yy < r[3] + 2 && yy + h > r[1] - 2) return r } return null }
        if (hit(t + dy)) {
          let best = null
          for (const sign of [-1, 1]) {
            let c = t + dy
            for (let k = 0; k < 4; k++) { const r = hit(c); if (!r) break; c = sign < 0 ? r[1] - 3 - h : r[3] + 3 }
            if (c >= M && c + h <= H - M && Math.abs(c - t) <= h * 2.4 + 6 && !hit(c) && (best == null || Math.abs(c - t) < Math.abs(best - t))) best = c
          }
          if (best != null) dy = best - t
          else fold = !it.pin && it.state !== 'on'
        }
      }
      // no flicker: a tag changes between open and folded only after the answer has held for a while
      if (fold !== !!el._fold) { el._fc = (el._fc || 0) + 1; if (el._fc < 10 && el._fold != null) fold = !!el._fold; else el._fc = 0 } else el._fc = 0
      if (el._fold !== fold) { el._fold = fold; el.classList.toggle('w3d-tag-fold', fold) }
      const sx = Math.round(dx), sy = Math.round(dy)
      if (el._sx !== sx) { el._sx = sx; el._body.style.setProperty('--tx', sx + 'px') }
      if (el._sy !== sy) { el._sy = sy; el._body.style.setProperty('--ty', sy + 'px') }
      if (!fold) { const r = placed[n] || (placed[n] = [0, 0, 0, 0]); r[0] = l + dx; r[1] = t + dy; r[2] = l + dx + w; r[3] = t + dy + h; n++ }
    }
  }

  // ---------- glow on boat parts ----------
  highlight(parts, { color = 0xffb020 } = {}) {
    for (const m of this._hl) m.removeFromParent()
    this._hl = []
    this._hlWant = parts ? { parts: [].concat(parts), color } : null
    if (!parts) return
    const b = this.world.boat
    if (!b?.part) return
    if (!this._hlTint) {
      this._hlTint = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: false, toneMapped: false })
      // an outline: the part's back faces pushed outwards by a few pixels
      this._hlLine = new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color() }, uPx: { value: 3 }, uK: { value: 1 }, uRes: { value: new THREE.Vector2(1, 1) } },
        vertexShader: `uniform float uPx; uniform vec2 uRes;
          void main(){ vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            vec3 n = normalize(mat3(projectionMatrix) * (normalMatrix * normal));
            p.xy += normalize(n.xy + 1e-5) * uPx * 2.0 / uRes * p.w; gl_Position = p; }`,
        fragmentShader: `uniform vec3 uColor; uniform float uK; void main(){ gl_FragColor = vec4(uColor, uK); }`,
        side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, toneMapped: false,
      })
    }
    this._hlTint.color.set(color); this._hlLine.uniforms.uColor.value.set(color)
    for (const name of this._hlWant.parts) {
      const o = b.part(name)
      if (!o) continue
      o.traverse((m) => {
        if (!m.isMesh || m.userData._hl) return
        for (const mat of [this._hlLine, this._hlTint]) {
          const g = new THREE.Mesh(m.geometry, mat)
          g.userData._hl = true; g.raycast = () => {}; g.renderOrder = 5; g.frustumCulled = m.frustumCulled
          m.add(g); this._hl.push(g)
        }
      })
    }
    this._hlWant.done = this._hl.length > 0
  }

  // ---------- taps on the 3D boat ----------
  _pick(e) {
    const b = this.world.boat
    if (!b?.group) return null
    const r = this.world.canvas.getBoundingClientRect()
    _m.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    this._ray.setFromCamera(_m, this.world.camera)
    this._ray.params.Line = { threshold: 0.05 }
    const hits = this._ray.intersectObject(b.group, true)
    for (const hit of hits) {
      if (hit.object.userData._hl || hit.object.visible === false) continue
      // up from the mesh to the node that is a named part (the model's own list when it has one; never an exporter's "mesh_12")
      const list = b.dims?.parts
      for (let o = hit.object; o && o !== b.group.parent; o = o.parent) {
        if (o.userData.part) return { name: o.userData.part, hit }
        if (!o.name || o.name.startsWith('a_') || b.part?.(o.name) !== o) continue
        if (list ? list.includes(o.name) : !/^(mesh|node|object)[_\d]/i.test(o.name)) return { name: o.name, hit }
      }
    }
    return null
  }
  _click(e) {
    if (this.world.cam?.dragged) return
    const p = this._pick(e)
    if (!p) { this._missFn?.(); return }
    const spot = this.items.find((i) => i.at === 'part:' + p.name && i.onTap)
    spot?.onTap(spot)
    this._partFn?.(p.name, p.hit)
  }
  _hover(e) {
    if (!this._partFn && !this.items.some((i) => i.onTap && typeof i.at === 'string' && i.at.startsWith('part:'))) { if (this._cur) { this._cur = false; this.world.canvas.style.cursor = '' } return }
    if (e.buttons) return
    const now = performance.now(); if (now - (this._hv || 0) < 60) return; this._hv = now
    const p = this._pick(e)
    const on = !!p && (!!this._partFn || this.items.some((i) => i.at === 'part:' + p.name && i.onTap))
    if (on !== this._cur) { this._cur = on; this.world.canvas.style.cursor = on ? 'pointer' : '' }
  }
}
const _lay = [], _rects = []
const _RANK = { on: 0, pulse: 2, idle: 3, done: 4, ghost: 5 }
const _rank = (it) => (it.pin ? 1 : _RANK[it.state] ?? 3)
const _p = new THREE.Vector3(), _m = new THREE.Vector2(), _q = new THREE.Vector3(), _occ = new THREE.Raycaster()
_occ.layers.enable(1)
