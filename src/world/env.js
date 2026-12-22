// The place the boat is in: sky, light, sea, and the scenery of each place (dock, open sea, bay, studio).
// In the lesson places the canvas is transparent over the page: the sky is clear at the horizon and the sea
// thins out with distance, so the picture melts into the paper. In 'open' (the game) sky and sea are whole,
// right to the horizon.
//
//   env.set({ place, time, xray })      place: 'sea' | 'dock' | 'bay' | 'open' | 'studio' · time: 'day' | 'dusk' | 'night' · xray 0..1
//   env.seaHeight(x, z, t?)             height of the water surface (the same waves the shader draws)
//   env.seabedY(x, z)                   bay only: height of the bottom (negative); elsewhere -40
//   env.setDepth(fn | null, { x = 0, z = 0, size = 3000, res = 256 })
//                                       fn(x, z) → metres of water (≤ 0 = land). The sea takes its colour from it: ink blue over deep
//                                       water, teal, turquoise, sand in the shallows, foam on the shore. null = deep everywhere.
//   env.setGusts([{ x, z, r, s }])      up to 6 cat's paws: dark ruffled patches (centre, radius in metres, strength 0..1; below 0 = a calm: a glassy patch, as in the lee of land). The caller moves them.
//   env.dockCleats                      Vector3[]: tops of the four pontoon cleats ('dock' only, else [])
//   env.dock = { edgeX, deckY, z0, z1 } where the pontoon is
//   env.sunDir                          unit vector towards the sun
//   env.haze                            THREE.Color of the horizon haze (for far scenery that should sink into it)
import * as THREE from 'three'
import { bakeStatic } from './merge.js'
import { PAPER, D2R, ORDER, bearingVec, clamp, lerp } from './const.js'

const NW = 6
// wavelength (m), relative height, direction offset from downwind (deg), phase. The last one is the long swell.
const WAVES = [[38, 1, 0, 0], [21, 0.55, 18, 1.7], [12.5, 0.3, -27, 4.1], [6.7, 0.15, 41, 2.6], [3.6, 0.075, -58, 5.3], [71, 1.3, -11, 3.0]]
const NG = 6 // gust patches

const TIMES = {
  day: { zenith: 0x2f7fd8, mid: 0x86bdea, horizon: 0xf1ece1, haze: 0xbfd8ec, skyA: [0.0, 0.9], sun: 0xfff0da, sunI: 3.3, hemiSky: 0xe4eefa, hemiGround: 0xbfae93, hemiI: 1.15,
    deep: 0x05324f, mid2: 0x0b6686, turq: 0x35cdbd, scatter: 0x12a7a4, foam: 0xffffff, cloud: 0xffffff, cloudShade: 0xa9bdd4,
    fog: PAPER, expo: 1.0, sunAz: 150, sunEl: 50, envI: 0.9, opaque: 0, stars: 0, clouds: 1, glint: 1 },
  dusk: { zenith: 0x41549c, mid: 0xdc9a86, horizon: 0xf7cfa4, haze: 0xf9c690, skyA: [0.3, 0.97], sun: 0xffb46e, sunI: 2.6, hemiSky: 0xcfd3ee, hemiGround: 0xb89a84, hemiI: 0.9,
    deep: 0x10304e, mid2: 0x225a78, turq: 0x5fb3a6, scatter: 0x2f8d96, foam: 0xffe9d2, cloud: 0xffd2a6, cloudShade: 0x7b6f9c,
    fog: 0xf1d9c0, expo: 0.95, sunAz: 255, sunEl: 11, envI: 0.8, opaque: 0, stars: 0, clouds: 1, glint: 1.5 },
  night: { zenith: 0x060f22, mid: 0x0f2040, horizon: 0x1a2b4d, haze: 0x16264a, skyA: [1, 1], sun: 0xc4d4ff, sunI: 2.6, hemiSky: 0x6f86c4, hemiGround: 0x232f4a, hemiI: 2.4,
    deep: 0x04182c, mid2: 0x0b3350, turq: 0x1c5f73, scatter: 0x124a63, foam: 0xb8c8e8, cloud: 0x34466e, cloudShade: 0x0d1830,
    fog: 0x121f3a, expo: 1.25, sunAz: 120, sunEl: 38, envI: 0.5, opaque: 1, stars: 1, clouds: 0.3, glint: 0.9 },
}
// fade: the sea thins out between (a·d + b) and (c·d + e) metres from the focus, d = camera distance. hazeD: metres over which the far
// sea sinks into the horizon haze. swell: share of the long swell. clear: how far shallow water lets the bottom show through.
const PLACES = {
  sea: { amp: (kn) => 0.05 + 0.012 * kn, fog: [1.6, 60, 4.0, 260], opacity: 0.97, fade: [3.4, 40, 7.5, 130], hazeD: 420, swell: 0.35, clear: 0 },
  dock: { amp: () => 0.018, fog: [1.05, 2, 2.4, 50], opacity: 0.93, fade: [2.6, 30, 5.6, 80], hazeD: 300, swell: 0, clear: 0 },
  bay: { amp: () => 0.03, fog: [1.6, 60, 4.2, 300], opacity: 0.94, fade: [3.4, 70, 7, 200], hazeD: 520, swell: 0.2, clear: 0.6, depth: 'bay' },
  open: { amp: (kn) => 0.07 + 0.02 * Math.min(kn, 17) + 0.007 * Math.max(0, kn - 17), fog: [0, 520, 0, 5200], opacity: 1, fade: [0, 1e6, 0, 2e6], hazeD: 950, swell: 1, clear: 0.25, opaque: 1 },
  studio: { amp: () => 0, fog: [4, 200, 8, 900], opacity: 0, fade: [1, 1, 2, 2], hazeD: 1e5, swell: 0, clear: 0 },
}

