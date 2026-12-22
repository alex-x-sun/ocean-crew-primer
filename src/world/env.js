// The place the boat is in: sky, light, sea, and the scenery of each place (dock, open sea, bay, studio).
// The canvas is transparent over the page; the sky is clear at the horizon and the sea fades out with
// distance, so the scene melts into the paper.
//
//   env.set({ place, time, xray })      place: 'sea' | 'dock' | 'bay' | 'studio' · time: 'day' | 'dusk' | 'night' · xray 0..1
//   env.seaHeight(x, z, t?)             height of the water surface (the same waves the shader draws)
//   env.seabedY(x, z)                   bay only: height of the bottom (negative); elsewhere -40
//   env.dockCleats                      Vector3[]: tops of the four pontoon cleats ('dock' only, else [])
//   env.dock = { edgeX, deckY, z0, z1 } where the pontoon is
//   env.sunDir                          unit vector towards the sun
import * as THREE from 'three'
import { bakeStatic } from './merge.js'
import { PAPER, D2R, ORDER, bearingVec, clamp, lerp } from './const.js'

const NW = 5
// wavelength (m), relative height, direction offset from downwind (deg), phase
const WAVES = [[38, 1, 0, 0], [21, 0.55, 18, 1.7], [12.5, 0.3, -27, 4.1], [6.7, 0.15, 41, 2.6], [3.6, 0.075, -58, 5.3]]

const TIMES = {
  day: { zenith: 0x93c2ec, horizon: 0xf1ece1, skyA: [0.0, 0.85], sun: 0xfff0da, sunI: 3.3, hemiSky: 0xe4eefa, hemiGround: 0xbfae93, hemiI: 1.15,
    deep: 0x0d5074, shallow: 0x3192b2, fog: PAPER, expo: 1.0, sunAz: 150, sunEl: 50, envI: 0.9, opaque: 0, stars: 0 },
  dusk: { zenith: 0x7f93c4, horizon: 0xf7cfa4, skyA: [0.25, 0.95], sun: 0xffc48a, sunI: 2.6, hemiSky: 0xcfd3ee, hemiGround: 0xb89a84, hemiI: 0.9,
    deep: 0x24587c, shallow: 0x6f9cb4, fog: 0xf1d9c0, expo: 0.95, sunAz: 255, sunEl: 14, envI: 0.8, opaque: 0, stars: 0 },
  night: { zenith: 0x081226, horizon: 0x1a2b4d, skyA: [1, 1], sun: 0xc4d4ff, sunI: 2.6, hemiSky: 0x6f86c4, hemiGround: 0x232f4a, hemiI: 2.4,
    deep: 0x0b2743, shallow: 0x1f4f74, fog: 0x121f3a, expo: 1.25, sunAz: 120, sunEl: 38, envI: 0.5, opaque: 1, stars: 1 },
}
const PLACES = {
  sea: { amp: (kn) => 0.05 + 0.012 * kn, fog: [1.6, 60, 4.0, 260], opacity: 0.95, fade: [2.4, 26, 5.2, 70] },
  dock: { amp: () => 0.018, fog: [1.05, 2, 2.4, 50], opacity: 0.9, fade: [2.0, 22, 4.4, 60] },
  bay: { amp: () => 0.03, fog: [1.6, 60, 4.2, 300], opacity: 0.74, fade: [3.0, 60, 6, 170], deep: 0x1f8fa8, shallow: 0x63c4c0 },
  studio: { amp: () => 0, fog: [4, 200, 8, 900], opacity: 0, fade: [1, 1, 2, 2] },
}

