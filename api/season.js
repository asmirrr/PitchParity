import { seasonResults } from '../lib/results.js'

export default async function handler(_req, res) {
  try {
    const rows = await seasonResults(2026)
    res.setHeader('Cache-Control', 'public, s-maxage=21600, stale-while-revalidate=86400')
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify(rows))
  } catch {
    res.statusCode = 503
    res.end('[]')
  }
}
