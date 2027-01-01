import { seasonResults } from '../lib/results.js'
import { writeFile } from 'node:fs/promises'

for (const code of ['E0', 'D1', 'SP1']) {
  const rows = []
  for (let year = 2021; year <= 2026; year++) {
    let games
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        games = await seasonResults(year, code)
        break
      } catch (err) {
        if (attempt === 3) throw err
      }
    }
    // The 2024/25 Bundesliga file includes one awarded result without halftime data.
    const expected = code === 'D1' ? (year === 2024 ? 305 : 306) : 380
    if (year < 2026 && games.length !== expected) throw Error('Incomplete ' + code + ' ' + year)
    console.log(code, year, games.length, games.at(-1).date)
    rows.push(...games)
  }
  await writeFile(
    'src/' + (code === 'E0' ? 'results' : code === 'D1' ? 'bundesliga' : 'laliga') + '.json',
    '[\n' + rows.map((r) => JSON.stringify(r)).join(',\n') + '\n]\n',
  )
}