const NOISE_GLSL = /* glsl */`
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<4;i++){ s += a*noise(p); p = p*2.03 + 7.1; a *= 0.5; } return s; }`

const skyVert = /* glsl */`varying vec3 vDir; void main(){ vDir = position; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w * 0.99999; }`
const skyFrag = /* glsl */`
uniform vec3 uZenith, uMid, uHorizon, uSunDir, uSunCol, uCloudCol, uCloudShade; uniform vec2 uAlpha, uDrift; uniform float uOpaque, uStars, uTime, uClouds;
varying vec3 vDir;
${NOISE_GLSL}
void main(){
  vec3 d = normalize(vDir);
  float e = d.y;
  // three bands: haze at the horizon, a lighter belt above it, deep colour overhead
  vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.16, e));
  col = mix(col, uZenith, smoothstep(0.08, 0.72, e));
  float a = mix(uAlpha.x, uAlpha.y, smoothstep(0.0, 0.24, e));
  float s = max(dot(d, uSunDir), 0.0);
  // the sun warms the sky around it
  col += uSunCol * (pow(s, 6.0) * 0.10 + pow(s, 48.0) * 0.22) * smoothstep(-0.05, 0.1, e);
  // clouds: heaped fair-weather cumulus drifting with the wind, lit from the sun's side
  if (uClouds > 0.0 && e > 0.015) {
    vec2 q = d.xz / (e + 0.11) * 0.42 + uDrift * (uTime * 0.0035);
    float f = fbm(q);
    float cov = smoothstep(0.50, 0.74, f + 0.10 * noise(q * 4.7));
    vec2 toSun = normalize(uSunDir.xz + 1e-4) * 0.09;
    float lit = clamp((f - fbm(q + toSun)) * 3.2 + 0.62, 0.0, 1.0);
    float c = cov * smoothstep(0.012, 0.07, e) * uClouds;
    vec3 cc = mix(uCloudShade, uCloudCol, lit) + uSunCol * pow(s, 10.0) * 0.25;
    cc = mix(uHorizon, cc, 0.35 + 0.65 * smoothstep(0.01, 0.12, e));
    col = mix(col, cc, c * 0.92);
    a = max(a, c * 0.85);
  }
  col += uSunCol * (smoothstep(0.99955, 0.99985, s) * 6.0 + pow(s, 900.0) * 1.6);
  a = max(a, pow(s, 40.0) * 0.6);
  if (uStars > 0.0) {
    vec2 g = vec2(atan(d.z, d.x) * 90.0, asin(clamp(d.y, -1.0, 1.0)) * 140.0);
    vec2 c = floor(g); float h = hash(c);
    vec2 o = fract(g) - 0.5 - (vec2(hash(c + 3.1), hash(c + 7.7)) - 0.5) * 0.7;
    float tw = 0.75 + 0.25 * sin(uTime * (1.0 + h * 3.0) + h * 40.0);
    col += vec3(0.9, 0.93, 1.0) * step(0.93, h) * smoothstep(0.16, 0.0, length(o)) * tw * smoothstep(-0.02, 0.15, e);
  }
  if (e < 0.0) { col = mix(uHorizon, uHorizon * 0.62, smoothstep(0.0, -0.5, e)); a = uOpaque; }
  a = max(a, uOpaque);
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`

