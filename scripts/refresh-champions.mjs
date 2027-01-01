import { calendarEvents, championsTeams, regulationResults } from '../lib/champions.js'
import { writeFile } from 'node:fs/promises'

const years = new Map()
for (let year = 2021; year <= 2027; year++) {
  let events
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      events = await calendarEvents(year)
      break
    } catch (error) {
      if (attempt === 3) throw error
    }
  }
  years.set(year, events)
}
const teams = await championsTeams()
const meta = {}
const add = (t) => {
  if (t?.id && t?.displayName)
    meta['ucl:' + t.id] = [
      Number(t.id),
      t.abbreviation || t.displayName.slice(0, 3).toUpperCase(),
      t.displayName,
    ]
}
for (const events of years.values())
  for (const e of events) for (const c of e.competitions?.[0]?.competitors || []) add(c.team)
teams.forEach(add)
const rows = []
for (let year = 2021; year <= 2026; year++) {
  const games = regulationResults([...years.get(year), ...years.get(year + 1)], year)
  if (games.length < (year === 2026 ? 50 : 100))
    throw Error('Incomplete Champions League season ' + year)
  if (games.some((g) => !meta[g.home] || !meta[g.away])) throw Error('Missing club metadata')
  console.log(year, games.length, games.at(-1).date)
  rows.push(...games)
}
await writeFile('src/champions.json', '[\n' + rows.map((r) => JSON.stringify(r)).join(',\n') + '\n]\n')
await writeFile(
  'src/champions-clubs.json',
  JSON.stringify({ clubs: meta, teams: teams.map((t) => 'ucl:' + t.id) }, null, 2) + '\n',
)
