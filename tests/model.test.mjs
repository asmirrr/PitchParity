import { test } from 'node:test'
import assert from 'node:assert/strict'
import { backtest, fit, forecast, tally, measure, simulateGoals } from '../src/model.ts'
import games from '../src/results.json' with { type: 'json' }
import bundesliga from '../src/bundesliga.json' with { type: 'json' }
import laliga from '../src/laliga.json' with { type: 'json' }
import seriea from '../src/seriea.json' with { type: 'json' }
import ligue1 from '../src/ligue1.json' with { type: 'json' }
import champions from '../src/champions.json' with { type: 'json' }
import { regulationResults } from '../lib/champions.js'
import fixtureHandler, { fixtures } from '../api/fixtures.js'
import { clubs, leagues, teamFor } from '../src/teams.ts'

test('complete training seasons and current clubs', () => {
  for (let year = 2021; year <= 2025; year++) {
    const yearRows = games.filter((g) => g.year === year)
    assert.equal(new Set(yearRows.map((g) => g.home + '-' + g.away)).size, 380)
  }
  for (const g of games.filter((g) => g.year === 2026)) assert.ok(clubs[g.home] && clubs[g.away])
  assert.ok(games.every((g, i) => g.hh <= g.h && g.ha <= g.a && (!i || g.date >= games[i - 1].date)))
})
test('new leagues have distinct mapped clubs and sufficient historical data', () => {
  for (const [code, rows, count] of [
    ['D1', bundesliga, 18],
    ['SP1', laliga, 20],
    ['I1', seriea, 20],
    ['F1', ligue1, 18],
  ]) {
    const current = rows.filter((m) => m.year === 2026)
    const names = new Set(current.flatMap((m) => [m.home, m.away]))
    assert.equal(names.size, count)
    assert.deepEqual([...names].sort(), [...leagues[code].teams].sort())
    for (const team of names) assert.equal(teamFor(String(clubs[team][0])), team)
    assert.ok(rows.filter((m) => m.year < 2026).length > 1500)
    const matches = backtest(rows, 2025, 0, 730)
    assert.equal(matches.length, code === 'D1' || code === 'F1' ? 306 : 380)
    assert.ok(matches.every((m) => m.p.every(Number.isFinite)))
  }
})
test('fixtures route selects the requested league and rejects unknown codes', async () => {
  const original = globalThis.fetch
  let url
  globalThis.fetch = async (requested) => {
    url = requested
    return { ok: true, json: async () => ({ events: [] }) }
  }
  try {
    const response = {
      setHeader() {},
      end(body) {
        this.body = body
      },
    }
    await fixtureHandler({ url: '/api/fixtures?league=D1' }, response)
    assert.match(url, /soccer\/ger\.1\/scoreboard/)
    assert.deepEqual(JSON.parse(response.body).games, [])
    for (const [code, espn] of [
      ['I1', 'ita.1'],
      ['F1', 'fra.1'],
      ['UCL', 'uefa.champions'],
    ]) {
      await fixtureHandler({ url: '/api/fixtures?league=' + code }, response)
      assert.ok(url.includes('/soccer/' + espn + '/scoreboard'))
    }
    const invalid = {
      end(body) {
        this.body = body
      },
    }
    await fixtureHandler({ url: '/api/fixtures?league=invalid' }, invalid)
    assert.equal(invalid.statusCode, 400)
  } finally {
    globalThis.fetch = original
  }
})
test('Champions League clubs and backtest use competition-specific identifiers', () => {
  assert.equal(leagues.UCL.teams.length, 36)
  for (const name of leagues.UCL.teams) assert.equal(teamFor(String(clubs[name][0]), 'UCL'), name)
  assert.ok(
    champions.every((m, i) => clubs[m.home] && clubs[m.away] && (!i || m.date >= champions[i - 1].date)),
  )
  for (const year of [2023, 2024, 2025, 2026]) {
    const rows = backtest(champions, year, 45, 730)
    assert.ok(rows.length >= 100)
    assert.ok(rows.every((m) => m.p.every(Number.isFinite) && m.p.every((p, i) => p === m.baseline[i])))
  }
})
test('Champions League history keeps stoppage-time goals and excludes extra-time results', () => {
  const goal = (id, value) => ({ scoringPlay: true, team: { id }, clock: { value } })
  const match = {
    date: '2025-09-17T19:00Z',
    status: { type: { name: 'STATUS_FULL_TIME' } },
    competitions: [
      {
        competitors: [
          { id: '1', homeAway: 'home', score: '1' },
          { id: '2', homeAway: 'away', score: '1' },
        ],
        details: [goal('1', 2700), goal('2', 5400)],
      },
    ],
  }
  assert.deepEqual(regulationResults([match], 2025), [
    { year: 2025, date: '2025-09-17', home: 'ucl:1', away: 'ucl:2', h: 1, a: 1, hh: 1, ha: 0 },
  ])
  assert.deepEqual(
    regulationResults([{ ...match, status: { type: { name: 'STATUS_FINAL_AET' } } }], 2025),
    [],
  )
  match.competitions[0].details.pop()
  assert.deepEqual(regulationResults([match], 2025), [])
})
test('Champions League fixtures show the 90-minute score after extra time', () => {
  const event = {
    id: '9',
    date: '2026-05-01',
    status: {
      clock: 7200,
      period: 4,
      displayClock: '120',
      type: { name: 'STATUS_FINAL_AET', state: 'post', completed: true },
    },
    competitions: [
      {
        competitors: [
          { id: '1', homeAway: 'home', score: '2' },
          { id: '2', homeAway: 'away', score: '1' },
        ],
        details: [
          { scoringPlay: true, team: { id: '1' }, clock: { value: 2000 } },
          { scoringPlay: true, team: { id: '2' }, clock: { value: 5400 } },
          { scoringPlay: true, team: { id: '1' }, clock: { value: 6000 } },
          { scoringPlay: true, shootout: true, team: { id: '2' }, clock: { value: 7200 } },
        ],
      },
    ],
  }
  const [match] = fixtures({ events: [event] }, true)
  assert.deepEqual([match.h, match.a, match.minute, match.status], [1, 1, 90, '90-minute score'])
  assert.equal(match.goals.length, 2)
  event.competitions[0].details.shift()
  assert.equal(fixtures({ events: [event] }, true).length, 0)
})
test('Poisson outcomes normalize, mirror and match a known score probability', () => {
  for (const minute of [0, 1, 45, 87, 89, 90]) {
    const { p, scores } = forecast([1.2, 1.2], [1, 1], minute, true)
    assert.ok(Math.abs(p[0] - p[2]) < 1e-10)
    assert.ok(Math.abs(p[0] + p[1] + p[2] - 1) < 1e-12)
    assert.ok(scores.every((s) => s.h >= 1 && s.a >= 1))
  }
  assert.ok(Math.abs(forecast([1, 0], [0, 0], 0).p[1] - Math.exp(-1)) < 1e-10)
  assert.deepEqual(forecast([1.5, 2], [1, 2], 90).p, [0, 0, 1])
  assert.deepEqual(forecast([2, 2], [1, 1], 90).p, [0, 1, 0])
})
test('timeline excludes future goals', () => {
  const goals = [
    { at: 45, side: 1 },
    { at: 2, side: 0 },
  ]
  assert.deepEqual(tally(goals, 44), [1, 0])
  assert.deepEqual(tally(goals, 45), [1, 1])
})
test('automatic simulations sample goal counts at the model rates', () => {
  let seed = 123456
  const random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed / 2 ** 32
  }
  assert.deepEqual(simulateGoals([0, 0], random), [])
  const totals = [0, 0]
  for (let i = 0; i < 10000; i++) {
    for (const goal of simulateGoals([1.5, 0.8], random)) {
      assert.ok(goal.at >= 1 && goal.at <= 90)
      totals[goal.side]++
    }
  }
  assert.ok(Math.abs(totals[0] / 10000 - 1.5) < 0.06)
  assert.ok(Math.abs(totals[1] / 10000 - 0.8) < 0.06)
})
test('Poisson fit learns team strength, shrinks unfamiliar clubs and respects dates', () => {
  const history = Array.from({ length: 30 }, (_, i) => ({
    home: i % 2 ? 'A' : 'B',
    away: i % 2 ? 'B' : 'A',
    date: '2026-03-01',
    h: i % 2 ? 3 : 1,
    a: i % 2 ? 1 : 3,
  }))
  const model = fit(history, '2026-03-02')
  assert.ok(model.rates('A', 'B')[0] > model.rates('B', 'A')[0])
  assert.ok(model.rates('C', 'D').every(Number.isFinite))
  assert.throws(() => fit(history, '2026-03-01'))
  assert.throws(() => fit(history, '2026-04-01', 10))
})
test('later and same-day outcomes cannot change predictions, halftime only uses known score', () => {
  const rows = games.filter((g) => g.year < 2025 || g.date <= '2025-08-18')
  const date = rows.at(-1).date
  const changed = rows.map((m) => (m.date === date ? { ...m, h: 10, a: 10 } : m))
  for (const minute of [0, 45]) {
    const first = backtest(rows, 2025, minute, 730)
    const other = backtest(changed, 2025, minute, 730)
    assert.deepEqual(
      first.map((r) => r.p),
      other.map((r) => r.p),
    )
    assert.deepEqual(
      first.map((r) => r.baseline),
      other.map((r) => r.baseline),
    )
  }
  const halftime = rows.map((m) => (m.date === date ? { ...m, hh: 5, ha: 0 } : m))
  assert.notDeepEqual(backtest(rows, 2025, 45, 730).at(-1).p, backtest(halftime, 2025, 45, 730).at(-1).p)
})
test('Brier score uses all three outcomes, log loss uses the observed one', () => {
  const result = measure([0.5, 0.25, 0.25], 0)
  assert.equal(result.brier, 0.375)
  assert.equal(result.loss, Math.log(2))
  assert.equal(result.hit, 1)
})

