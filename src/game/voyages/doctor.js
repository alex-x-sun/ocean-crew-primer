// The doctor's run (autumn, reef): twenty-five knots easing in steps to ten, and one late kick. Reef for the wind you have; shake it out when it goes.
import { voyage, T, at, held, loadCargo, bell, tell } from './kit.js'

const PIER = at('village', { x: 1262, z: 40 }), OFF = at('villageOff', { x: 1120, z: 40 })
const STEPS = [[70, 20], [140, 15], [210, 10]], KICK = 265, DUSK = 400, DARK = 470

export default voyage('doctor', {
  start: { x: -102, z: 835, heading: 20 }, wind: { from: 185, kn: 25 }, hold: 0.5,
  setup(game, f) {
    f.cargo = loadCargo(game, { trait: 'passenger', deadline: 'dusk', heelLimit: 30 })
    const L = (f.L = game.map.lanes[0])
    f.traffic = [
      game.spawn(T.ship({ path: [{ x: L.a.x - 45, z: -1650 }, { x: L.a.x - 45, z: 1650 }] }), { x: L.a.x - 45, z: -1500, heading: 180, speed: 12 }),
      game.spawn(T.ship({ path: [{ x: L.a.x + 45, z: 1650 }, { x: L.a.x + 45, z: -1650 }], hull: 0x2a4d6e }), { x: L.a.x + 45, z: 1100, heading: 0, speed: 10 }),
    ]
    for (const [t, kn] of STEPS) game.after(t, () => { game.wind = { kn }; game.toast('The wind is easing: ' + kn + ' knots') })
    game.after(KICK, () => { f.kick = game.t + 2.5; f.kickHeel = 0; game.gust({ kn: 12, secs: 16 }) })
    game.after(DUSK, () => game.setTime('dusk'))
    game.marker(OFF, 'Farland village')
  },
  tick(game, dt, f) {
    const b = game.boat, kn = game.world.wind.kn
    game.beat(0, game.t > 4 && game.t < 30 && b.reef < 1)
    game.beat(1, held(f, 'slowT', game.t > 60 && kn < 16 && b.reef > 0 && Math.abs(b.speed) < 5.5, dt) > 6)
    if (b.reef < (f.reef ?? 0) && kn < 17) game.beat(2)
    f.reef = b.reef
    if (f.kick && game.t > f.kick) {
      f.kickHeel = Math.max(f.kickHeel, Math.abs(b.heel))
      if (Math.abs(b.heel) > 42) { game.beat(4); f.down = true }
      if (game.t > f.kick + 16) { if (!f.down) game.beat(3, b.reef > 0 || f.kickHeel < 30); f.kick = null }
    }
    tell(game, 'Is it always like this? ...Do not answer', b.z < 760 && b.reef > 0 && game.t > 20)
    tell(game, 'Tops are coming off the waves less', kn < 21 && game.t > 60)
    tell(game, 'Lane ahead, and a ship in it', b.x > f.L.a.x - f.L.width / 2 - 260 && !f.across)
    tell(game, 'I can see the church', f.across === true && game.t > 60 && game.t < DUSK)
    f.over = kn > 19 && b.reef < 1; f.under = kn < 15 && b.reef > 0
    if (!f.across && b.x > f.L.a.x + f.L.width / 2 + 15) { f.across = true; bell(game); game.marker(PIER, 'Farland pier') }
    if (!f.in && game.near(PIER, 70) && game.stopped(2)) { f.in = true; f.late = game.t > DARK; bell(game); game.beat(f.late ? 6 : 5) }
  },
  checks: (game, f, ck) => [
    ck(0, f.in || (!f.over && !f.under), f.under ? 1 : 0),
    ck(1, f.across),
    ck(2, f.in),
  ],
})