const skyVert = /* glsl */`varying vec3 vDir; void main(){ vDir = position; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w * 0.99999; }`
const skyFrag = /* glsl */`
uniform vec3 uZenith, uHorizon, uSunDir, uSunCol; uniform vec2 uAlpha; uniform float uOpaque, uStars, uTime, uClouds;
varying vec3 vDir;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<4;i++){ s += a*noise(p); p = p*2.03 + 7.1; a *= 0.5; } return s; }
void main(){
  vec3 d = normalize(vDir);
  float e = d.y;
  float k = smoothstep(0.0, 0.5, e);
  vec3 col = mix(uHorizon, uZenith, pow(k, 0.8));
  float a = mix(uAlpha.x, uAlpha.y, smoothstep(0.0, 0.24, e));
  // soft brushed clouds, low in the sky
  if (uClouds > 0.0 && e > 0.02) {
    vec2 q = d.xz / (e + 0.22) * 1.25 + vec2(uTime * 0.004, 0.0);
    float c = smoothstep(0.52, 0.8, fbm(q)) * smoothstep(0.03, 0.2, e) * (1.0 - smoothstep(0.5, 0.9, e)) * uClouds;
    col = mix(col, mix(vec3(1.0, 0.985, 0.96), uSunCol, 0.15), c * 0.85);
    a = max(a, c * 0.8);
  }
  float s = max(dot(d, uSunDir), 0.0);
  col += uSunCol * (pow(s, 600.0) * 1.4 + pow(s, 24.0) * 0.10);
  a = max(a, pow(s, 40.0) * 0.6);
  if (uStars > 0.0) {
    vec2 g = vec2(atan(d.z, d.x) * 90.0, asin(clamp(d.y, -1.0, 1.0)) * 140.0);
    vec2 c = floor(g); float h = hash(c);
    vec2 o = fract(g) - 0.5 - (vec2(hash(c + 3.1), hash(c + 7.7)) - 0.5) * 0.7;
    float tw = 0.75 + 0.25 * sin(uTime * (1.0 + h * 3.0) + h * 40.0);
    col += vec3(0.9, 0.93, 1.0) * step(0.93, h) * smoothstep(0.16, 0.0, length(o)) * tw * smoothstep(-0.02, 0.15, e);
  }
  if (e < 0.0) { col = mix(uHorizon, uHorizon * 0.55, smoothstep(0.0, -0.4, e)); a = uOpaque; }
  a = max(a, uOpaque);
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`

export class Env {
  constructor(world) {
    this.world = world
    this.place = 'sea'; this.time = 'day'
    this.xray = 0; this._xray = 0
    this.dockCleats = []
    this.dock = null
    this.sunDir = new THREE.Vector3(0, 1, 0)
    this.group = new THREE.Group(); this.group.name = 'env'
    world.scene.add(this.group)
    this._waves = WAVES.map(() => ({ dx: 0, dz: 1, k: 1, a: 0, w: 1, ph: 0 }))
    this._buildSky()
    this._buildLights()
    this._buildSea()
    this.scenery = new THREE.Group(); this.group.add(this.scenery)
    this._places = {}
    world.scene.fog = new THREE.Fog(PAPER, 80, 300)
    this._amp = 0
    world.onTick((dt, t) => this._tick(dt, t), ORDER.env)
  }

  reset(spec) { this.set(spec, true) }
  set({ place, time, xray, wind } = {}, now = false) {
    if (wind) Object.assign(this.world.wind, wind)
    if (xray != null) { this.xray = clamp(xray, 0, 1); if (now) this._xray = this.xray }
    if (time && (time !== this.time || !this._timeSet)) { this.time = TIMES[time] ? time : 'day'; this._applyTime() }
    if (place && (place !== this.place || !this._placeSet)) { this.place = PLACES[place] ? place : 'sea'; this._applyPlace() }
    if (now) { this._amp = PLACES[this.place].amp(this.world.wind.kn); this._updateWaves() }
  }

