import { seasonResults } from '../lib/results.js'
import { writeFile } from 'node:fs/promises'

const rows = []
for (let year = 2021; year <= 2026; year++) {
  const games = await seasonResults(year)
  if (year < 2026 && games.length !== 380) throw Error('Incomplete ' + year)
  console.log(year, games.length, games.at(-1).date)
  rows.push(...games)
}
await writeFile('src/results.json', '[\n' + rows.map((r) => JSON.stringify(r)).join(',\n') + '\n]\n')
