// Sound: a small synthesised set, no audio files. Quiet by design (this is a book, not an arcade).
//
//   install(world) → world.audio
//   audio.play(name, { gain = 1, rate = 1 })   one shot: ratchet (one pawl click), click, thunk, whoosh, splash, flog, creak, bell, chime, horn, pop, crack
//   audio.ratchet(rateHz)                      a winch's pawl clicks as a train, while grinding; ratchet(0) stops (it also stops by itself after 0.25 s without a call)
//   audio.loop('flog', level 0..1)             a sail shaking; loop('flog', 0) stops
//   audio.horn('short' | 'long')               one blast (about 1 s / 5 s)
//   audio.muted (get/set, kept in localStorage) · audio.onChange(fn) → off
// Ambience follows the world by itself: water lapping at the dock, wash and wind under sail (sim.out.speed,
// world.wind.kn). Nothing sounds before the first tap or key (browsers forbid it), when muted, in the
// studio beyond clicks, or while the tab is hidden.
const KEY = 'ocean-crew-primer:mute'

class Audio {
  constructor(world) {
    this.world = world
    this.ctx = null
    this._subs = new Set()
    let m = null
    try { m = localStorage.getItem(KEY) } catch { /* private mode */ }
    this._muted = m === '1'
    this._ratchetUntil = 0; this._ratchetRate = 0; this._ratchetNext = 0
    this._flog = 0
    if (typeof window === 'undefined' || !(window.AudioContext || window.webkitAudioContext)) return
    const first = () => { this._unlock(); removeEventListener('pointerdown', first, true); removeEventListener('keydown', first, true) }
    addEventListener('pointerdown', first, true); addEventListener('keydown', first, true)
    document.addEventListener('visibilitychange', () => this._gate())
    world.onTick((dt, t) => this._tick(dt, t))
  }

  get muted() { return this._muted }
  set muted(v) {
    this._muted = !!v
    try { localStorage.setItem(KEY, v ? '1' : '0') } catch { /* private mode */ }
    this._gate()
    for (const f of this._subs) f()
  }
  onChange(fn) { this._subs.add(fn); return () => this._subs.delete(fn) }
  get on() { return !!this.ctx && !this._muted && !document.hidden && this.ctx.state === 'running' }

