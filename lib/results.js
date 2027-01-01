// Retain only dates, team names, half-time and regulation scores.
export async function seasonResults(year) {
  const id = String(year).slice(-2) + String(year + 1).slice(-2)
  const res = await fetch('https://www.football-data.co.uk/mmz4281/' + id + '/E0.csv', {
    signal: AbortSignal.timeout(9000),
  })
  if (!res.ok) throw Error('Season unavailable')
  const lines = (await res.text()).trim().split(/\r?\n/).slice(1)
  const seen = new Set()
  const rows = []
  for (const line of lines) {
    const [league, date, , home, away, h, a, , hh, ha] = line.split(',')
    if (league !== 'E0' || ![h, a, hh, ha].every((x) => /^\d+$/.test(x))) continue
    const [d, m, y] = date.split('/')
    const key = home + '-' + away
    if (seen.has(key) || +hh > +h || +ha > +a || ![year, year + 1].includes(+y))
      throw Error('Invalid result')
    seen.add(key)
    rows.push({ year, date: [y, m, d].join('-'), home, away, h: +h, a: +a, hh: +hh, ha: +ha })
  }
  if (!rows.length) throw Error('Empty season')
  return rows.sort((a, b) => a.date.localeCompare(b.date))
}
