import { useState, useMemo } from 'react'
import { Download, ChevronLeft, ChevronRight, ChartColumn, Table2 } from 'lucide-react'
import { backtest, type Match, type Prediction } from './model'
import { InfoTip } from './Analytics'
import { full, pct, type LeagueCode } from './teams'

function download(rows: Prediction[], minute: number, days: number) {
  const csv = [
    'date,minute,window_days,home,away,home_ft,away_ft,home_ht,away_ht,home_p,draw_p,away_p,baseline_home,baseline_draw,baseline_away,brier,log_loss',
    ...rows.map((r) =>
      [
        r.date,
        minute,
        days,
        full(r.home),
        full(r.away),
        r.h,
        r.a,
        r.hh,
        r.ha,
        ...r.p,
        ...r.baseline,
        r.model.brier,
        r.model.loss,
      ].join(','),
    ),
  ].join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  a.download = 'pitchparity-' + rows[0].year + '-' + minute + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

export function Backtest({ history, league }: { history: Match[]; league: LeagueCode }) {
  const [year, setYear] = useState(2025),
    [minute, setMinute] = useState<0 | 45>(0),
    [days, setDays] = useState(730)
  const [team, setTeam] = useState(''),
    [page, setPage] = useState(0)
  const all = useMemo(
    () => backtest(history, year, minute, days).reverse(),
    [history, year, minute, days],
  )
  const teams = [...new Set(all.flatMap((r) => [r.home, r.away]))].sort((a, b) =>
    full(a).localeCompare(full(b)),
  )
  const rows = all.filter((r) => !team || r.home === team || r.away === team)
  const avg = (k: 'hit' | 'brier' | 'loss', m: 'model' | 'reference') =>
    rows.reduce((a, r) => a + r[m][k], 0) / rows.length
  const bins = Array.from({ length: 10 }, () => ({ n: 0, sum: 0, hits: 0 }))
  for (const r of rows)
    r.p.forEach((p, i) => {
      const bin = bins[Math.min(9, Math.floor(p * 10))]
      bin.n++
      bin.sum += p
      bin.hits += Number(r.target === i)
    })
  const pages = Math.ceil(rows.length / 10)
  return (
    <>
      <div className="heading">
        <h1>Backtest</h1>
        <button className="primary" onClick={() => download(rows, minute, days)}>
          <Download size={16} />
          Export CSV
        </button>
      </div>
      <section className="panel filters" onChange={() => setPage(0)}>
        <label>
          Season
          <select
            value={year}
            onChange={(e) => {
              setYear(+e.target.value)
              setTeam('')
            }}
          >
            {[2026, 2025, 2024, 2023].map((y) => (
              <option key={y} value={y}>
                {y}/{String(y + 1).slice(2)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Forecast time
          <select value={minute} onChange={(e) => setMinute(e.target.value === '0' ? 0 : 45)}>
            <option value="0">Kickoff</option>
            <option value="45">Halftime</option>
          </select>
        </label>
        <label>
          Training window
          <select value={days} onChange={(e) => setDays(+e.target.value)}>
            <option value="730">730 days</option>
            <option value="365">365 days</option>
            <option value="180">180 days</option>
          </select>
        </label>
        <label>
          Club
          <select value={team} onChange={(e) => setTeam(e.target.value)}>
            <option value="">All clubs</option>
            {teams.map((t) => (
              <option key={t} value={t}>
                {full(t)}
              </option>
            ))}
          </select>
        </label>
      </section>
      <p>
        Testing <b>{rows.length} matches</b> against the previous goals-only model. Both models use only
        results before each match day.{' '}
        {league === 'UCL' &&
          'Champions League history has no shots-on-target data, so both models are identical. Matches decided after extra time or penalties are excluded.'}
      </p>
      <div className="metrics">
        {(['hit', 'brier', 'loss'] as const).map((k, i) => {
          const fmt = (x: number) => (i ? x.toFixed(3) : pct(x))
          const value = avg(k, 'model'),
            base = avg(k, 'reference')
          return (
            <section className="panel" key={k}>
              <h3>
                {['Accuracy', 'Brier score', 'Log loss'][i]}
                <InfoTip
                  text={
                    [
                      'How often the most likely outcome occurred. Higher is better.',
                      'Sum of squared errors across all three outcomes, averaged per match. Lower is better.',
                      'Average negative log probability of the observed result. Lower is better.',
                    ][i]
                  }
                />
              </h3>
              <b className={(i ? value < base : value > base) ? 'c0' : ''}>{fmt(value)}</b>
              <span>Previous {fmt(base)}</span>
            </section>
          )
        })}
      </div>
      <section className="panel calibration">
        <h2>
          <ChartColumn />
          Calibration{' '}
          <InfoTip text="All home, draw and away forecasts grouped by probability. Each match contributes three forecasts. The white marker is the mean prediction and the bar is the actual frequency." />
        </h2>
        <p>How often did each outcome occur? Compare the green bars with the white forecast markers.</p>
        <div className="bins">
          {bins.map((b, i) => (
            <div
              key={i}
              title={b.n ? pct(b.sum / b.n) + ' predicted · ' + b.n + ' forecasts' : 'No forecasts'}
            >
              <div>
                {b.n > 0 && (
                  <>
                    <i style={{ height: pct(b.hits / b.n) }} />
                    <em style={{ bottom: pct(b.sum / b.n) }} />
                  </>
                )}
              </div>
              <b>{b.n ? Math.round((100 * b.hits) / b.n) + '%' : '—'}</b>
              <small>
                {i * 10}–{(i + 1) * 10}%
              </small>
              <small>n={b.n}</small>
            </div>
          ))}
        </div>
      </section>
      <section className="panel results">
        <h2>
          <Table2 />
          Match results
        </h2>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  'Date',
                  'Home',
                  'Away',
                  ...(minute ? ['HT'] : []),
                  'Home %',
                  'Draw %',
                  'Away %',
                  'Final',
                  'Pick',
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(page * 10, page * 10 + 10).map((r) => (
                <tr key={r.date + r.home}>
                  <td>{r.date}</td>
                  <td>{full(r.home)}</td>
                  <td>{full(r.away)}</td>
                  {minute > 0 && (
                    <td>
                      {r.hh}–{r.ha}
                    </td>
                  )}
                  {r.p.map((v, i) => (
                    <td className={i === r.model.pick ? 'c0' : ''} key={i}>
                      {pct(v)}
                    </td>
                  ))}
                  <td>
                    {r.h}–{r.a}
                  </td>
                  <td>{r.model.hit ? 'Correct' : 'Miss'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="pager">
          <button
            className="icon"
            disabled={!page}
            aria-label="Previous page"
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft />
          </button>
          {page + 1} / {pages}
          <button
            className="icon"
            aria-label="Next page"
            disabled={page >= pages - 1}
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      </section>
    </>
  )
}
