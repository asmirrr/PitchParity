export type Match = {
  year: number
  date: string
  home: string
  away: string
  h: number
  a: number
  hh: number
  ha: number
}
export type Pair = [number, number]
export type Triple = [number, number, number]
export type Goal = { at: number; side: 0 | 1 }
export const day = (date: string) => Date.parse(date.slice(0, 10)) / 86400000

// Penalized Poisson log link. Update both intercepts exactly, then each
// disjoint block of team coefficients with diagonal Newton steps.
export function fit(history: Match[], before: string, windowDays = 730, penalty = 2) {
  const cutoff = day(before)
  const teams = new Map<string, number>()
  function index(team: string) {
    if (!teams.has(team)) teams.set(team, teams.size)
    return teams.get(team)!
  }
  const total = [0, 0]
  let weights = 0,
    count = 0
  const rows = []
  for (const m of history) {
    const age = cutoff - day(m.date)
    if (age <= 0 || age > windowDays) continue
    const w = 2 ** (-age / 365)
    weights += w
    total[0] += m.h * w
    total[1] += m.a * w
    rows.push({ i: index(m.home), j: index(m.away), w, h: m.h, a: m.a })
    count++
  }
  if (!count) throw Error('Missing training history')
  const base: Pair = [total[0] / weights, total[1] / weights]
  const n = teams.size,
    attack = new Float64Array(n),
    defense = new Float64Array(n)
  const residual = new Float64Array(n),
    expected = new Float64Array(n)
  let home = 0,
    away = 0
  for (let step = 0; step < 60; step++) {
    let sh = 0,
      sa = 0
    for (const r of rows) {
      sh += r.w * Math.exp(attack[r.i] + defense[r.j])
      sa += r.w * Math.exp(attack[r.j] + defense[r.i])
    }
    home = total[0] / sh
    away = total[1] / sa
    let change = 0
    for (const block of [attack, defense]) {
      residual.fill(0)
      expected.fill(0)
      for (const { i, j, w, h, a } of rows) {
        const x = block === attack ? i : j,
          y = block === attack ? j : i
        const mu = home * Math.exp(attack[i] + defense[j]),
          nu = away * Math.exp(attack[j] + defense[i])
        residual[x] += w * (h - mu)
        residual[y] += w * (a - nu)
        expected[x] += w * mu
        expected[y] += w * nu
      }
      // Centering absorbs the common shift into the two intercepts.
      let mean = 0
      for (let i = 0; i < n; i++) {
        const delta = (residual[i] - penalty * block[i]) / (expected[i] + penalty)
        change = Math.max(change, Math.abs(delta))
        block[i] += delta
        mean += block[i] / n
      }
      for (let i = 0; i < n; i++) block[i] -= mean
      home *= Math.exp(mean)
      away *= Math.exp(mean)
    }
    if (change < 1e-7) break
  }
  function rates(h: string, a: string): Pair {
    const i = teams.get(h) ?? -1,
      j = teams.get(a) ?? -1
    return [
      home * Math.exp((attack[i] ?? 0) + (defense[j] ?? 0)),
      away * Math.exp((attack[j] ?? 0) + (defense[i] ?? 0)),
    ]
  }
  return { rates, base, count }
}

function poisson(mu: number) {
  const p = [Math.exp(-mu)]
  for (let k = 1; k <= mu || p[k - 1] > 1e-13; k++) p.push((p[k - 1] * mu) / k)
  return p
}

export function forecast(rates: Pair, score: Pair, minute: number, rank = false) {
  const fraction = Math.max(0, Math.min(1, 1 - minute / 90))
  const left: Pair = [rates[0] * fraction, rates[1] * fraction]
  const [x, y] = left.map(poisson)
  const p: Triple = [0, 0, 0]
  const scores: { h: number; a: number; p: number }[] = []
  for (let i = 0; i < x.length; i++)
    for (let j = 0; j < y.length; j++) {
      const h = score[0] + i,
        a = score[1] + j,
        prob = x[i] * y[j]
      p[h > a ? 0 : h === a ? 1 : 2] += prob
      if (rank && prob > 0) scores.push({ h, a, p: prob })
    }
  const sum = p[0] + p[1] + p[2]
  for (let k = 0; k < 3; k++) p[k] /= sum
  return { p, left, scores: scores.sort((a, b) => b.p - a.p).slice(0, 5) }
}

export function tally(goals: Goal[], minute: number) {
  const score: Pair = [0, 0]
  for (const g of goals) if (g.at <= minute) score[g.side]++
  return score
}

export function measure(p: Triple, target: number) {
  const pick = p.indexOf(Math.max(...p))
  return {
    pick,
    hit: Number(pick === target),
    loss: -Math.log(Math.max(p[target], 1e-15)),
    brier: p.reduce((s, v, i) => s + (v - Number(i === target)) ** 2, 0),
  }
}

export function backtest(history: Match[], year: number, minute: 0 | 45, windowDays: number) {
  let date = '',
    model: ReturnType<typeof fit> | undefined,
    previous: ReturnType<typeof fit> | undefined
  return history
    .filter((m) => m.year === year)
    .map((m) => {
      if (!model || date !== m.date) {
        date = m.date
        model = fit(history, date, windowDays)
        previous = fit(history, date, windowDays, 5)
      }
      const score: Pair = minute ? [m.hh, m.ha] : [0, 0]
      const p = forecast(model.rates(m.home, m.away), score, minute).p
      const baseline = forecast(previous!.rates(m.home, m.away), score, minute).p
      const target = m.h > m.a ? 0 : m.h === m.a ? 1 : 2
      return {
        ...m,
        p,
        baseline,
        target,
        model: measure(p, target),
        reference: measure(baseline, target),
      }
    })
}
export type Prediction = ReturnType<typeof backtest>[number]
