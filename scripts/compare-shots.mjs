import games from '../src/results.json' with { type: 'json' }
import { day, fit, forecast, measure } from '../src/model.ts'

for (const year of [2023, 2024, 2025, 2026]) {
  const matches = games.filter((m) => m.year === year)
  const weights = [0, 0.25, 0.5, 0.75, 1]
  const results = Object.fromEntries(
    weights.map((w) => [w, { hit: 0, loss: 0, brier: 0, halfHit: 0, halfLoss: 0 }]),
  )
  let date = '',
    models = {}
  for (const match of matches) {
    if (date !== match.date) {
      date = match.date
      const training = games.filter((m) => day(date) - day(m.date) > 0 && day(date) - day(m.date) <= 730)
      const valid = training.filter((m) => m.hst != null && m.ast != null)
      const shots = valid.reduce((n, m) => n + m.hst + m.ast, 0)
      const ratio = shots ? valid.reduce((n, m) => n + m.h + m.a, 0) / shots : 0
      models = Object.fromEntries(
        weights.map((w) => {
          const transformed = training.map((m) =>
            m.hst == null || m.ast == null || !shots
              ? m
              : {
                  ...m,
                  h: (1 - w) * m.h + w * ratio * m.hst,
                  a: (1 - w) * m.a + w * ratio * m.ast,
                },
          )
          return [w, fit(transformed, date, 730, 2, false)]
        }),
      )
    }
    const target = match.h > match.a ? 0 : match.h === match.a ? 1 : 2
    for (const w of weights) {
      const rates = models[w].rates(match.home, match.away)
      const kickoff = measure(forecast(rates, [0, 0], 0).p, target)
      const half = measure(forecast(rates, [match.hh, match.ha], 45).p, target)
      results[w].hit += kickoff.hit
      results[w].loss += kickoff.loss
      results[w].brier += kickoff.brier
      results[w].halfHit += half.hit
      results[w].halfLoss += half.loss
    }
  }
  for (const w of weights)
    console.log(
      JSON.stringify({
        year,
        matches: matches.length,
        weight: w,
        ...Object.fromEntries(Object.entries(results[w]).map(([k, v]) => [k, v / matches.length])),
      }),
    )
}
