// Retain match scores and shots on target; ignore all other CSV columns.
export async function seasonResults(year, code = 'E0') {
  if (!['E0', 'D1', 'SP1', 'I1', 'F1'].includes(code)) throw Error('Unknown league')
  const id = String(year).slice(-2) + String(year + 1).slice(-2)
  const res = await fetch('https://www.football-data.co.uk/mmz4281/' + id + '/' + code + '.csv', {
    signal: AbortSignal.timeout(9000),
  })
  if (!res.ok) throw Error('Season unavailable')
  const lines = (await res.text()).trim().split(/\r?\n/)
  const header = lines.shift().split(',')
  const hstIndex = header.indexOf('HST'),
    astIndex = header.indexOf('AST')
  const seen = new Set()
  const rows = []
  for (const line of lines) {
    const columns = line.split(',')
    const [league, date, , home, away, h, a, , hh, ha] = columns
    if (league !== code || ![h, a, hh, ha].every((x) => /^\d+$/.test(x))) continue
    const [d, m, y] = date.split('/')
    const key = home + '-' + away
    if (seen.has(key) || +hh > +h || +ha > +a || ![year, year + 1].includes(+y))
      throw Error('Invalid result')
    seen.add(key)
    const hs = columns[hstIndex],
      as = columns[astIndex]
    const shots = /^\d+$/.test(hs ?? '') && /^\d+$/.test(as ?? '') ? { hst: +hs, ast: +as } : {}
    rows.push({ year, date: [y, m, d].join('-'), home, away, h: +h, a: +a, hh: +hh, ha: +ha, ...shots })
  }
  if (!rows.length) throw Error('Empty season')
  return rows.sort((a, b) => a.date.localeCompare(b.date))
}
