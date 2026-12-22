// The living chart: the 3D sea drawn as a paper chart that has come alive.
//
// Nothing here knows about the game. It restyles a World (see world/World.js) and adds chart furniture
// that lies on the water. Everything is ink on paper: the sea is the page itself with a faint tint,
// waves are moving ink contours, shallows carry the chart's blue, shadows are hatched, and the whole
// drawing fades into the page with distance so the canvas has no edge.
//
//   const look = installChartLook(world)   waves, depth survey, wind and gusts are read from world.env (env.setDepth, env.setGusts)
//   look.alive = 0..1         0: a printed chart, flat and still · 1: the sea is running
//   look.setClip(x, y, w, h)  CSS px inside the canvas: the sheet's neat line. The sea is drawn only inside it;
//                             boats and islands may stand out over the margin. null = no clip.
//   look.restyle(mapGroup)    redraw the game's archipelago in chart style (found by mesh name)
//   look.landMaterial()       material for islands: buff land, ink coastline, height contours
//   look.label(text, x, z, { size, kind })   lettering lying on the chart ('place' | 'water' | 'note' | 'sounding')
//   look.rose(x, z, radius)   a compass rose printed on the water
//   look.soundings([{ x, z, t }])   depth figures (t = the text), one mesh
//   look.live(to, secs)       ease `alive` to a value
//   look.flat = true          the camera is overhead: cut the whole picture at the neat line (set by the overview)
//   look.track                the boat's inked track: look.track.reset(), look.track.add(x, z) (call often; it thins itself)
//   look.dispose()            put the world back as it was
import * as THREE from 'three'
import { ORDER } from '../../world/const.js'

export const INK = 0x0f2236, PAPER = 0xf1ece1, SEA_TINT = 0xd2e4ea, SHOAL = 0xaed3df, BUFF = 0xead9a8, MAGENTA = 0xa3327a

const NG = 6
const WAVE_GLSL = /* glsl */`
uniform float uTime, uAlive; uniform vec4 uWA[NW]; uniform vec3 uWB[NW];`

const seaVert = /* glsl */`
${WAVE_GLSL}
uniform vec2 uFocus;
varying vec2 vXZ; varying float vDist;
#include <common>
#include <shadowmap_pars_vertex>
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vXZ = wp.xz;
  // the same surface the boat floats on (world/env.js): short waves are dropped where the sheet is too coarse to carry them
  float seaD = distance(wp.xz, uFocus), seaHt = 0.0; vec2 seaO = vec2(0.0);
  for (int i = 0; i < NW; i++){ float keep = 1.0 - smoothstep(uWB[i].z * 5.0, uWB[i].z * 16.0, seaD);
    float ph = uWA[i].z * dot(uWA[i].xy, wp.xz) - uWB[i].x * uTime + uWB[i].y;
    seaHt += keep * uWA[i].w * sin(ph); seaO += keep * 0.8 * uWA[i].w * cos(ph) * uWA[i].xy; }
  wp.y += seaHt * uAlive; wp.xz += seaO * uAlive;
  vec4 worldPosition = wp;
  vec4 mv = viewMatrix * wp; vDist = -mv.z;
  gl_Position = projectionMatrix * mv;
  vec3 transformedNormal = normalMatrix * vec3(0.0, 1.0, 0.0);
  #include <shadowmap_vertex>
}`