  // ---------- sky ----------
  _buildSky() {
    const u = (this._skyU = {
      uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSunDir: { value: this.sunDir }, uSunCol: { value: new THREE.Color() },
      uAlpha: { value: new THREE.Vector2(0, 0.85) }, uOpaque: { value: 0 }, uStars: { value: 0 }, uTime: { value: 0 }, uClouds: { value: 1 },
    })
    const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: skyVert, fragmentShader: skyFrag, side: THREE.BackSide, transparent: true, depthWrite: false, depthTest: true, fog: false })
    const sky = (this.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), m))
    sky.renderOrder = -100; sky.frustumCulled = false; sky.name = 'sky'
    this.group.add(sky)
  }

  // ---------- light ----------
  _buildLights() {
    const sun = (this.sun = new THREE.DirectionalLight(0xffffff, 3))
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.bias = -0.0005
    sun.shadow.normalBias = 0.035
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xaaaaaa, 1)
    this.group.add(sun, sun.target, this.hemi)
    this._shadowHalf = 0
  }
  setShadowSize(n) {
    this.sun.shadow.mapSize.set(n, n)
    this.sun.shadow.map?.dispose(); this.sun.shadow.map = null
  }
  _fitShadow() {
    const L = this.world.boat?.dims?.loa || 12.4
    const half = this.place === 'studio' ? 2.2 : Math.max(16, L * 1.55)
    if (half === this._shadowHalf) return
    this._shadowHalf = half
    const c = this.sun.shadow.camera
    c.left = -half; c.right = half; c.top = half; c.bottom = -half; c.near = 1; c.far = 220
    c.updateProjectionMatrix()
  }

  _applyTime() {
    this._timeSet = true
    const T = TIMES[this.time], u = this._skyU
    u.uZenith.value.set(T.zenith); u.uHorizon.value.set(T.horizon); u.uSunCol.value.set(T.sun)
    u.uAlpha.value.set(T.skyA[0], T.skyA[1]); u.uOpaque.value = T.opaque; u.uStars.value = T.stars
    u.uClouds.value = this.time === 'night' ? 0.25 : 1
    const az = T.sunAz * D2R, el = T.sunEl * D2R
    this.sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el))
    this.sun.color.set(T.sun); this.sun.intensity = T.sunI
    this.hemi.color.set(T.hemiSky); this.hemi.groundColor.set(T.hemiGround); this.hemi.intensity = T.hemiI
    this.world.scene.fog.color.set(T.fog)
    this.world.renderer.toneMappingExposure = T.expo
    this.world.scene.environmentIntensity = T.envI
    this._makeEnvMap()
    this._seaColours()
    this._under = null
    this.world._emit?.()
  }
  // Reflections: a small opaque copy of the sky (and a sea-coloured floor), prefiltered.
  _makeEnvMap() {
    const T = TIMES[this.time]
    const r = this.world.renderer
    const pm = (this._pmrem ||= new THREE.PMREMGenerator(r))
    const sc = new THREE.Scene()
    const u = THREE.UniformsUtils.clone(this._skyU)
    u.uAlpha.value.set(1, 1); u.uOpaque.value = 1; u.uStars.value = 0; u.uSunDir.value = this.sunDir.clone()
    u.uHorizon.value.set(T.horizon).lerp(new THREE.Color(T.zenith), 0.25)
    const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: skyVert, fragmentShader: skyFrag.replace('#include <colorspace_fragment>', ''), side: THREE.BackSide, depthTest: false })
    const s = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), m)
    const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(T.deep).lerp(new THREE.Color(T.horizon), 0.35) }))
    floor.rotation.x = -Math.PI / 2; floor.position.y = -1.2
    sc.add(s, floor)
    const old = this._envRT
    this._envRT = pm.fromScene(sc, 0.03)
    this.world.scene.environment = this._envRT.texture
    old?.dispose(); m.dispose(); s.geometry.dispose(); floor.geometry.dispose(); floor.material.dispose()
  }

  // ---------- sea ----------
  _buildSea() {
    // A square sheet, fine in the middle and coarse far out; it slides with the camera's focus.
    const N = 150, R = 620
    const pos = new Float32Array((N + 1) * (N + 1) * 3), idx = []
    const f = (u) => R * (0.085 * u + 0.915 * u * u * u)
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const o = (j * (N + 1) + i) * 3
      pos[o] = f((i / N) * 2 - 1); pos[o + 1] = 0; pos[o + 2] = f((j / N) * 2 - 1)
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1
      idx.push(a, c, b, b, c, d)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setIndex(idx)
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), R * 1.5)
    const U = (this._seaU = {
      uTime: { value: 0 }, uWA: { value: WAVES.map(() => new THREE.Vector4()) }, uWB: { value: WAVES.map(() => new THREE.Vector2()) },
      uFocus: { value: new THREE.Vector2() }, uFade: { value: new THREE.Vector2(40, 120) }, uSeaOpacity: { value: 0.93 },
      uDeep: { value: new THREE.Color() }, uShallow: { value: new THREE.Color() }, uAmp: { value: 0.2 }, uRip: { value: 0.05 },
    })
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.14, metalness: 0.0, transparent: true, side: THREE.DoubleSide, fog: false, envMapIntensity: 0.42 })
    const WAVE_GLSL = /* glsl */`
      uniform float uTime; uniform vec4 uWA[${NW}]; uniform vec2 uWB[${NW}];
      float seaH(vec2 p){ float h = 0.0; for (int i = 0; i < ${NW}; i++){ h += uWA[i].w * sin(uWA[i].z * dot(uWA[i].xy, p) - uWB[i].x * uTime + uWB[i].y); } return h; }`
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U)
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\n${WAVE_GLSL}\nvarying vec2 vSeaXZ;`)
        .replace('#include <begin_vertex>', `vec3 transformed = vec3(position);
          vec2 seaP = (modelMatrix * vec4(position, 1.0)).xz; vSeaXZ = seaP; transformed.y += seaH(seaP);`)
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\n${WAVE_GLSL}
          varying vec2 vSeaXZ; uniform vec2 uFocus, uFade; uniform float uSeaOpacity, uAmp, uRip; uniform vec3 uDeep, uShallow;
          vec3 seaN(vec2 p, out float h){ float dx = 0.0, dz = 0.0; h = 0.0;
            for (int i = 0; i < ${NW}; i++){ float ph = uWA[i].z * dot(uWA[i].xy, p) - uWB[i].x * uTime + uWB[i].y; h += uWA[i].w * sin(ph);
              float c = uWA[i].w * uWA[i].z * cos(ph); dx += c * uWA[i].x; dz += c * uWA[i].y; }
            // wind ripples: two crossing trains of wavelets (about 1 m and 0.45 m), running downwind; the fine one fades with distance
            vec2 wd = uWA[0].xy, ws = vec2(-wd.y, wd.x);
            float near = 1.0 - smoothstep(25.0, 110.0, distance(p, uFocus));
            vec2 q = vec2(dot(p, wd), dot(p, ws));
            float a1 = q.x * 6.1 - uTime * 3.4 + 1.4 * sin(q.y * 1.7 + q.x * 0.33) + 0.8 * sin(q.y * 0.61 - uTime * 0.4);
            float a2 = q.x * 13.7 + q.y * 5.2 - uTime * 5.6 + 1.2 * sin(q.y * 3.9 - q.x * 0.8);
            float a3 = q.x * 2.3 - q.y * 1.1 - uTime * 1.9 + sin(q.y * 0.83);
            float g1 = cos(a1) * 0.55, g2 = cos(a2) * 0.4 * near, g3 = cos(a3) * 0.7;
            vec2 gr = wd * (g1 + g2 * 0.93 + g3 * 0.9) + ws * (g2 * 0.36 - g3 * 0.43 + 0.25 * cos(q.y * 4.4 + sin(q.x * 2.0) - uTime) * near);
            dx += uRip * gr.x * 1.6; dz += uRip * gr.y * 1.6;
            return normalize(vec3(-dx, 1.0, -dz)); }`)
        .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `float seaHt; vec3 seaNw = seaN(vSeaXZ, seaHt);
          float crest = clamp(seaHt / max(uAmp * 1.6, 0.001) * 0.5 + 0.5, 0.0, 1.0);
          float seaDist = distance(vSeaXZ, uFocus);
          float seaFade = 1.0 - smoothstep(uFade.x, uFade.y, seaDist);
          vec3 seaCol = mix(uDeep, uShallow, crest * 0.6 + 0.05);
          seaCol = mix(seaCol, uShallow, smoothstep(uFade.x * 0.4, uFade.y, seaDist) * 0.45);
          vec4 diffuseColor = vec4(seaCol, uSeaOpacity * seaFade);
          if (diffuseColor.a < 0.004) discard;`)
        .replace('#include <normal_fragment_maps>', `normal = normalize((viewMatrix * vec4(seaNw, 0.0)).xyz); if (!gl_FrontFacing) normal = -normal;`)
        // shadows lie lightly on water: the sails' shadow is a soft darkening, not a hard shape
        .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('directionalLightShadow.shadowIntensity', 'directionalLightShadow.shadowIntensity * 0.38'))
    }
    const sea = (this.sea = new THREE.Mesh(g, mat))
    sea.name = 'sea'; sea.receiveShadow = true; sea.renderOrder = 1; sea.frustumCulled = false
    this.group.add(sea)
  }
  _seaColours() {
    if (!this._seaU) return
    const T = TIMES[this.time], P = PLACES[this.place]
    const night = this.time === 'night'
    this._seaU.uDeep.value.set(!night && P.deep ? P.deep : T.deep)
    this._seaU.uShallow.value.set(!night && P.shallow ? P.shallow : T.shallow)
  }
  _updateWaves() {
    const down = this.world.wind.from + 180
    const v = _v
    WAVES.forEach(([len, rel, off, ph], i) => {
      bearingVec(down + off, v)
      const k = (Math.PI * 2) / len, w = Math.sqrt(9.81 * k) * 0.8, a = rel * this._amp * (this.world.reducedMotion ? 0.45 : 1)
      Object.assign(this._waves[i], { dx: v.x, dz: v.z, k, a, w, ph })
      this._seaU.uWA.value[i].set(v.x, v.z, k, a)
      this._seaU.uWB.value[i].set(w, ph)
    })
    this._seaU.uAmp.value = this._amp
    this._seaU.uRip.value = this.place === 'studio' ? 0 : (0.016 + Math.min(this.world.wind.kn, 25) * 0.0022) * (this.place === 'dock' ? 0.4 : this.place === 'bay' ? 0.6 : 1)
  }
  /** Height of the sea surface at a point (the same waves the shader draws). */
  seaHeight(x, z, t = this.world.time) {
    if (this.place === 'studio') return 0
    let h = 0
    for (const w of this._waves) h += w.a * Math.sin(w.k * (w.dx * x + w.dz * z) - w.w * t + w.ph)
    return h
  }
  seabedY(x, z) { return this.place === 'bay' ? bayBed(x, z) : -40 }

  // ---------- places ----------
  _applyPlace() {
    this._placeSet = true
    for (const k in this._places) this._places[k].visible = false
    if (!this._places[this.place]) {
      const g = this.place === 'dock' ? this._buildDock() : this.place === 'bay' ? buildBay() : this.place === 'studio' ? buildStudio() : new THREE.Group()
      this._places[this.place] = g; this.scenery.add(g)
    }
    this._places[this.place].visible = true
    const studio = this.place === 'studio'
    this.sea.visible = !studio
    this.sky.visible = !studio || this.time === 'night'
    this.dockCleats = this.place === 'dock' ? this._dockCleats : []
    if (this.place === 'dock') this._layDock()
    this._shadowHalf = 0; this._fitShadow()
    this._seaColours()
  }
  _buildDock() {
    const g = buildDock()
    this._dockCleats = g.userData.cleats
    return g
  }
  // The pontoon lies along the boat's port side, whatever the boat's beam.
  _layDock() {
    const beam = this.world.boat?.dims?.beam || 4.0
    const edge = -(beam / 2 + 0.45)
    const g = this._places.dock
    g.position.x = edge
    this.dock = { edgeX: edge, deckY: 0.55, z0: -14, z1: 14, width: 2.6 }
    g.userData.cleatLocal.forEach((p, i) => this._dockCleats[i].copy(p).setX(p.x + edge))
  }

  _tick(dt, t) {
    const w = this.world, P = PLACES[this.place]
    // waves build and die with the wind, slowly
    const amp = P.amp(w.wind.kn)
    if (Math.abs(amp - this._amp) > 1e-4 || this._windFrom !== w.wind.from) {
      this._amp = lerp(this._amp, amp, Math.min(1, dt * 0.8)); this._windFrom = w.wind.from; this._updateWaves()
    }
    if (this.place === 'dock' && w.boat?.dims && this._dockBeam !== w.boat.dims.beam) { this._dockBeam = w.boat.dims.beam; this._layDock(); this._shadowHalf = 0 }
    this._fitShadow()
    this._xray = Math.abs(this.xray - this._xray) < 0.002 ? this.xray : lerp(this._xray, this.xray, Math.min(1, dt * 4))
    const U = this._seaU
    U.uTime.value = t; this._skyU.uTime.value = t
    U.uSeaOpacity.value = lerp(P.opacity, 0.42, this._xray)
    this.sea.material.roughness = lerp(0.14, 0.7, this._xray)
    this.sea.material.envMapIntensity = lerp(0.42, 0.04, this._xray) // glassy: a blue pane, not a mirror of the sky
    // focus: where the camera looks; the sea sheet, its fade, the fog and the shadow follow it
    const f = w.cam?.focus || _v.set(0, 0, 0), d = w.cam?.distance || 30
    this.sea.position.set(Math.round(f.x / 2) * 2, 0, Math.round(f.z / 2) * 2)
    U.uFocus.value.set(f.x, f.z)
    U.uFade.value.set(P.fade[0] * d + P.fade[1], P.fade[2] * d + P.fade[3])
    const fog = w.scene.fog
    fog.near = P.fog[0] * d + P.fog[1]; fog.far = P.fog[2] * d + P.fog[3]
    this.sky.position.copy(w.camera.position); this.sky.scale.setScalar(w.camera.far * 0.9)
    // below the surface the page gives way to blue water
    const under = this.place !== 'studio' && w.camera.position.y < this.seaHeight(w.camera.position.x, w.camera.position.z, t) - 0.02
    if (under !== this._under) {
      this._under = under
      const T = TIMES[this.time], S = this._skyU
      if (under) {
        S.uOpaque.value = 1; S.uHorizon.value.copy(U.uShallow.value).lerp(_c.set(0xffffff), 0.25); S.uZenith.value.copy(U.uShallow.value).lerp(_c.set(0xffffff), 0.55); S.uClouds.value = 0
        fog.color.copy(U.uShallow.value).lerp(_c.set(0xffffff), 0.2)
      } else { S.uOpaque.value = T.opaque; S.uHorizon.value.set(T.horizon); S.uZenith.value.set(T.zenith); S.uClouds.value = this.time === 'night' ? 0.25 : 1; fog.color.set(T.fog) }
    }
    if (under) { fog.near = 8; fog.far = 60 + d * 4.5 }
    this.sun.target.position.set(f.x, 0, f.z)
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, 110)
  }
}
const _v = new THREE.Vector3(), _c = new THREE.Color()

