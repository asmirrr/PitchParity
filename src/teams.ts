export const clubs: Record<string, [number, string, string?]> = {
  Arsenal: [359, 'ARS'],
  'Aston Villa': [362, 'AVL'],
  Bournemouth: [349, 'BOU'],
  Brentford: [337, 'BRE'],
  Brighton: [331, 'BHA'],
  Chelsea: [363, 'CHE'],
  Coventry: [388, 'COV', 'Coventry City'],
  'Crystal Palace': [384, 'CRY'],
  Everton: [368, 'EVE'],
  Fulham: [370, 'FUL'],
  Hull: [306, 'HUL', 'Hull City'],
  Ipswich: [373, 'IPS', 'Ipswich Town'],
  Leeds: [357, 'LEE', 'Leeds United'],
  Liverpool: [364, 'LIV'],
  'Man City': [382, 'MCI', 'Manchester City'],
  'Man United': [360, 'MUN', 'Manchester United'],
  Newcastle: [361, 'NEW', 'Newcastle United'],
  "Nott'm Forest": [393, 'NFO', 'Nottingham Forest'],
  Sunderland: [366, 'SUN'],
  Tottenham: [367, 'TOT', 'Tottenham Hotspur'],
}
export const full = (team: string) => clubs[team]?.[2] ?? team
export const short = (team: string) => clubs[team]?.[1] ?? team.slice(0, 3).toUpperCase()
export const teamFor = (id: string) => Object.keys(clubs).find((k) => String(clubs[k][0]) === id)
export const pct = (x: number) => (x * 100).toFixed(1) + '%'