// Lines are measured in screen pixels (fwidth) so the ink keeps one pen width at any distance,
// and each family of lines fades out before it gets dense enough to shimmer.
const seaFrag = /* glsl */`
${WAVE_GLSL}
uniform vec3 uPaper, uInk, uSea, uShoal, uBlueInk, uWaterInk;
uniform vec2 uFocus, uFade; uniform vec4 uClip; uniform float uAmp, uPx, uGrid, uDepthOn, uWindK;
uniform sampler2D uDepthTex; uniform vec4 uDepthBox; uniform vec2 uWindV; uniform vec4 uGust[NG];
varying vec2 vXZ; varying float vDist;
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
// a line of pen width w (px) wherever v crosses an integer; fades as lines crowd
float pen(float v, float w){ float fw = fwidth(v); float d = abs(fract(v - 0.5) - 0.5) / max(fw, 1e-5);
  return (1.0 - smoothstep(w * 0.5, w * 0.5 + 1.0, d)) * (1.0 - smoothstep(0.22, 0.5, fw)); }
vec3 seaN(vec2 p, out float h, out vec2 gr){ float dx = 0.0, dz = 0.0; h = 0.0;
  for (int i = 0; i < NW; i++){ float ph = uWA[i].z * dot(uWA[i].xy, p) - uWB[i].x * uTime + uWB[i].y; h += uWA[i].w * sin(ph);
    float c = uWA[i].w * uWA[i].z * cos(ph); dx += c * uWA[i].x; dz += c * uWA[i].y; }
  h *= uAlive; gr = vec2(dx, dz); return normalize(vec3(-dx * uAlive, 1.0, -dz * uAlive)); }

void main(){
  if (uClip.z > 0.0) { vec2 f = gl_FragCoord.xy; if (f.x < uClip.x || f.y < uClip.y || f.x > uClip.x + uClip.z || f.y > uClip.y + uClip.w) discard; }
  float dist = distance(vXZ, uFocus);
  float fade = 1.0 - smoothstep(uFade.x, uFade.y, dist);
  if (fade < 0.004) discard;
  float h; vec2 gr; vec3 n = seaN(vXZ, h, gr);
  float w = uPx; // pen scale: 1 on a 1x screen

  // depth of water from the chart's survey: 0 at the coast, 1 = deep
  float depth = 40.0;
  float limit = 0.0; // how far past the edge of the survey, in metres
  if (uDepthOn > 0.5) { vec2 uv = (vXZ - uDepthBox.xy) * uDepthBox.zw + 0.5; if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) { float dv = texture2D(uDepthTex, uv).r; depth = dv * dv * 40.0; }
    vec2 e = (abs(uv - 0.5) - 0.5) / uDepthBox.zw; limit = max(e.x, e.y); }
  if (limit > 60.0) discard;
  if (uDepthOn > 0.5 && depth <= 0.001) discard;
  // gusts: cat's paws the engine moves about. On the chart they are a darker wash, closely ruled
  float gust = 0.0;
  for (int i = 0; i < NG; i++){ vec4 g = uGust[i]; gust += g.w * (1.0 - smoothstep(g.z * 0.45, g.z, distance(vXZ, g.xy))); }
  gust = clamp(gust * (0.65 + 0.5 * noise(vXZ * 0.09 + uWindV * uTime * 0.4)), 0.0, 1.0);

  // the page, tinted: deep water is nearly bare paper, shallows take the chart's blue
  vec3 col = mix(uPaper, uSea, 0.7);
  float shoal = 1.0 - smoothstep(2.0, 11.0, depth);
  col = mix(col, uShoal, shoal * 0.85);
  col = mix(col, uShoal * 0.93, (1.0 - smoothstep(0.0, 2.2, depth)) * 0.6);
  // swell as a wash: crests lift to bare paper, troughs take a little more tint
  float crest = clamp(h / max(uAmp * 1.5, 0.001), -1.0, 1.0);
  col = mix(col, vec3(0.985, 0.98, 0.965), smoothstep(0.15, 1.0, crest) * 0.62 * uAlive);
  col = mix(col, uSea * 0.9, smoothstep(0.05, 1.0, -crest) * 0.42 * uAlive);

  float ink = 0.0, blue = 0.0;
  // graticule: printed on the water, so speed and distance can be read off it
  float g1 = max(pen(vXZ.x / uGrid, 1.1 * w), pen(vXZ.y / uGrid, 1.1 * w));
  float g2 = max(pen(vXZ.x / (uGrid * 0.2), 0.9 * w), pen(vXZ.y / (uGrid * 0.2), 0.9 * w));
  ink = max(ink, g1 * 0.26); ink = max(ink, g2 * 0.1);
  // depth contours at 2, 5 and 10 m in blue ink; the 2 m line is the danger line and is dotted
  if (uDepthOn > 0.5) {
    float fd = fwidth(depth) + 1e-5;
    float c5 = 1.0 - smoothstep(0.6 * w, 0.6 * w + 1.0, abs(depth - 5.0) / fd);
    float c10 = 1.0 - smoothstep(0.5 * w, 0.5 * w + 1.0, abs(depth - 10.0) / fd);
    float c2 = (1.0 - smoothstep(0.7 * w, 0.7 * w + 1.0, abs(depth - 2.0) / fd)) * step(0.45, fract((vXZ.x + vXZ.y) * 0.35));
    blue = max(max(c5 * 0.75, c10 * 0.5), c2 * 0.9) * (1.0 - smoothstep(0.5, 2.0, fd));
  }
  // the sea itself, drawn: contours of the moving surface, heavier on the crests
  float near = 1.0 - smoothstep(uFade.x * 0.25, uFade.x * 1.15, dist);
  // crests: one long stroke along the top of each wave (where the slope along the wind turns over), pen lifted now and then
  float sl = dot(gr, uWindV);
  float cl = (1.0 - smoothstep(0.55 * w, 0.55 * w + 1.0, abs(sl) / (fwidth(sl) + 1e-6))) * smoothstep(0.12, 0.5, crest) * (1.0 - smoothstep(0.004, 0.02, fwidth(sl) / max(uAmp, 0.02)));
  cl *= smoothstep(0.3, 0.55, noise(vXZ * 0.21 + uTime * 0.06));
  // and a fainter contour or two of the surface between them, so the swell has a shape
  float lv = h / max(uAmp * 0.9, 0.001);
  float wl = pen(lv, 0.9 * w) * 0.13 * smoothstep(0.3, 0.55, noise(vXZ * 0.4 - uTime * 0.04));
  float wink = max(cl * 0.8, wl) * uAlive * mix(0.5, 1.0, near);
  // wind ripples near the boat: short strokes running across the wind
  vec2 q = vec2(dot(vXZ, uWindV), dot(vXZ, vec2(-uWindV.y, uWindV.x)));
  float rp = q.x * 1.9 - uTime * 2.2 + 1.3 * sin(q.y * 0.55 + q.x * 0.2) + 0.7 * sin(q.y * 1.3 - uTime * 0.3);
  float rl = pen(rp / 6.2832, 0.9 * w) * smoothstep(0.52, 0.72, noise(vec2(q.x * 0.12 - uTime * 0.25, q.y * 0.5)));
  wink = max(wink, rl * 0.3 * uAlive * near);
  // a gust is ruled close across the wind and washed darker: you see it coming
  float gl = pen(q.x / 0.7 + 0.6 * sin(q.y * 0.9 + uTime * 0.7), 1.0 * w) * smoothstep(0.3, 0.6, noise(vec2(q.x * 0.5 - uTime * 0.9, q.y * 0.25)));
  wink = max(wink, gl * gust * 0.55 * uAlive);
  col = mix(col, uSea * 0.84, gust * 0.45 * uAlive);
  // white horses when it blows: crests left as bare paper
  float cap = smoothstep(0.62, 0.95, crest) * smoothstep(0.45, 0.75, noise(q * vec2(0.16, 0.7) + vec2(-uTime * 0.35, 0.0))) * smoothstep(0.1, 0.5, uWindK + 0.4 * gust);
  col = mix(col, vec3(1.0), cap * 0.85 * uAlive * near);
  // hatching: the far face of each wave, and anything's shadow
  float lee = smoothstep(0.03, 0.16, dot(n.xz, uWindV)) * uAlive;
  float shadow = 0.0;
  #ifdef USE_SHADOWMAP
    shadow = 1.0 - getShadowMask();
  #endif
  float ha = pen((vXZ.x + vXZ.y) / 0.42, 0.9 * w);
  float hb = pen((vXZ.x - vXZ.y) / 0.42, 0.9 * w);
  wink = max(wink, ha * lee * 0.2 * (1.0 - smoothstep(14.0, 55.0, vDist)));
  ink = max(ink, max(ha, hb * 0.6) * shadow * 0.55);
  col = mix(col, col * 0.9, shadow * 0.5);

  col = mix(col, uBlueInk, blue * 0.55);
  col = mix(col, uWaterInk, clamp(wink, 0.0, 1.0));
  col = mix(col, uInk, clamp(ink, 0.0, 1.0));
  // the limit of the survey: a pecked line, and beyond it the sheet is blank
  if (uDepthOn > 0.5) {
    float fl = fwidth(limit) + 1e-5;
    float ll = (1.0 - smoothstep(0.7 * w, 0.7 * w + 1.0, abs(limit) / fl)) * step(0.5, fract((vXZ.x + vXZ.y) / (fl * 14.0)));
    col = mix(col, uInk, ll * 0.7);
    fade *= 1.0 - smoothstep(0.0, 60.0, limit);
  }
  gl_FragColor = vec4(col, fade);
  #include <colorspace_fragment>
}`