  _unlock() {
    if (this.ctx) return
    const AC = window.AudioContext || window.webkitAudioContext
    const c = (this.ctx = new AC())
    this.master = c.createGain(); this.master.gain.value = this._muted ? 0 : 0.5
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 4
    this.master.connect(comp).connect(c.destination)
    // two seconds of noise, reused by everything
    const n = (this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)), d = n.getChannelData(0)
    let b = 0
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = b * 0.97 + w * 0.03; d[i] = w * 0.55 + b * 6 * 0.45 }
    // ambience: wind (band-passed noise, slowly wandering) and water (low-passed noise with a lapping pulse)
    this.amb = {
      wind: this._bed('bandpass', 420, 0.6),
      water: this._bed('lowpass', 520, 0.4),
      wash: this._bed('bandpass', 1500, 0.5),
    }
    this._gate()
  }
  _bed(type, freq, q) {
    const c = this.ctx, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
    src.buffer = this.noise; src.loop = true; src.playbackRate.value = 0.8 + Math.random() * 0.4
    f.type = type; f.frequency.value = freq; f.Q.value = q
    g.gain.value = 0
    src.connect(f).connect(g).connect(this.master); src.start()
    return { f, g }
  }
  _gate() {
    if (!this.ctx) return
    const quiet = this._muted || document.hidden
    this.master.gain.setTargetAtTime(quiet ? 0 : 0.5, this.ctx.currentTime, 0.05)
    if (quiet) { if (this.ctx.state === 'running') setTimeout(() => { if ((this._muted || document.hidden) && this.ctx.state === 'running') this.ctx.suspend() }, 250) }
    else if (this.ctx.state !== 'running') this.ctx.resume()
  }

  // ---------- building blocks ----------
  _noise(t, dur, { type = 'bandpass', f0 = 1000, f1 = f0, q = 1, gain = 0.3, attack = 0.005, rate = 1 }) {
    const c = this.ctx, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
    src.buffer = this.noise; src.playbackRate.value = rate
    f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    src.connect(f).connect(g).connect(this.master)
    src.start(t, Math.random() * 1.5, dur + 0.05)
  }
  _tone(t, dur, { type = 'sine', f0 = 440, f1 = f0, gain = 0.2, attack = 0.004, hold = 0 }) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain()
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack)
    if (hold) g.gain.setValueAtTime(gain, t + hold)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.05)
  }

  /** One-shot sound by name. */
  play(name, { gain = 1, rate = 1 } = {}) {
    if (!this.on) return
    const t = this.ctx.currentTime + 0.005, G = gain
    switch (name) {
      case 'ratchet': // one pawl dropping into a gear tooth
        this._noise(t, 0.018, { type: 'highpass', f0: 2600 * rate, gain: 0.2 * G, attack: 0.001 })
        this._tone(t, 0.03, { type: 'triangle', f0: 1900 * rate, f1: 900 * rate, gain: 0.07 * G, attack: 0.001 })
        break
      case 'click': // a clutch lever, a snap hook, a button
        this._noise(t, 0.03, { type: 'bandpass', f0: 3200 * rate, q: 2, gain: 0.22 * G, attack: 0.001 })
        this._tone(t, 0.05, { type: 'square', f0: 1200 * rate, f1: 500 * rate, gain: 0.04 * G, attack: 0.001 })
        break
      case 'thunk': // something heavy landing: a boom on its sheet, a fender, a hatch
        this._tone(t, 0.22, { f0: 130 * rate, f1: 48 * rate, gain: 0.5 * G, attack: 0.003 })
        this._noise(t, 0.09, { type: 'lowpass', f0: 900, f1: 200, gain: 0.25 * G, attack: 0.002 })
        break
      case 'whoosh': // rope running, a sail crossing, the camera never
        this._noise(t, 0.55 / rate, { type: 'bandpass', f0: 500, f1: 2400, q: 0.9, gain: 0.2 * G, attack: 0.2 / rate })
        break
      case 'splash':
        this._noise(t, 0.7, { type: 'bandpass', f0: 2600, f1: 500, q: 0.6, gain: 0.32 * G, attack: 0.012 })
        this._noise(t + 0.06, 1.1, { type: 'lowpass', f0: 900, f1: 250, gain: 0.16 * G, attack: 0.08 })
        break
      case 'flog': // one shake of sailcloth
        for (let i = 0; i < 4; i++) this._noise(t + i * (0.07 + Math.random() * 0.03), 0.07, { type: 'bandpass', f0: 500 + Math.random() * 700, q: 0.8, gain: (0.16 + Math.random() * 0.1) * G, attack: 0.004 })
        break
      case 'creak': { // a loaded rope easing round a drum
        const c = this.ctx, o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter()
        o.type = 'sawtooth'; o.frequency.setValueAtTime(92 * rate, t); o.frequency.linearRampToValueAtTime(74 * rate, t + 0.3)
        f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 4
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09 * G, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32)
        o.connect(f).connect(g).connect(this.master); o.start(t); o.stop(t + 0.4)
        break
      }
      case 'bell':
        for (const [m, a] of [[1, 0.22], [2.76, 0.1], [5.4, 0.05]]) this._tone(t, 1.6 / m ** 0.5, { f0: 880 * m * rate, gain: a * G, attack: 0.002 })
        break
      case 'chime': // a step's job is done: two soft notes, a ship's bell heard from the far end of the pontoon
        this._tone(t, 0.5, { f0: 660 * rate, gain: 0.07 * G, attack: 0.01 })
        this._tone(t + 0.11, 0.8, { f0: 990 * rate, gain: 0.06 * G, attack: 0.01 })
        break
      case 'horn': this.horn('short', G); break
      case 'crack': // a sail snapping full on the new tack
        this._noise(t, 0.05, { type: 'highpass', f0: 1800 * rate, gain: 0.38 * G, attack: 0.001 })
        this._noise(t + 0.012, 0.16, { type: 'bandpass', f0: 700 * rate, f1: 260, q: 0.8, gain: 0.3 * G, attack: 0.002 })
        this._tone(t, 0.1, { f0: 170 * rate, f1: 80, gain: 0.2 * G, attack: 0.002 })
        break
      case 'pop': // a lifejacket firing
        this._noise(t, 0.05, { type: 'highpass', f0: 1500, gain: 0.45 * G, attack: 0.001 })
        this._noise(t + 0.03, 0.6, { type: 'bandpass', f0: 3500, f1: 900, q: 0.7, gain: 0.2 * G, attack: 0.02 }) // gas rushing in
        this._tone(t, 0.12, { f0: 220, f1: 70, gain: 0.3 * G, attack: 0.002 })
        break
    }
  }

  /** A ship's whistle: 'short' is about one second, 'long' about five. */
  horn(kind = 'short', gain = 1) {
    if (!this.on) return
    const t = this.ctx.currentTime + 0.01, dur = kind === 'long' ? 4.6 : 1.0
    for (const [f, a, type] of [[156, 0.16, 'sawtooth'], [233, 0.1, 'sawtooth'], [311, 0.05, 'triangle']]) {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter()
      o.type = type; o.frequency.value = f
      lp.type = 'lowpass'; lp.frequency.value = 900
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a * gain, t + 0.09); g.gain.setValueAtTime(a * gain, t + dur - 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
      o.connect(lp).connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.05)
    }
  }

  /** Pawl clicks at `rateHz` for as long as this keeps being called (call it every frame while grinding). */
  ratchet(rateHz = 12) { this._ratchetRate = rateHz; this._ratchetUntil = rateHz > 0 ? this.world.time + 0.25 : 0 }
  /** A continuing sound at a level 0..1. Only 'flog' for now. */
  loop(name, level = 0) { if (name === 'flog') this._flog = Math.max(0, Math.min(1, level)) }

  _tick(dt, t) {
    if (!this.on) return
    const w = this.world, now = this.ctx.currentTime
    // winch pawls
    if (t < this._ratchetUntil && this._ratchetRate > 0) {
      this._ratchetNext -= dt
      if (this._ratchetNext <= 0) { this._ratchetNext = 1 / this._ratchetRate; this.play('ratchet', { gain: 0.8, rate: 0.9 + Math.random() * 0.2 }) }
    } else this._ratchetNext = 0
    // sails shaking: the learner's own boat luffing counts too
    const luff = Math.max(this._flog, (w.boat?.state?.main || w.boat?.state?.jib) ? Math.max(w.boat.vis?.mainLuff || 0, w.boat.vis?.jibLuff || 0) * 0.8 : 0)
    if (luff > 0.25 && w.env?.place !== 'studio') {
      this._flogNext = (this._flogNext || 0) - dt
      if (this._flogNext <= 0) { this._flogNext = 0.28 + Math.random() * 0.25 / luff; this.play('flog', { gain: 0.35 + 0.5 * luff }) }
    }
    // ambience
    const place = w.env?.place, out = place && place !== 'studio'
    const kn = out ? Math.min(30, w.wind?.kn || 0) : 0
    const sp0 = out ? Math.abs(w.boat?.moving ? w.boat.state.speed : w.sim?.active ? w.sim.out?.speed : 0) : 0
    const speed = Number.isFinite(sp0) ? Math.min(9, sp0) : 0 // astern is negative: wash follows |speed|
    const gust = 0.8 + 0.2 * Math.sin(t * 0.37) * Math.sin(t * 0.13 + 1)
    const A = this.amb
    A.wind.g.gain.setTargetAtTime((kn / 30) ** 1.3 * 0.2 * gust * (place === 'dock' ? 0.5 : 1), now, 0.4)
    A.wind.f.frequency.setTargetAtTime(300 + kn * 22 + 80 * Math.sin(t * 0.5), now, 0.5)
    const lap = out ? (0.5 + 0.5 * Math.sin(t * 1.9)) ** 3 * 0.6 + 0.4 : 0 // little waves slapping, then a pause
    A.water.g.gain.setTargetAtTime(out ? (place === 'dock' || place === 'bay' ? 0.1 : 0.06) * lap : 0, now, 0.15)
    A.wash.g.gain.setTargetAtTime((speed / 9) ** 1.4 * 0.16, now, 0.5)
  }
}

export function install(world) {
  if (!world.audio) world.audio = new Audio(world)
  return world.audio
}