// ---------- scenery builders ----------
function plankTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256
  const g = c.getContext('2d')
  g.fillStyle = '#b9a184'; g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 8; i++) {
    const y = i * 32
    g.fillStyle = ['#bfa98c', '#b39a7c', '#c4ae93', '#ad9577'][i % 4]; g.fillRect(0, y + 1, 256, 30)
    g.fillStyle = 'rgba(60,40,20,.55)'; g.fillRect(0, y, 256, 1.5)
    for (let k = 0; k < 26; k++) { g.fillStyle = `rgba(70,50,30,${0.03 + Math.random() * 0.06})`; g.fillRect(Math.random() * 256, y + 2 + Math.random() * 28, 30 + Math.random() * 90, 1) }
    g.fillStyle = 'rgba(50,40,30,.5)'; g.beginPath(); g.arc(12, y + 16, 1.6, 0, 7); g.arc(244, y + 16, 1.6, 0, 7); g.fill()
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  return t
}
/** A horn cleat about 0.32 m long, lying along Z, standing on y = 0. */
export function makeCleat(scale = 1) {
  const m = new THREE.MeshStandardMaterial({ color: 0xb9bfc6, roughness: 0.32, metalness: 0.9 })
  const g = new THREE.Group()
  const horn = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.27, 6, 12), m)
  horn.rotation.x = Math.PI / 2; horn.position.y = 0.075
  g.add(horn)
  for (const z of [-0.055, 0.055]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.07, 10), m); leg.position.set(0, 0.035, z); g.add(leg) }
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.012, 0.2), m); base.position.y = 0.006; g.add(base)
  g.traverse((o) => { o.castShadow = true; o.receiveShadow = true })
  g.scale.setScalar(scale)
  return g
}
function simpleBoat(len, color, mastH) {
  const g = new THREE.Group()
  const s = new THREE.Shape()
  const b = len * 0.16
  s.moveTo(0, -len / 2); s.bezierCurveTo(b * 1.1, -len * 0.2, b, len * 0.3, b * 0.8, len / 2); s.lineTo(-b * 0.8, len / 2); s.bezierCurveTo(-b, len * 0.3, -b * 1.1, -len * 0.2, 0, -len / 2)
  const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: len * 0.1, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2 }), new THREE.MeshStandardMaterial({ color, roughness: 0.5 }))
  hull.rotation.x = Math.PI / 2; hull.position.y = len * 0.1
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(b * 1.1, len * 0.035, len * 0.36), new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.6 }))
  cabin.position.set(0, len * 0.118, -len * 0.02)
  const spar = new THREE.MeshStandardMaterial({ color: 0xd9dcdf, roughness: 0.4, metalness: 0.6 })
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, mastH, 8), spar); mast.position.set(0, len * 0.1 + mastH / 2, -len * 0.1)
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, len * 0.38, 8), new THREE.MeshStandardMaterial({ color: 0x3d5a80, roughness: 0.8 })); boom.rotation.x = Math.PI / 2; boom.position.set(0, len * 0.1 + 1.3, len * 0.1)
  g.add(hull, cabin, mast, boom)
  g.traverse((o) => { o.castShadow = true })
  return g
}
function buildDock() {
  // Local frame: x = 0 is the pontoon's edge next to the boat; the pontoon extends to -x.
  const g = new THREE.Group(); g.name = 'dock'
  const W = 2.6, Y = 0.55, Z0 = -14, Z1 = 14
  const wood = plankTexture(); wood.repeat.set(1, (Z1 - Z0) / 1.6)
  const deckM = new THREE.MeshStandardMaterial({ map: wood, roughness: 0.85 })
  const sideM = new THREE.MeshStandardMaterial({ color: 0x8d7b68, roughness: 0.9 })
  const floatM = new THREE.MeshStandardMaterial({ color: 0x6f7780, roughness: 0.7 })
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa3ab, roughness: 0.45, metalness: 0.7 })
  const add = (mesh, x, y, z, shadow = true) => { mesh.position.set(x, y, z); mesh.castShadow = shadow; mesh.receiveShadow = true; g.add(mesh); return mesh }
  const pontoon = (x0, z0, w, l, tex) => {
    const top = add(new THREE.Mesh(new THREE.BoxGeometry(w, 0.09, l), [sideM, sideM, tex, sideM, sideM, sideM]), x0 - w / 2, Y - 0.045, z0 + l / 2)
    add(new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, 0.5, l - 0.14), floatM), x0 - w / 2, Y - 0.34, z0 + l / 2)
    add(new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.16, l + 0.04), sideM), x0 - w / 2, Y - 0.15, z0 + l / 2)
    return top
  }
  pontoon(0, Z0, W, Z1 - Z0, deckM)
  // rubbing strip on the edge
  add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, Z1 - Z0), new THREE.MeshStandardMaterial({ color: 0x2c3138, roughness: 0.9 })), 0.02, Y - 0.12, 0)
  // piles on the far side, with collars
  const pileM = new THREE.MeshStandardMaterial({ color: 0x5b6067, roughness: 0.6, metalness: 0.3 })
  for (const z of [-11, -3.5, 4, 11.5]) {
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 5.2, 14), pileM), -W - 0.2, 0.6, z)
    add(new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.2, 14), new THREE.MeshStandardMaterial({ color: 0xf1ece2, roughness: 0.6 })), -W - 0.2, 3.3, z)
    add(new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.045, 8, 18), steel), -W - 0.2, Y - 0.02, z).rotation.x = Math.PI / 2
  }
  // cleats on the edge next to the boat
  const local = [], cleats = []
  for (const z of [-9, -3, 3, 9]) {
    const c = makeCleat(1.15); c.position.set(-0.22, Y, z); g.add(c)
    local.push(new THREE.Vector3(-0.22, Y + 0.1, z)); cleats.push(new THREE.Vector3())
  }
  g.userData.cleatLocal = local; g.userData.cleats = cleats
  // a shore-power post and a ladder: small things that make it a marina
  const post = add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.05, 0.22), new THREE.MeshStandardMaterial({ color: 0xe9e4d8, roughness: 0.6 })), -W + 0.3, Y + 0.52, 6.2)
  add(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.24), new THREE.MeshStandardMaterial({ color: 0x2f86ce, roughness: 0.5 })), -W + 0.3, Y + 1.1, 6.2)
  post.name = 'shorepower'
  // the main walkway across the head of the berth, and neighbouring fingers with boats
  const wood2 = plankTexture(); wood2.repeat.set(1, 30); wood2.rotation = Math.PI / 2
  const walk = pontoon(16, -17.2, 46, 3.2, new THREE.MeshStandardMaterial({ map: wood2, roughness: 0.85 }))
  walk.name = 'walkway'
  for (const x of [-12.5, 9.2, 20.5]) { const wd = plankTexture(); wd.repeat.set(1, 8); pontoon(x, -14, 1.3, 13, new THREE.MeshStandardMaterial({ map: wd, roughness: 0.85 })) }
  const fleet = [[-8.4, -6.5, 10.5, 0xf5f2ec, 14, 180], [-17, -7, 9, 0x35506e, 12, 180], [-26, -7, 10, 0xece8df, 13.5, 180], [-9, -28, 12, 0xf2efe8, 16, 0], [4, -29, 10, 0x8a2f2a, 13, 0], [17, -28.5, 11, 0xf5f2ec, 15, 180], [-22, -28, 9, 0xf2efe8, 12, 0]]
  for (const [x, z, len, col, mh, rot] of fleet) { const b = simpleBoat(len, col, mh); b.position.set(x, 0, z); b.rotation.y = rot * D2R; b.traverse((o) => { o.castShadow = false }); g.add(b) }
  const wood3 = plankTexture(); wood3.repeat.set(1, 30); wood3.rotation = Math.PI / 2
  pontoon(16, -22.4, 46, 2.2, new THREE.MeshStandardMaterial({ map: wood3, roughness: 0.85 }))
  return bakeStatic(g) // a handful of draw calls instead of eighty (merge.js)
}