const _fogC = new THREE.Color()
export class Env {
  constructor(world) {
    this.world = world
    this.place = 'sea'; this.time = 'day'
    this.xray = 0; this._xray = 0
    this.dockCleats = []
    this.dock = null
    this.sunDir = new THREE.Vector3(0, 1, 0)
    this.haze = new THREE.Color(0xcfe2ee)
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

  reset(spec) { this.setGusts(null); if (this._userDepth) this.setDepth(null); this.set(spec, true) }
  set({ place, time, xray, wind } = {}, now = false) {
    if (wind) Object.assign(this.world.wind, wind)
    if (xray != null) { this.xray = clamp(xray, 0, 1); if (now) this._xray = this.xray }
    const newPlace = place && (place !== this.place || !this._placeSet)
    if (newPlace) this.place = PLACES[place] ? place : 'sea'
    if ((time && (time !== this.time || !this._timeSet)) || (newPlace && this._timeSet)) { if (time) this.time = TIMES[time] ? time : 'day'; this._applyTime() }
    if (newPlace) this._applyPlace()
    if (now) { this._amp = PLACES[this.place].amp(this.world.wind.kn); this._updateWaves() }
  }

  // ---------- sky ----------
  _buildSky() {
    const u = (this._skyU = {
      uZenith: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSunDir: { value: this.sunDir }, uSunCol: { value: new THREE.Color() },
      uCloudCol: { value: new THREE.Color() }, uCloudShade: { value: new THREE.Color() }, uDrift: { value: new THREE.Vector2(0, 1) },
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

  /** The sky's own colours for the place: in 'open' the horizon is haze, in the lesson places it is the page. */
  _skyColours() {
    const T = TIMES[this.time], P = PLACES[this.place], u = this._skyU
    const whole = !!P.opaque || !!T.opaque
    u.uZenith.value.set(T.zenith); u.uMid.value.set(T.mid); u.uHorizon.value.set(whole ? T.haze : T.horizon); u.uSunCol.value.set(T.sun)
    u.uCloudCol.value.set(T.cloud); u.uCloudShade.value.set(T.cloudShade)
    u.uAlpha.value.set(T.skyA[0], T.skyA[1]); u.uOpaque.value = whole ? 1 : 0; u.uStars.value = T.stars
    u.uClouds.value = T.clouds
    this.haze.set(T.haze)
    this.world.scene.fog.color.set(whole ? T.haze : T.fog)
  }
  _applyTime() {
    this._timeSet = true
    const T = TIMES[this.time]
    this._skyColours()
    const az = T.sunAz * D2R, el = T.sunEl * D2R
    this.sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el))
    this.sun.color.set(T.sun); this.sun.intensity = T.sunI * (this.place === 'open' && T.stars ? 0.6 : this.place === 'open' ? 1.12 : 1)
    this.hemi.color.set(T.hemiSky); this.hemi.groundColor.set(T.hemiGround); this.hemi.intensity = T.hemiI * (this.place === 'open' && T.stars ? 0.45 : 1) // out at sea at night the land is a dark shape, not a lit lawn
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
    u.uHorizon.value.set(T.haze)
    const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: skyVert, fragmentShader: skyFrag.replace('#include <colorspace_fragment>', ''), side: THREE.BackSide, depthTest: false })
    const s = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), m)
    const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(T.mid2).lerp(new THREE.Color(T.haze), 0.3) }))
    floor.rotation.x = -Math.PI / 2; floor.position.y = -1.2
    sc.add(s, floor)
    const old = this._envRT
    this._envRT = pm.fromScene(sc, 0.03)
    this.world.scene.environment = this._envRT.texture
    old?.dispose(); m.dispose(); s.geometry.dispose(); floor.geometry.dispose(); floor.material.dispose()
  }

  // ---------- sea ----------
  _buildSea() {
    // One square sheet, fine in the middle and coarse far out, reaching the horizon; it slides with the camera's focus.
    const N = 176, R = 2700
    const pos = new Float32Array((N + 1) * (N + 1) * 3), idx = []
    const f = (u) => R * (0.022 * u + 0.05 * u * u * u + 0.928 * u * u * u * u * u * u * u)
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
    const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true
    this._blankDepth = blank
    const U = (this._seaU = {
      uTime: { value: 0 }, uWA: { value: WAVES.map(() => new THREE.Vector4()) }, uWB: { value: WAVES.map(() => new THREE.Vector3()) },
      uFocus: { value: new THREE.Vector2() }, uFade: { value: new THREE.Vector2(40, 120) }, uSeaOpacity: { value: 0.93 },
      uDeep: { value: new THREE.Color() }, uMid2: { value: new THREE.Color() }, uTurq: { value: new THREE.Color() }, uScatter: { value: new THREE.Color() },
      uSand: { value: new THREE.Color(0xe7d9ae) }, uFoamCol: { value: new THREE.Color(0xffffff) },
      uSkyZ: { value: new THREE.Color() }, uSkyM: { value: new THREE.Color() }, uSkyH: { value: new THREE.Color() }, uHazeCol: { value: new THREE.Color() },
      uSunDirW: { value: this.sunDir }, uSunColW: { value: new THREE.Color() },
      uAmp: { value: 0.2 }, uRip: { value: 0.05 }, uWindV: { value: new THREE.Vector2(0, 1) }, uWindK: { value: 0 },
      uHazeD: { value: 900 }, uXray: { value: 0 }, uDetail: { value: 1 }, uGlint: { value: 1 }, uClear: { value: 0 }, uWhole: { value: 0 },
      uDepthTex: { value: blank }, uDepthBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uDepthOn: { value: 0 },
      uGust: { value: Array.from({ length: NG }, () => new THREE.Vector4(0, 0, 1, 0)) },
    })
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, metalness: 0.0, transparent: true, side: THREE.DoubleSide, fog: false, envMapIntensity: 0 })
    const WAVE_GLSL = /* glsl */`
      uniform float uTime; uniform vec4 uWA[${NW}]; uniform vec3 uWB[${NW}];`
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U)
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\n${WAVE_GLSL}\nuniform vec2 uFocus; varying vec2 vSeaXZ; varying vec3 vSeaW;`)
        .replace('#include <begin_vertex>', `vec3 transformed = vec3(position);
          vec2 seaP = (modelMatrix * vec4(position, 1.0)).xz; vSeaXZ = seaP;
          float seaD = distance(seaP, uFocus), seaHt = 0.0; vec2 seaO = vec2(0.0);
          for (int i = 0; i < ${NW}; i++){
            // far out the sheet is too coarse to carry the short waves: they live on in the shading only
            float keep = 1.0 - smoothstep(uWB[i].z * 5.0, uWB[i].z * 16.0, seaD);
            float ph = uWA[i].z * dot(uWA[i].xy, seaP) - uWB[i].x * uTime + uWB[i].y;
            seaHt += keep * uWA[i].w * sin(ph); seaO += keep * 0.8 * uWA[i].w * cos(ph) * uWA[i].xy; }
          transformed.y += seaHt; transformed.xz += seaO * (1.0 - smoothstep(0.0, 30.0, seaD) * 0.0);
          vSeaW = vec3(seaP.x + seaO.x, seaHt, seaP.y + seaO.y);`)
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\n${WAVE_GLSL}\n${NOISE_GLSL}
          varying vec2 vSeaXZ; varying vec3 vSeaW;
          uniform vec2 uFocus, uFade, uWindV; uniform float uSeaOpacity, uAmp, uRip, uWindK, uHazeD, uXray, uDetail, uGlint, uClear, uWhole, uDepthOn;
          uniform vec3 uDeep, uMid2, uTurq, uScatter, uSand, uFoamCol, uSkyZ, uSkyM, uSkyH, uHazeCol, uSunDirW, uSunColW;
          uniform sampler2D uDepthTex; uniform vec4 uDepthBox; uniform vec4 uGust[${NG}];
          float seaShadow = 1.0; vec3 seaNw; float seaHt; float seaGust;
          // value noise with its gradient (one lookup gives height and slope)
          vec3 noised(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f), du = 6.0*f*(1.0-f);
            float a = hash(i), b = hash(i+vec2(1,0)), c = hash(i+vec2(0,1)), d = hash(i+vec2(1,1));
            return vec3(a + (b-a)*u.x + (c-a)*u.y + (a-b-c+d)*u.x*u.y, du * (vec2(b-a, c-a) + (a-b-c+d)*u.yx)); }
          vec3 seaSky(vec3 d){ float e = max(d.y, 0.0); vec3 c = mix(mix(uSkyH, uSkyM, 0.7), mix(uSkyM, uSkyZ, 0.3), smoothstep(0.0, 0.14, e)); return mix(c, uSkyZ, smoothstep(0.06, 0.55, e)); }
          vec3 seaN(vec2 p, float dist, float gust, out float h){ float dx = 0.0, dz = 0.0; h = 0.0;
            for (int i = 0; i < ${NW}; i++){ float ph = uWA[i].z * dot(uWA[i].xy, p) - uWB[i].x * uTime + uWB[i].y; h += uWA[i].w * sin(ph);
              float c = uWA[i].w * uWA[i].z * cos(ph); dx += c * uWA[i].x; dz += c * uWA[i].y; }
            // wind ripples: crossing trains of wavelets running downwind; the fine ones fade with distance
            vec2 wd = uWindV, ws = vec2(-wd.y, wd.x);
            float near = 1.0 - smoothstep(25.0, 110.0, dist), mid = 1.0 - smoothstep(120.0, 700.0, dist);
            vec2 q = vec2(dot(p, wd), dot(p, ws));
            float a1 = q.x * 6.1 - uTime * 3.4 + 1.4 * sin(q.y * 1.7 + q.x * 0.33) + 0.8 * sin(q.y * 0.61 - uTime * 0.4);
            float a2 = q.x * 13.7 + q.y * 5.2 - uTime * 5.6 + 1.2 * sin(q.y * 3.9 - q.x * 0.8);
            float a3 = q.x * 2.3 - q.y * 1.1 - uTime * 1.9 + sin(q.y * 0.83);
            float g1 = cos(a1) * 0.55 * near, g2 = cos(a2) * 0.4 * near, g3 = cos(a3) * 0.7 * mid;
            vec2 gr = wd * (g1 + g2 * 0.93 + g3 * 0.9) + ws * (g2 * 0.36 - g3 * 0.43 + 0.25 * cos(q.y * 4.4 + sin(q.x * 2.0) - uTime) * near);
            float rip = uRip * max(0.06, 1.0 + (gust > 0.0 ? 1.6 : 1.1) * gust);
            dx += rip * gr.x * 1.9; dz += rip * gr.y * 1.9;
            // two drifting layers of soft chop break the regularity (this is what catches the light)
            if (uDetail > 0.0) {
              vec2 qa = vec2(q.x * 0.52, q.y * 0.30) + vec2(-uTime * 0.55, uTime * 0.07);
              vec2 qb = vec2(q.x * 1.9 + q.y * 0.5, q.y * 1.05 - q.x * 0.3) + vec2(-uTime * 1.25, -uTime * 0.2);
              vec2 qc = vec2(q.x * 0.11 - q.y * 0.05, q.y * 0.075) + vec2(-uTime * 0.16, 0.0);
              vec2 da = noised(qa).yz, db = noised(qb).yz * near, dc = noised(qc).yz;
              vec2 dd = (da * vec2(0.52, 0.30) * 0.55 * mid + db * vec2(1.9, 1.05) * 0.16 + dc * vec2(0.11, 0.075) * 2.2) * rip * 7.5 * uDetail;
              dx += dd.x * wd.x + dd.y * ws.x; dz += dd.x * wd.y + dd.y * ws.y;
            }
            return normalize(vec3(-dx, 1.0, -dz)); }`)
        .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
          float seaDist = distance(vSeaXZ, uFocus);
          float seaCam = distance(cameraPosition, vSeaW);
          seaGust = 0.0;
          for (int i = 0; i < ${NG}; i++){ vec4 g = uGust[i]; seaGust += g.w * (1.0 - smoothstep(g.z * 0.45, g.z, distance(vSeaXZ, g.xy))); }
          seaGust = clamp(seaGust * (0.65 + 0.5 * noise(vSeaXZ * 0.09 + uWindV * uTime * 0.4)), -1.0, 1.0);
          seaNw = seaN(vSeaXZ, seaCam, seaGust, seaHt);
          float seaFade = 1.0 - smoothstep(uFade.x, uFade.y, seaDist);
          vec4 diffuseColor = vec4(uMid2, uSeaOpacity * seaFade);
          if (diffuseColor.a < 0.004) discard;`)
        .replace('#include <normal_fragment_maps>', `normal = normalize((viewMatrix * vec4(seaNw, 0.0)).xyz); if (!gl_FrontFacing) normal = -normal;`)
        // the sun's shadow factor is kept for our own shading; shadows lie lightly on water
        .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin
          .replace('directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap', 'directLight.color *= seaShadow = ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap'))
        .replace('#include <opaque_fragment>', `{
          vec3 V = normalize(cameraPosition - vSeaW);
          float dist = distance(cameraPosition, vSeaW);
          vec3 L = uSunDirW;
          // far away the wavelets blur into a smoother, rougher surface
          float flatK = smoothstep(150.0, 1400.0, dist);
          vec3 N = normalize(mix(seaNw, vec3(0.0, 1.0, 0.0), flatK * 0.82));
          if (V.y < 0.0) { N = -N; }
          float ndv = max(dot(N, V), 0.0);
          // water depth under this point (metres); deep unless a chart was given
          float dep = 60.0;
          if (uDepthOn > 0.5) { vec2 uv = (vSeaXZ - uDepthBox.xy) * uDepthBox.zw + 0.5;
            if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) { float dv = texture2D(uDepthTex, uv).r; dep = dv * dv * 40.0; } }
          float kDeep = exp(-dep / 15.0), kTurq = exp(-dep / 5.0), kSand = exp(-dep / 1.3);
          vec3 body = mix(uDeep, uMid2, 0.22 + 0.78 * kDeep);
          body = mix(body, uTurq, kTurq * 0.92);
          body = mix(body, uSand, kSand * 0.8);
          // light scattered back out of the water: stronger looking down, and glowing through crests against the sun
          float crest = clamp(seaHt / max(uAmp * 2.2, 0.02) * 0.5 + 0.5, 0.0, 1.0);
          vec2 Lh = normalize(L.xz + 1e-4);
          float back = pow(max(dot(normalize(V.xz + 1e-4), -Lh), 0.0), 2.0);
          float sunUp = clamp(L.y * 2.2 + 0.25, 0.0, 1.0);
          float sh = mix(1.0, seaShadow, 0.28);
          body += uScatter * (0.03 + 0.13 * ndv * ndv + crest * crest * (0.07 + 0.42 * back) * (1.0 - kTurq)) * (0.35 + 0.65 * sunUp) * sh;
          body *= (0.52 + 0.58 * sunUp * sh) * (1.0 - (seaGust > 0.0 ? 0.30 : 0.16) * seaGust);
          // the sky in the water
          float fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
          fres = mix(fres, 0.34, flatK * 0.55) * (1.0 - 0.3 * kSand);
          vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.02;
          vec3 sky = seaSky(normalize(R));
          vec3 col = mix(body, sky, clamp(fres, 0.0, 1.0));
          // the sun's path: sharp sparkles near, a broad sheen far
          float rl = max(dot(normalize(R), L), 0.0);
          float spec = pow(rl, mix(700.0, 60.0, flatK)) * mix(2.4, 0.5, flatK) + pow(rl, 26.0) * 0.022;
          col += uSunColW * spec * uGlint * mix(0.5, 1.0, seaShadow) * (1.0 - kSand);
          // foam: whitecaps when it blows, and the lace where water meets shore
          float fn = noise(vSeaXZ * 0.85 + uWindV * uTime * 0.6) * 0.6 + noise(vSeaXZ * 2.9 - uWindV * uTime * 0.3) * 0.4;
          vec2 fq = vec2(dot(vSeaXZ, uWindV) * 0.16, dot(vSeaXZ, vec2(-uWindV.y, uWindV.x)) * 0.7) + vec2(-uTime * 0.35, 0.0);
          float streak = noise(fq) * 0.6 + noise(fq * 2.7 + 5.0) * 0.4;
          float blow = uWindK + 0.35 * seaGust;
          float crestK = smoothstep(0.76, 1.0, crest);
          float capM = crestK * (0.1 + 0.4 * blow) + (streak - 0.5) * 1.1;
          float cap = smoothstep(0.6, 0.74, capM) * smoothstep(0.08, 0.4, blow) * (1.0 - flatK * 0.7);
          float lace = 0.0;
          if (uDepthOn > 0.5) { float w1 = 0.5 + 0.5 * sin(dep * 5.5 - uTime * 1.4 + fn * 5.0);
            lace = smoothstep(0.9, 0.0, dep) * (0.25 + 0.75 * smoothstep(0.4, 0.8, fn + 0.35 * w1)) * step(0.001, dep); }
          float foam = clamp(cap * (0.5 + 0.7 * fn) + lace, 0.0, 1.0) * (1.0 - uXray);
          col = mix(col, uFoamCol * (0.55 + 0.5 * sunUp * sh), foam);
          // x-ray (lessons that look through the surface): a pane of blue, not a mirror
          col = mix(col, body, uXray * 0.85);
          // distance: sink into the haze of the horizon
          float hz = 1.0 - exp(-pow(dist / uHazeD, 1.35));
          col = mix(col, uHazeCol, hz * mix(0.55, 1.0, uWhole));
          float al = diffuseColor.a;
          al *= mix(1.0, mix(0.45, 1.0, smoothstep(0.0, 6.0, dep)), uClear);
          if (uDepthOn > 0.5 && dep <= 0.001) al = 0.0;
          if (!gl_FrontFacing) { col = mix(uTurq, uSkyM, 0.35 + 0.4 * ndv); al = max(al * 0.8, 0.0); }
          outgoingLight = col; diffuseColor.a = al;
        }
        #include <opaque_fragment>`)
    }
    const sea = (this.sea = new THREE.Mesh(g, mat))
    sea.name = 'sea'; sea.receiveShadow = true; sea.renderOrder = 1; sea.frustumCulled = false
    this.group.add(sea)
  }
  /** Sea fog, 0 (clear) … 1 (about 75 m of visibility): the scene fog, the sea's haze and the sky all close in to the same grey. `env.visibility` is the result in metres. */
  setFog(k) { this.fogK = Math.min(1, Math.max(0, k || 0)) }
  _fogApply(fog) {
    const k = this.fogK || 0, T = TIMES[this.time], P = PLACES[this.place], S = this._skyU, U = this._seaU
    this._skyColours(); this._seaColours() // from the clear-weather colours, every frame the fog is about (a handful of uniforms)
    this._fogWas = k > 0.001
    if (!this._fogWas) { this.visibility = Infinity; return }
    const q = Math.pow(k, 1.5), far = 1 / ((1 - q) / Math.max(fog.far, 300) + q / 75), c = Math.pow(k, 0.6)
    _fogC.set(T.haze).lerp(_c.set(T.stars ? 0x27303c : 0xd9dddd), 0.8)
    fog.far = Math.min(fog.far, far); fog.near = Math.min(fog.near, far * 0.06); fog.color.lerp(_fogC, c)
    S.uZenith.value.lerp(_fogC, c * 0.92); S.uMid.value.lerp(_fogC, c); S.uHorizon.value.lerp(_fogC, c); S.uCloudCol.value.lerp(_fogC, c); S.uCloudShade.value.lerp(_fogC, c)
    S.uAlpha.value.x += (1 - S.uAlpha.value.x) * c; S.uAlpha.value.y += (1 - S.uAlpha.value.y) * c; S.uStars.value *= 1 - c
    this.haze.lerp(_fogC, c)
    if (U) { U.uHazeCol.value.lerp(_fogC, c); U.uSkyZ.value.lerp(_fogC, c); U.uSkyM.value.lerp(_fogC, c); U.uSkyH.value.lerp(_fogC, c); U.uHazeD.value = Math.min(P.hazeD, far * 0.5); U.uGlint.value = T.glint * (1 - c) }
    this.visibility = far
  }
  _seaColours() {
    if (!this._seaU) return
    const T = TIMES[this.time], P = PLACES[this.place], U = this._seaU
    U.uDeep.value.set(T.deep); U.uMid2.value.set(T.mid2); U.uTurq.value.set(T.turq); U.uScatter.value.set(T.scatter); U.uFoamCol.value.set(T.foam)
    U.uSkyZ.value.set(T.zenith); U.uSkyM.value.set(T.mid); U.uSkyH.value.set(T.haze)
    const whole = !!P.opaque || !!T.opaque
    U.uHazeCol.value.set(whole ? T.haze : T.haze).lerp(_c.set(T.horizon), whole ? 0 : 0.35)
    U.uSunColW.value.set(T.sun); U.uGlint.value = T.glint
    U.uHazeD.value = P.hazeD; U.uClear.value = P.clear; U.uWhole.value = whole ? 1 : 0
  }
  _updateWaves() {
    const down = this.world.wind.from + 180
    const v = _v, P = PLACES[this.place], kn = this.world.wind.kn
    const calm = this.world.reducedMotion ? 0.45 : 1
    WAVES.forEach(([len, rel, off, ph], i) => {
      bearingVec(down + off, v)
      const k = (Math.PI * 2) / len, w = Math.sqrt(9.81 * k) * 0.8, a = rel * this._amp * calm * (i === NW - 1 ? P.swell : 1)
      Object.assign(this._waves[i], { dx: v.x, dz: v.z, k, a, w, ph })
      this._seaU.uWA.value[i].set(v.x, v.z, k, a)
      this._seaU.uWB.value[i].set(w, ph, len)
    })
    bearingVec(down, v)
    this._seaU.uWindV.value.set(v.x, v.z); this._skyU.uDrift.value.set(-v.x, -v.z)
    this._seaU.uAmp.value = this._amp
    this._seaU.uWindK.value = this.place === 'dock' || this.place === 'studio' ? 0 : clamp((kn - 9) / 16, 0, 1)
    this._seaU.uRip.value = this.place === 'studio' ? 0 : (0.02 + Math.min(kn, 28) * 0.0026) * (this.place === 'dock' ? 0.4 : this.place === 'bay' ? 0.6 : 1)
  }
  /** Height of the sea surface at a point (the same waves the shader draws). */
  seaHeight(x, z, t = this.world.time) {
    if (this.place === 'studio') return 0
    let h = 0
    for (const w of this._waves) h += w.a * Math.sin(w.k * (w.dx * x + w.dz * z) - w.w * t + w.ph)
    return h
  }
  seabedY(x, z) { return this.place === 'bay' ? bayBed(x, z) : this._depthFn ? -this._depthFn(x, z) : -40 }

  /** Give the sea a chart: fn(x, z) → metres of water (≤ 0 = land). null = deep water everywhere. */
  setDepth(fn, { x = 0, z = 0, size = 3000, res = 256 } = {}, own = false) {
    const U = this._seaU
    if (!own) this._userDepth = !!fn
    this._depthFn = fn || null
    if (this._depthTex) { this._depthTex.dispose(); this._depthTex = null }
    if (!fn) { U.uDepthTex.value = this._blankDepth; U.uDepthOn.value = 0; return }
    const data = new Uint8Array(res * res * 4)
    for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
      const d = fn(x + ((i + 0.5) / res - 0.5) * size, z + ((j + 0.5) / res - 0.5) * size)
      const v = Math.round(Math.sqrt(clamp(d / 40, 0, 1)) * 255), o = (j * res + i) * 4
      data[o] = data[o + 1] = data[o + 2] = v; data[o + 3] = 255
    }
    const t = (this._depthTex = new THREE.DataTexture(data, res, res))
    t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true
    U.uDepthTex.value = t; U.uDepthBox.value.set(x, z, 1 / size, 1 / size); U.uDepthOn.value = 1
  }
  /** Cat's paws on the water: [{ x, z, r, s }], at most six. */
  setGusts(list) {
    const g = this._seaU.uGust.value
    for (let i = 0; i < NG; i++) { const p = list && list[i]; if (p) g[i].set(p.x, p.z, Math.max(p.r || 40, 1), clamp(p.s ?? 1, -1, 1)); else g[i].set(0, 0, 1, 0) }
  }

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
    if (!this._userDepth) { if (PLACES[this.place].depth === 'bay') this.setDepth((x, z) => -bayBed(x, z), { x: 0, z: 0, size: 420, res: 192 }, true); else this.setDepth(null, {}, true) }
    this._skyColours()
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
    if (Math.abs(amp - this._amp) > 1e-4 || this._windFrom !== w.wind.from || this._windKn !== w.wind.kn) {
      this._amp = lerp(this._amp, amp, Math.min(1, dt * 0.8)); this._windFrom = w.wind.from; this._windKn = w.wind.kn; this._updateWaves()
    }
    if (this.place === 'dock' && w.boat?.dims && this._dockBeam !== w.boat.dims.beam) { this._dockBeam = w.boat.dims.beam; this._layDock(); this._shadowHalf = 0 }
    this._fitShadow()
    this._xray = Math.abs(this.xray - this._xray) < 0.002 ? this.xray : lerp(this._xray, this.xray, Math.min(1, dt * 4))
    const U = this._seaU
    U.uTime.value = t; this._skyU.uTime.value = t
    U.uSeaOpacity.value = lerp(P.opacity, 0.42, this._xray)
    U.uXray.value = this._xray
    U.uDetail.value = w.lowShadows || w.quality === 'low' ? 0 : 1 // the lowest quality step drops the chop layers
    // from well above the water nothing of the sheet's underside shows: draw it once, not back faces then front faces
    this.sea.material.forceSinglePass = this._xray < 0.01 && w.camera.position.y > 3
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
      const S = this._skyU
      if (under) {
        S.uOpaque.value = 1; S.uHorizon.value.copy(U.uTurq.value).lerp(_c.set(0xffffff), 0.25); S.uMid.value.copy(U.uTurq.value).lerp(_c.set(0xffffff), 0.4); S.uZenith.value.copy(U.uTurq.value).lerp(_c.set(0xffffff), 0.55); S.uClouds.value = 0
        fog.color.copy(U.uTurq.value).lerp(_c.set(0xffffff), 0.2)
      } else this._skyColours()
    }
    if (under) { fog.near = 8; fog.far = 60 + d * 4.5 }
    if ((this.fogK > 0.001 || this._fogWas) && !under) this._fogApply(fog)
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
