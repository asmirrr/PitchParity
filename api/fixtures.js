export function fixtures(data) {
  return data.events
    .filter((e) => e.competitions?.[0]?.competitors?.length === 2)
    .map((e) => {
      const c = e.competitions[0]
      const home = c.competitors.find((t) => t.homeAway === 'home')
      const away = c.competitors.find((t) => t.homeAway === 'away')
      const { clock, type, period } = e.status
      const state = type.completed ? 'post' : type.state
      const minute =
        state === 'post'
          ? 90
          : state === 'pre'
            ? 0
            : type.name === 'STATUS_HALFTIME'
              ? 45
              : Math.min(period === 1 ? 45 : 89, Math.floor((clock || 0) / 60))
      const goals = (c.details || [])
        .filter((d) => d.scoringPlay && d.team && d.clock)
        .map((d) => ({
          side: d.team.id === home.id ? 0 : 1,
          at: Math.min(minute, Math.floor(d.clock.value / 60)),
        }))
      return {
        id: e.id,
        date: e.date,
        home: home.id,
        away: away.id,
        h: +home.score || 0,
        a: +away.score || 0,
        minute,
        goals,
        state,
        status: type.description,
        display: e.status.displayClock,
      }
    })
}
export default async function handler(req, res) {
  try {
    const code = new URL(req.url, 'http://localhost').searchParams.get('league') || 'E0'
    const leagues = { E0: 'eng.1', D1: 'ger.1', SP1: 'esp.1', I1: 'ita.1', F1: 'fra.1' }
    if (!Object.hasOwn(leagues, code)) {
      res.statusCode = 400
      return res.end('{}')
    }
    const response = await fetch(
      'https://site.api.espn.com/apis/site/v2/sports/soccer/' + leagues[code] + '/scoreboard',
      { signal: AbortSignal.timeout(7000) },
    )
    if (!response.ok) throw Error('Feed unavailable')
    const games = fixtures(await response.json())
    res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=30')
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ games, updated: Date.now() }))
  } catch {
    res.statusCode = 503
    res.end('{}')
  }
}