// The bay: a bowl of sand, 6 m deep where the boat anchors, rising to a beach and a low green headland
// to the north, east and west; open to the south.
function bayBed(x, z) {
  const ang = Math.atan2(x, -z) // 0 = north
  const open = Math.pow(Math.max(0, -Math.cos(ang)), 1.5) // 1 towards the south
  const R = 62 + 20 * Math.sin(ang * 2 + 0.6) + 9 * Math.sin(ang * 5 + 1.3) + open * 500
  const r = Math.hypot(x, z) / R
  let h = -6.2 + 6.6 * Math.pow(clamp(r, 0, 1.2), 2.2)       // bowl up to the beach
  if (r > 1) h = 0.4 + (1 - Math.exp(-(r - 1) * 3.2)) * (8 + 3.5 * Math.sin(ang * 3 + 0.4) + 2 * Math.sin(x * 0.07) * Math.cos(z * 0.06))
  h += 0.12 * Math.sin(x * 0.45) * Math.cos(z * 0.38) * clamp(1.1 - r, 0, 1)
  return h
}
function buildBay() {
  const g = new THREE.Group(); g.name = 'bay'
  const N = 150, S = 360
  const geo = new THREE.PlaneGeometry(S, S, N, N); geo.rotateX(-Math.PI / 2)
  const p = geo.attributes.position, col = new Float32Array(p.count * 3)
  const sand = new THREE.Color(0xe6d3a8), wet = new THREE.Color(0xcdb88a), deep = new THREE.Color(0xb7b089), grass = new THREE.Color(0x7da050), dark = new THREE.Color(0x4c7040), c = new THREE.Color()
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i) - 20, h = bayBed(x, z)
    p.setY(i, h); p.setZ(i, z)
    if (h < -0.2) c.copy(deep).lerp(wet, clamp(1 + h / 6, 0, 1))
    else if (h < 1.1) c.copy(wet).lerp(sand, clamp((h + 0.2) / 0.6, 0, 1))
    else c.copy(sand).lerp(grass, clamp((h - 1.1) / 1.2, 0, 1)).lerp(dark, clamp((h - 4) / 9, 0, 1) * (0.6 + 0.4 * Math.sin(x * 0.31 + z * 0.17)))
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  geo.computeVertexNormals()
  const land = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }))
  land.receiveShadow = true; land.name = 'seabed'
  g.add(land)
  // scattered pines on the headland
  const trunkM = new THREE.MeshStandardMaterial({ color: 0x6d5642, roughness: 1 }), leafM = new THREE.MeshStandardMaterial({ color: 0x4f7a45, roughness: 1 })
  const cone = new THREE.ConeGeometry(1.5, 4.2, 7), trunk = new THREE.CylinderGeometry(0.16, 0.22, 1.6, 6)
  const spots = []
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let k = 0; k < 900 && spots.length < 70; k++) {
    const x = (rnd() - 0.5) * 300, z = (rnd() - 0.5) * 300 - 20, h = bayBed(x, z)
    if (h > 3.2) spots.push([x, h, z, 0.7 + rnd() * 0.8])
  }
  const leaves = new THREE.InstancedMesh(cone, leafM, spots.length), trunks = new THREE.InstancedMesh(trunk, trunkM, spots.length)
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3()
  spots.forEach(([x, h, z, k], i) => {
    m.compose(v.set(x, h + 1.4 + 2.1 * k, z), q, s.set(k, k, k)); leaves.setMatrixAt(i, m)
    m.compose(v.set(x, h + 0.7, z), q, s.set(k, 1, k)); trunks.setMatrixAt(i, m)
  })
  leaves.castShadow = trunks.castShadow = true
  g.add(leaves, trunks)
  return g
}
function buildStudio() {
  const g = new THREE.Group(); g.name = 'studio'
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.28, color: 0x3a2c1c }))
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; ground.name = 'ground'
  g.add(ground)
  return g
}