const landPatch = (sh, U) => {
  Object.assign(sh.uniforms, U)
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying vec3 vWn;')
    .replace('#include <fog_vertex>', '#include <fog_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz; vWn = normalize(mat3(modelMatrix) * objectNormal);')
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>
      varying vec3 vWp; varying vec3 vWn; uniform vec3 uInk, uBuff, uPaper; uniform float uPx, uStep, uAlive;
      float lpen(float v, float w){ float fw = fwidth(v); float d = abs(fract(v - 0.5) - 0.5) / max(fw, 1e-5);
        return (1.0 - smoothstep(w * 0.5, w * 0.5 + 1.0, d)) * (1.0 - smoothstep(0.25, 0.55, fw)); }`)
    .replace('#include <opaque_fragment>', `
      if (vWp.y < -0.05) discard;
      float lit = clamp(dot(normalize(vWn), normalize(vec3(-0.45, 0.8, 0.4))), 0.0, 1.0);
      vec3 c = mix(uBuff * 0.9, mix(uBuff, uPaper, 0.35), lit);
      // the foreshore: a paler band, then the coastline in firm ink
      c = mix(c, mix(uBuff, uPaper, 0.6), 1.0 - smoothstep(0.3, 1.6, vWp.y));
      float lv = vWp.y / uStep;
      float cont = lpen(lv, 1.0 * uPx) * 0.42 * smoothstep(0.6, 1.4, vWp.y);
      float idx = lpen(lv / 5.0, 1.7 * uPx) * 0.6 * smoothstep(0.6, 1.4, vWp.y);
      float fy = fwidth(vWp.y) + 1e-5;
      float coast = 1.0 - smoothstep(1.4 * uPx, 1.4 * uPx + 1.0, abs(vWp.y - 0.28) / fy);
      // steep ground is hachured
      float steep = smoothstep(0.55, 0.8, 1.0 - normalize(vWn).y);
      float hach = lpen((vWp.x * 0.7 + vWp.z + vWp.y * 1.3) / 1.1, 0.9 * uPx) * steep * 0.4;
      float k = max(max(cont, idx), max(coast * 0.9, hach));
      c = mix(c, uInk, clamp(k, 0.0, 1.0));
      outgoingLight = c;
      #include <opaque_fragment>`)
}