test('backtest compares the updated model with the previous goals-only model', () => {
  const row = backtest(games, 2025, 45, 730)[0]
  const score = [row.hh, row.ha]
  const original = fit(games, row.date, 730, 2, false)
  assert.deepEqual(row.baseline, forecast(original.rates(row.home, row.away), score, 45).p)
  assert.notDeepEqual(row.p, row.baseline)
})
test('shots use earlier dates only and missing statistics fall back to goals', () => {
  const before = '2025-08-16'
  const altered = games.map((m) => (m.date >= before ? { ...m, hst: 500, ast: 0 } : m))
  assert.deepEqual(
    fit(games, before).rates('Arsenal', 'Chelsea'),
    fit(altered, before).rates('Arsenal', 'Chelsea'),
  )
  const noShots = games.map(({ hst, ast, ...m }) => m)
  assert.deepEqual(
    fit(noShots, before).rates('Arsenal', 'Chelsea'),
    fit(noShots, before, 730, 2, false).rates('Arsenal', 'Chelsea'),
  )
})
test('feed maps score and goals by side, caps stoppage time, and only returns match fields', () => {
  const event = {
    id: '123',
    date: '2026-12-22',
    status: { clock: 5400, period: 2, type: { state: 'in' } },
    competitions: [
      {
        competitors: [
          { id: '382', homeAway: 'away', score: '1' },
          { id: '359', homeAway: 'home', score: '0' },
        ],
        details: [{ team: { id: '382' }, clock: { value: 2700 }, scoringPlay: true }],
        extra: 'discard',
      },
    ],
  }
  const [game] = fixtures({ events: [event] })
  assert.deepEqual([game.h, game.a, game.minute], [0, 1, 89])
  assert.deepEqual(game.goals, [{ at: 45, side: 1 }])
  assert.equal(game.extra, undefined)
  event.status.type.completed = true
  assert.equal(fixtures({ events: [event] })[0].minute, 90)
})
