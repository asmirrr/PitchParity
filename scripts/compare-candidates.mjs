import { fit, forecast, measure } from '../src/model.ts'
import games from '../src/results.json' with { type: 'json' }

// Kickoff forecasts use a fit from strictly earlier dates for every candidate.
const rows = []
for (const year of [2023, 2024, 2025, 2026]) {
  let date = '', long, recent
  for (const match of games.filter((m) => m.year === year)) {
    if (date !== match.date) {
      date = match.date
      long = fit(games, date, 730, 2, false)
      recent = fit(games, date, 180, 2, false)
    }
    rows.push({ year, match, long: long.rates(match.home, match.away), recent: recent.rates(match.home, match.away) })
  }
}

for (const weight of [0, 0.25, 0.5, 1]) {
  for (const scale of [0.85, 1, 1.15]) {
    for (const draw of [-0.03, 0, 0.03]) {
      const seasons = []
      for (const year of [2023, 2024, 2025, 2026]) {
        const matches = rows.filter((r) => r.year === year)
        const totals = { hit: 0, loss: 0, brier: 0 }
        for (const { match, long, recent } of matches) {
          const rates = long.map((v, i) => scale * v ** (1 - weight) * recent[i] ** weight)
          const p = forecast(rates, [0, 0], 0).p
          const adjustedDraw = Math.max(0, Math.min(1, p[1] + draw))
          const factor = (1 - adjustedDraw) / (1 - p[1])
          p[0] *= factor
          p[1] = adjustedDraw
          p[2] *= factor
          if (p.some((value) => value < 0 || value > 1)) throw new Error('Invalid candidate probability')
          const result = measure(p, match.h > match.a ? 0 : match.h === match.a ? 1 : 2)
          for (const key of Object.keys(totals)) totals[key] += result[key]
        }
        seasons.push({ year, matches: matches.length, ...Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, v / matches.length])) })
      }
      console.log(JSON.stringify({ weight, scale, draw, seasons }))
    }
  }
}
