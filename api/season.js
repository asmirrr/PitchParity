import { seasonResults } from '../lib/results.js'
import { championsResults } from '../lib/champions.js'

export default async function handler(req, res) {
  try {
    const code = new URL(req.url, 'http://localhost').searchParams.get('league') || 'E0'
    if (!['E0', 'D1', 'SP1', 'I1', 'F1', 'UCL'].includes(code)) {
      res.statusCode = 400
      return res.end('[]')
    }
    const rows = code === 'UCL' ? await championsResults(2026) : await seasonResults(2026, code)
    res.setHeader('Cache-Control', 'public, s-maxage=21600, stale-while-revalidate=86400')
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify(rows))
  } catch {
    res.statusCode = 503
    res.end('[]')
  }
}
