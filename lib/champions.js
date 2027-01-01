const base = 'https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.champions'

export async function calendarEvents(year) {
  const response = await fetch(base + '/scoreboard?dates=' + year + '&limit=500', {
    signal: AbortSignal.timeout(10000),
  })
  if (!response.ok) throw Error('Champions League results unavailable')
  const data = await response.json()
  if (!Array.isArray(data.events)) throw Error('Invalid Champions League results')
  return data.events
}

// ESPN includes goal events with timestamps. Exclude extra-time and penalty matches,
// whose displayed final score is not necessarily their 90-minute score.
export function regulationResults(events, year) {
  const start = year + '-07-01',
    end = year + 1 + '-07-01'
  const matches = []
  for (const event of events) {
    const date = event.date?.slice(0, 10)
    if (!date || date < start || date >= end || event.status?.type?.name !== 'STATUS_FULL_TIME') continue
    const c = event.competitions?.[0]
    const home = c?.competitors?.find((t) => t.homeAway === 'home')
    const away = c?.competitors?.find((t) => t.homeAway === 'away')
    if (
      !home ||
      !away ||
      !Array.isArray(c.details) ||
      !/^\d+$/.test(home.score) ||
      !/^\d+$/.test(away.score)
    )
      continue
    const goals = c.details.filter((d) => d.scoringPlay && !d.shootout)
    const count = (team, firstHalf = false) =>
      goals.filter((g) => g.team?.id === team.id && (!firstHalf || g.clock?.value <= 2700)).length
    if (
      goals.some((g) => ![home.id, away.id].includes(g.team?.id) || !Number.isFinite(g.clock?.value)) ||
      count(home) !== +home.score ||
      count(away) !== +away.score
    )
      continue
    matches.push({
      year,
      date,
      home: 'ucl:' + home.id,
      away: 'ucl:' + away.id,
      h: +home.score,
      a: +away.score,
      hh: count(home, true),
      ha: count(away, true),
    })
  }
  return matches.sort((a, b) => a.date.localeCompare(b.date))
}

export async function championsResults(year) {
  const [first, second] = await Promise.all([calendarEvents(year), calendarEvents(year + 1)])
  const matches = regulationResults([...first, ...second], year)
  if (!matches.length) throw Error('No Champions League results')
  return matches
}

export async function championsTeams() {
  const response = await fetch(base + '/teams?limit=100', { signal: AbortSignal.timeout(10000) })
  if (!response.ok) throw Error('Champions League teams unavailable')
  const data = await response.json()
  const teams = data.sports?.[0]?.leagues?.[0]?.teams
  if (!Array.isArray(teams) || teams.length !== 36) throw Error('Unexpected Champions League team list')
  return teams.map(({ team }) => team)
}