const FONT_SERIF = '"Source Serif 4", Georgia, serif', FONT_MONO = '"IBM Plex Mono", ui-monospace, monospace'

export function installChartLook(world, { grid = 100 } = {}) {
  const env = world.env, group = new THREE.Group()
  group.name = 'chart-look'
  world.scene.add(group)
  const undo = []
  const px = () => world.pixelRatio || 1

  // ----- the page takes the place of sky and painted sea -----
  const was = { sea: env.sea.visible, sky: env.sky.visible, tone: world.renderer.toneMapping, envI: world.scene.environmentIntensity }
  env.sea.visible = false; env.sky.visible = false
  world.renderer.toneMapping = THREE.NoToneMapping
  // the place code switches sea and sky back on when the scene is reset: keep them off while the look is on
  undo.push(world.onTick(() => { if (env.sea.visible) env.sea.visible = false; if (env.sky.visible) env.sky.visible = false }, ORDER.env + 1))

  // ----- sea -----
  const E = env._seaU // the engine's own sea uniforms: the same waves, depth survey, wind and gusts, so the drawing can never disagree with the water
  const U = {
    ...THREE.UniformsLib.lights,
    uTime: E.uTime, uWA: E.uWA, uWB: E.uWB, uAmp: E.uAmp, uWindV: E.uWindV, uWindK: E.uWindK, uGust: E.uGust,
    uDepthTex: E.uDepthTex, uDepthBox: E.uDepthBox, uDepthOn: E.uDepthOn,
    uAlive: { value: 1 }, uFocus: { value: new THREE.Vector2() }, uFade: { value: new THREE.Vector2(60, 200) }, uClip: { value: new THREE.Vector4(0, 0, 0, 0) },
    uPaper: { value: new THREE.Color(PAPER) }, uInk: { value: new THREE.Color(INK) }, uSea: { value: new THREE.Color(SEA_TINT) }, uShoal: { value: new THREE.Color(SHOAL) }, uBlueInk: { value: new THREE.Color(0x2f6f93) }, uWaterInk: { value: new THREE.Color(0x24577a) },
    uPx: { value: 1 }, uGrid: { value: grid },
  }
  const seaMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: seaVert, fragmentShader: seaFrag, transparent: true, lights: true, fog: false, side: THREE.DoubleSide,
    defines: { NW: E.uWA.value.length, NG: E.uGust.value.length } })
  const sea = new THREE.Mesh(env.sea.geometry, seaMat)
  sea.name = 'chart-sea'; sea.receiveShadow = true; sea.renderOrder = 1; sea.frustumCulled = false
  group.add(sea)

  // ----- land -----
  const LU = { uInk: U.uInk, uBuff: { value: new THREE.Color(BUFF) }, uPaper: U.uPaper, uPx: U.uPx, uStep: { value: 4 }, uAlive: U.uAlive }
  const landMaterial = () => { const m = new THREE.MeshLambertMaterial({ color: 0xffffff }); m.onBeforeCompile = (sh) => landPatch(sh, LU); return m }

  // The archipelago as the chart draws it: land in buff with contours, the far hills a faint wash, woods in grey-green.
  // Meshes are found by name (see game/map.js): 'terrain', 'far', 'trees', 'built'. Undone by dispose().
  function restyle(root) {
    const lm = landMaterial()
    root.traverse((o) => {
      if (!o.isMesh && !o.isInstancedMesh) return
      const kind = o.name || o.parent?.name
      const old = o.material
      if (kind === 'terrain') { o.material = lm; undo.push(() => { o.material = old }) }
      else if (kind === 'far') { const v = o.visible; o.visible = false; undo.push(() => { o.visible = v }) } // the far shore is off this sheet
      else if (kind === 'trees') { const c = old.color.getHex(); old.color.set(0xb7bfa6); undo.push(() => old.color.set(c)) }
    })
    undo.push(() => lm.dispose())
  }

  // ----- lettering and symbols printed on the water -----
  const flat = new THREE.Group(); flat.name = 'chart-print'; group.add(flat)
  const printMat = (tex, opacity = 1) => new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, depthWrite: false, depthTest: false, fog: true, toneMapped: false })
  const texCache = new Map()
  function textTex(text, kind) {
    const key = kind + '|' + text
    if (texCache.has(key)) return texCache.get(key)
    const c = document.createElement('canvas'), x = c.getContext('2d'), H = 64
    const font = kind === 'place' ? `650 42px ${FONT_SERIF}` : kind === 'water' ? `italic 500 44px ${FONT_SERIF}` : kind === 'sounding' ? `italic 500 40px ${FONT_SERIF}` : `500 34px ${FONT_MONO}`
    const t = kind === 'place' || kind === 'note' ? text.toUpperCase() : text
    x.font = font
    const sp = kind === 'place' ? 7 : kind === 'water' ? 10 : kind === 'note' ? 4 : 0
    const wpx = Math.ceil(x.measureText(t).width + sp * t.length) + 12
    c.width = wpx; c.height = H
    x.font = font; x.textBaseline = 'middle'; x.fillStyle = kind === 'water' || kind === 'sounding' ? '#2f5f80' : kind === 'note' ? '#a3327a' : '#0f2236'
    try { x.letterSpacing = sp + 'px' } catch {}
    x.fillText(t, 6, H / 2 + 2)
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter
    const r = { tex, aspect: wpx / H }
    texCache.set(key, r); return r
  }
  const labels = []
  const unit = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  function label(text, x, z, { size = 14, kind = 'place', rot = 0, opacity = kind === 'sounding' ? 0.7 : 0.9 } = {}) {
    const { tex, aspect } = textTex(String(text), kind)
    const m = new THREE.Mesh(unit, printMat(tex, opacity))
    m.position.set(x, 0.05, z); m.rotation.y = rot; m.renderOrder = 2; m.userData = { size, aspect, kind, x, z, ox: 0, oz: 0, far: 0 }
    m.scale.set(size * aspect, 1, size); flat.add(m); labels.push(m); look_dirty = true; return m
  }
  // Names must not print over each other when the whole sheet is in view. Worked out once for the overview's scale:
  // the bigger name keeps its place, a smaller one moves below / above / beside its spot, and one with no room is left
  // off the small-scale sheet (it prints again as the camera comes down).
  let look_dirty = false
  let FAR_PPM = 0.2 // pixels per metre of the small-scale view the names are spaced for; follows the overview's real scale (a phone's sheet is smaller)
  const farSize = (u) => Math.max(u.size, (u.kind === 'water' ? 16 : 14.5) / FAR_PPM * (u.size / 12))
  function declutter() {
    look_dirty = false
    const placed = []
    const hit = (a) => placed.some((b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.z - b.z) < (a.h + b.h) / 2)
    for (const m of [...labels].filter((m) => m.rotation.y === 0).sort((a, b) => b.userData.size - a.userData.size || (a.userData.kind === 'place' ? -1 : 1))) {
      const u = m.userData, h = farSize(u) * 0.8, w = farSize(u) * u.aspect * 0.96
      u.ox = u.oz = 0; u.crowd = true
      for (const [dx, dz] of [[0, 0], [0, 1.25], [0, -1.6], [0.62, 0.5], [-0.62, 0.5], [0.62, -0.9], [-0.62, -0.9], [0, 2.4], [0, -2.8]]) {
        const r = { x: u.x + dx * w, z: u.z + dz * h, w, h }
        if (!hit(r)) { placed.push(r); u.ox = dx * w; u.oz = dz * h; u.crowd = false; break }
      }
    }
  }
  function rose(x, z, radius = 60, variation = 0) {
    const S = 1024, c = document.createElement('canvas'); c.width = c.height = S
    const g = c.getContext('2d'); g.translate(S / 2, S / 2); g.strokeStyle = g.fillStyle = '#a3327a'; g.lineCap = 'butt'
    const R = S / 2 - 8
    g.lineWidth = 2.2; g.beginPath(); g.arc(0, 0, R, 0, 7); g.stroke(); g.lineWidth = 1.4; g.beginPath(); g.arc(0, 0, R * 0.88, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, R * 0.6, 0, 7); g.stroke()
    for (let d = 0; d < 360; d += 2) { const a = (d - 90) * Math.PI / 180, l = d % 30 === 0 ? 0.11 : d % 10 === 0 ? 0.075 : 0.04; g.lineWidth = d % 10 === 0 ? 2.2 : 1.1
      g.beginPath(); g.moveTo(Math.cos(a) * R, Math.sin(a) * R); g.lineTo(Math.cos(a) * R * (1 - l), Math.sin(a) * R * (1 - l)); g.stroke() }
    g.font = `500 30px ${FONT_MONO}`; g.textAlign = 'center'; g.textBaseline = 'middle'
    for (let d = 0; d < 360; d += 30) { g.save(); g.rotate(d * Math.PI / 180); g.fillText(String(d).padStart(3, '0'), 0, -R * 0.81); g.restore() }
    // inner (magnetic) ring and the north star
    g.save(); g.rotate(variation * Math.PI / 180)
    for (let d = 0; d < 360; d += 5) { const a = (d - 90) * Math.PI / 180, l = d % 45 === 0 ? 0.12 : 0.05; g.lineWidth = 1.3; g.beginPath(); g.moveTo(Math.cos(a) * R * 0.6, Math.sin(a) * R * 0.6); g.lineTo(Math.cos(a) * R * (0.6 - l), Math.sin(a) * R * (0.6 - l)); g.stroke() }
    g.restore()
    g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, R * 0.56); g.lineTo(0, -R * 0.56); g.moveTo(-R * 0.56, 0); g.lineTo(R * 0.56, 0); g.stroke()
    g.beginPath(); g.moveTo(0, -R * 0.56); g.lineTo(-R * 0.045, -R * 0.38); g.lineTo(R * 0.045, -R * 0.38); g.closePath(); g.fill()
    g.beginPath(); g.arc(0, 0, R * 0.02, 0, 7); g.fill()
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8
    const m = new THREE.Mesh(unit, printMat(tex, 0.62)); m.scale.set(radius * 2, 1, radius * 2); m.position.set(x, 0.04, z); m.renderOrder = 2
    flat.add(m); undo.push(() => tex.dispose()); return m
  }

  // Soundings: depths printed over the water, all in one mesh. They keep a reading size as the camera climbs.
  function soundings(pts) { // [{ x, z, d }]
    const vals = [...new Set(pts.map((p) => p.t))], cell = 64, cols = 8, rows = Math.ceil(vals.length / cols)
    const c = document.createElement('canvas'); c.width = cols * cell; c.height = Math.max(1, rows) * cell
    const g = c.getContext('2d'); g.fillStyle = '#2f5f80'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `italic 500 34px ${FONT_SERIF}`
    vals.forEach((v, i) => g.fillText(v, (i % cols) * cell + cell / 2, Math.floor(i / cols) * cell + cell / 2 + 2))
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4
    const n = pts.length, pos = new Float32Array(n * 12), off = new Float32Array(n * 8), uv = new Float32Array(n * 8), idx = []
    const Q = [[-1, -1], [1, -1], [-1, 1], [1, 1]]
    pts.forEach((p, i) => {
      const k = vals.indexOf(p.t), u0 = (k % cols) / cols, v0 = 1 - (Math.floor(k / cols) + 1) / Math.max(1, rows)
      Q.forEach(([a, b], j) => { pos.set([p.x, 0.05, p.z], i * 12 + j * 3); off.set([a, b], i * 8 + j * 2); uv.set([u0 + ((a + 1) / 2) / cols, v0 + ((1 - b) / 2) / Math.max(1, rows)], i * 8 + j * 2) })
      idx.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4 + 1, i * 4 + 2, i * 4 + 3)
    })
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aOff', new THREE.BufferAttribute(off, 2)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx)
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { uMap: { value: tex }, uSize: SU, uFocus: U.uFocus, uFade: U.uFade }, transparent: true, depthTest: false, depthWrite: false,
      vertexShader: `attribute vec2 aOff; uniform float uSize; varying vec2 vUv; varying vec2 vXZ; void main(){ vUv = uv; vec3 p = position; p.xz += aOff * uSize; vXZ = position.xz; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform sampler2D uMap; uniform vec2 uFocus, uFade; varying vec2 vUv; varying vec2 vXZ;
        void main(){ vec4 t = texture2D(uMap, vUv); float fade = 1.0 - smoothstep(uFade.x * 0.7, uFade.y * 0.8, distance(vXZ, uFocus)); gl_FragColor = vec4(t.rgb, t.a * 0.62 * fade);
        #include <colorspace_fragment>
        }` }))
    m.frustumCulled = false; m.renderOrder = 2; flat.add(m)
    undo.push(() => { tex.dispose(); geo.dispose(); m.material.dispose() })
    return m
  }
  const SU = { value: 4 }

  // ----- the track: where she has been, pencilled on the chart -----
  const TN = 1500
  const tgeo = new THREE.BufferGeometry()
  const tpos = new Float32Array(TN * 6), tuv = new Float32Array(TN * 4), tidx = []
  for (let i = 0; i < TN - 1; i++) tidx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  tgeo.setAttribute('position', new THREE.BufferAttribute(tpos, 3)); tgeo.setAttribute('uv', new THREE.BufferAttribute(tuv, 2)); tgeo.setIndex(tidx); tgeo.setDrawRange(0, 0)
  const TU = { uInk: { value: new THREE.Color(INK) }, uLen: { value: 0 }, uFocus: U.uFocus, uFade: U.uFade }
  const tmat = new THREE.ShaderMaterial({ uniforms: TU, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 vUv; varying vec2 vXZ; void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vXZ = wp.xz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `uniform vec3 uInk; uniform float uLen; uniform vec2 uFocus, uFade; varying vec2 vUv; varying vec2 vXZ;
      void main(){ float dash = step(0.38, fract(vUv.x / 5.0)); float edge = 1.0 - smoothstep(0.55, 1.0, abs(vUv.y));
        float old = smoothstep(uLen - 900.0, uLen - 200.0, vUv.x) * 0.55 + 0.25; float fade = 1.0 - smoothstep(uFade.x, uFade.y, distance(vXZ, uFocus));
        gl_FragColor = vec4(uInk, dash * edge * old * fade);
        #include <colorspace_fragment>
      }` })
  const tmesh = new THREE.Mesh(tgeo, tmat); tmesh.frustumCulled = false; tmesh.renderOrder = 3; group.add(tmesh)
  const track = {
    pts: [], len: 0, width: 0.32,
    reset() { this.pts.length = 0; this.len = 0; tgeo.setDrawRange(0, 0) },
    add(x, z) {
      const P = this.pts, last = P[P.length - 1]
      if (last && Math.hypot(x - last[0], z - last[1]) < 2.5) return
      if (last) this.len += Math.hypot(x - last[0], z - last[1])
      P.push([x, z, this.len]); if (P.length > TN) P.shift()
      this._write()
    },
    _write() {
      const P = this.pts, w = this.width
      for (let i = 0; i < P.length; i++) {
        const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)]
        let nx = -(b[1] - a[1]), nz = b[0] - a[0]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l
        tpos.set([P[i][0] + nx * w, 0.06, P[i][1] + nz * w, P[i][0] - nx * w, 0.06, P[i][1] - nz * w], i * 6)
        tuv.set([P[i][2], 1, P[i][2], -1], i * 4)
      }
      tgeo.attributes.position.needsUpdate = true; tgeo.attributes.uv.needsUpdate = true
      tgeo.setDrawRange(0, Math.max(0, (P.length - 1) * 6)); TU.uLen.value = this.len
    },
  }

  // ----- wind, drawn: short ink strokes carried downwind over the water -----
  const WN = 90, wgeo = new THREE.InstancedBufferGeometry()
  wgeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, -1, 0.5, 0, -1, -0.5, 0, 1, 0.5, 0, 1]), 3))
  wgeo.setIndex([0, 2, 1, 1, 2, 3])
  const seed = new Float32Array(WN * 4); for (let i = 0; i < WN * 4; i++) seed[i] = Math.random()
  wgeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4)); wgeo.instanceCount = WN
  const WU = { uTime: U.uTime, uFocus: U.uFocus, uWindV: U.uWindV, uKn: { value: 12 }, uInk: U.uInk, uAlive: U.uAlive, uSpan: { value: 140 } }
  const wmat = new THREE.ShaderMaterial({ uniforms: WU, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 aSeed; uniform float uTime, uKn, uSpan; uniform vec2 uFocus, uWindV; varying float vA; varying vec2 vP;
      void main(){ float sp = uKn * 0.5144 * 1.6; float life = 2.2 + aSeed.z * 2.0; float t = uTime / life + aSeed.w * 7.0; float k = fract(t); float gen = floor(t);
        vec2 cell = vec2(fract(aSeed.x + gen * 0.37), fract(aSeed.y + gen * 0.61)) - 0.5;
        vec2 base = floor(uFocus / uSpan + 0.5) * uSpan + cell * uSpan; base += (step(uSpan * 0.5, uFocus - base) - step(uSpan * 0.5, base - uFocus)) * uSpan;
        vec2 c = base + uWindV * sp * k * life; float len = 2.0 + uKn * 0.28;
        vec2 side = vec2(-uWindV.y, uWindV.x);
        vec2 p = c + uWindV * position.z * len + side * position.x * 0.2;
        vA = sin(k * 3.14159) * (1.0 - smoothstep(uSpan * 0.3, uSpan * 0.5, distance(c, uFocus))); vP = position.xz;
        gl_Position = projectionMatrix * viewMatrix * vec4(p.x, 1.6 + aSeed.z * 1.5, p.y, 1.0); }`,
    fragmentShader: `uniform vec3 uInk; uniform float uAlive; varying float vA; varying vec2 vP;
      void main(){ float taper = smoothstep(-1.0, 0.2, vP.y) ; gl_FragColor = vec4(uInk, vA * 0.5 * taper * uAlive);
        #include <colorspace_fragment>
      }` })
  const windMarks = new THREE.Mesh(wgeo, wmat); windMarks.frustumCulled = false; windMarks.renderOrder = 4; group.add(windMarks)

  const look = world.chartLook = {
    group, sea, track, windMarks, landMaterial, restyle, label, rose, soundings, uniforms: U, labels,
    alive: 1, reach: 1,
    live(to, secs = 2) { this._live = { from: this.alive, to, t: 0, secs } },
    setClip(x, y, w, h) { this._clip = x == null ? null : [x, y, w, h] },
    dispose() {
      for (const f of undo) f()
      world.renderer.setScissorTest(false)
      env.sea.visible = was.sea; env.sky.visible = was.sky; world.renderer.toneMapping = was.tone
      group.traverse((o) => { if (o.material) { o.material.map?.dispose?.(); o.material.dispose() } if (o.geometry && o.geometry !== env.sea.geometry && o.geometry !== unit) o.geometry.dispose() })
      for (const v of texCache.values()) v.tex.dispose()
      group.removeFromParent()
    },
  }

  undo.push(world.onTick(() => {
    const f = world.cam?.focus, d = world.cam?.distance || 30
    U.uPx.value = px()
    const lv = look._live
    if (lv) { lv.t += (world.realDt || 0.016) / Math.max(0.01, lv.secs); const k = Math.min(1, lv.t); look.alive = lv.from + (lv.to - lv.from) * k * k * (3 - 2 * k); if (k >= 1) look._live = null }
    U.uAlive.value = look.alive
    sea.position.copy(env.sea.position)
    if (f) U.uFocus.value.set(f.x, f.z)
    // how far the drawing runs before the page takes over: further when the camera is high or far
    const el = Math.max(0.12, Math.sin((world.cam?.v?.el || 20) * Math.PI / 180))
    const reach = look.reach || 1
    U.uFade.value.set((d * 2.2 + 40) * reach * (0.6 + el), (d * 5.2 + 150) * reach * (0.6 + el))
    { const vis = world.env?.visibility; if (!look.flat && vis && isFinite(vis)) U.uFade.value.set(Math.min(U.uFade.value.x, vis * 0.3), Math.min(U.uFade.value.y, vis * 0.95)) } // fog: the drawing runs out into bare paper where the eye would
    // seen from high up the sheet reads as a chart: a wider sea, a coarser graticule, lettering at reading size
    const high = d * (0.35 + el)
    U.uGrid.value = high > 1400 ? 500 : 100
    // lettering never drops below a reading size on screen, however high the camera
    const ppm = world.height / (2 * Math.max(1, d) * Math.tan(((world.camera.fov || 40) * Math.PI) / 360))
    const k = Math.round(Math.max(1, 12 / ppm / 12) * 20) / 20
    SU.value = Math.max(4, 7.5 / ppm)
    if (look.flat) { const fp = Math.min(0.3, Math.max(0.08, Math.round(ppm * 40) / 40)); if (fp !== FAR_PPM) { FAR_PPM = fp; look_dirty = true } }
    if (look_dirty) { declutter(); look._k = -1 }
    if (k !== look._k) { look._k = k; for (const m of labels) { const u = m.userData, s = Math.max(u.size, (u.kind === 'water' ? 16 : 14.5) / ppm * (u.size / 12))
      const f = Math.min(1, Math.max(0, (s - u.size) / Math.max(1, farSize(u) - u.size))) // 0 close to: the name sits on its place; 1 from overhead: where there is room for it
      m.scale.set(s * u.aspect, 1, s); m.position.x = u.x + u.ox * f; m.position.z = u.z + u.oz * f; m.visible = !(u.crowd && f > 0.45) } }
    WU.uKn.value = world.wind.kn
    const c = look._clip, pr = px(), H = world.height
    if (c) U.uClip.value.set(c[0] * pr, (H - c[1] - c[3]) * pr, c[2] * pr, c[3] * pr); else U.uClip.value.set(0, 0, 0, 0)
    // seen flat from above nothing leaves the sheet: the whole picture is cut at the neat line
    const flatOn = !!c && look.flat
    if (flatOn !== look._sc) { look._sc = flatOn; world.renderer.setScissorTest(flatOn) }
    if (flatOn) world.renderer.setScissor(c[0], H - c[1] - c[3], c[2], c[3])
    const fog = world.scene.fog; if (fog) { fog.color.set(PAPER); fog.near = U.uFade.value.x * 0.9; fog.far = U.uFade.value.y * 1.25 }
  }, ORDER.cam + 2))
  return look
}
