import { useState } from 'react'
import { Activity, ChartNoAxesColumn, Info } from 'lucide-react'
import { forecast, tally, type Goal, type Pair } from './model'
import { full, pct, short } from './teams'

export function InfoTip({ text }: { text: string }) {
  return (
    <button type="button" className="info" aria-label={text} onClick={(e) => e.currentTarget.focus()}>
      <Info size={15} />
      <span role="tooltip">{text}</span>
    </button>
  )
}

function Trend({
  rates,
  goals,
  minute,
  names,
}: {
  rates: Pair
  goals: Goal[]
  minute: number
  names: string[]
}) {
  const [hover, setHover] = useState<number>()
  const current = goals.filter((g) => g.at <= minute)
  const points = Array.from({ length: 91 }, (_, t) => forecast(rates, tally(current, t), t).p)
  const x = (t: number) => t * 6,
    y = (p: number) => 150 - p * 146
  const path = (k: number, start: number, end: number) =>
    points
      .slice(start, end + 1)
      .map((p, i) => {
        const t = i + start
        const before = i && current.some((g) => g.at === t) ? 'L' + x(t) + ',' + y(points[t - 1][k]) : ''
        return before + (i ? 'L' : 'M') + x(t) + ',' + y(p[k])
      })
      .join(' ')
  return (
    <>
      <div
        className="trend"
        onPointerLeave={() => setHover(undefined)}
        onPointerMove={(e) => {
          const b = e.currentTarget.getBoundingClientRect()
          setHover(Math.min(90, Math.max(0, Math.round(((e.clientX - b.left) * 90) / b.width))))
        }}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((p) => (
          <span key={p} className="ytick" style={{ top: (y(p) / 154) * 100 + '%' }}>
            {p * 100}%
          </span>
        ))}
        <svg
          viewBox="0 0 540 154"
          preserveAspectRatio="none"
          aria-label="Win and draw probabilities across 90 minutes"
          role="img"
        >
          <defs>
            {[0, 1, 2].map((k) => (
              <linearGradient id={'grad' + k} key={k} x2="0" y2="1">
                <stop stopColor={'var(--c' + k + ')'} stopOpacity=".14" />
                <stop offset="1" stopColor={'var(--c' + k + ')'} stopOpacity="0" />
              </linearGradient>
            ))}
          </defs>
          {[0, 0.25, 0.5, 0.75, 1].map((p) => (
            <path key={p} d={'M0 ' + y(p) + 'H540'} className="gridline" />
          ))}
          {[0, 1, 2].map((k) => (
            <g key={k}>
              <path d={path(k, 0, minute) + 'V150H0Z'} fill={'url(#grad' + k + ')'} />
              <path d={path(k, 0, minute)} className="curve" stroke={'var(--c' + k + ')'} />
              <path d={path(k, minute, 90)} className="curve projected" stroke={'var(--c' + k + ')'} />
            </g>
          ))}
          <path d={'M' + x(hover ?? minute) + ' 0v150'} stroke="#ffffff70" strokeDasharray="3 4" />
        </svg>
        {[0, 1, 2].map((k) => (
          <i
            key={k}
            className={'dot c' + k}
            style={{
              left: (hover ?? minute) / 0.9 + '%',
              top: (y(points[hover ?? minute][k]) / 154) * 100 + '%',
            }}
          />
        ))}
        {[0, 15, 30, 45, 60, 75, 90].map((t) => (
          <span className="xtick" key={t} style={{ left: t / 0.9 + '%' }}>
            {t}′
          </span>
        ))}
        {hover !== undefined && (
          <div
            className="hoverbox"
            style={{
              left: hover / 0.9 + '%',
              transform: hover > 55 ? 'translateX(-108%)' : 'translateX(8%)',
            }}
          >
            <strong>
              {hover}′ · {tally(current, hover).join(' – ')}
            </strong>
            {points[hover].map((p, i) => (
              <div key={i} className={'c' + i}>
                {names[i]} <b>{pct(p)}</b>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="legend">
        <span />
        Match history
        <span />
        If no more goals
      </div>
    </>
  )
}

export function Analytics({
  teams,
  rates,
  goals,
  minute,
  score,
  tracked,
}: {
  teams: string[]
  rates: Pair
  goals: Goal[]
  minute: number
  score: Pair
  tracked: boolean
}) {
  const { p, scores, left } = forecast(rates, score, minute, true)
  const names = [short(teams[0]), 'Draw', short(teams[1])]
  return (
    <div className="analytics">
      <section className="panel">
        <h2>
          <Activity />
          Win probability{' '}
          <InfoTip text="Home win, draw and away win at full time, given the current score and minutes remaining." />
        </h2>
        <div className="probabilities">
          {p.map((v, i) => (
            <div key={i} className={'c' + i}>
              <span>
                <i />
                {i === 1 ? 'Draw' : full(teams[i / 2]) + ' win'}
              </span>
              <b>{pct(v)}</b>
            </div>
          ))}
        </div>
        <div className="segments">
          {p.map((v, i) => v > 0 && <div key={i} className={'c' + i} style={{ flex: v }} />)}
        </div>
        {tracked ? (
          <Trend rates={rates} goals={goals} minute={minute} names={names} />
        ) : (
          <p className="empty">
            Goal times are unavailable for this fixture. The forecast uses the reported score.
          </p>
        )}
      </section>
      <section className="panel scores">
        <h2>
          <ChartNoAxesColumn />
          Likely final scores{' '}
          <InfoTip text="The five most probable full-time scorelines. The home team's score is shown first. Bar length is relative to the top scoreline." />
        </h2>
        <div className="score-list">
          {scores.map(({ h, a, p }) => (
            <div className="score-row" key={h + '-' + a}>
              <b>
                {h} <span>–</span> {a}
              </b>
              <div className="track">
                <div
                  className={'c' + (h > a ? 0 : h === a ? 1 : 2)}
                  style={{ width: (p / scores[0].p) * 100 + '%' }}
                />
              </div>
              <strong>{pct(p)}</strong>
            </div>
          ))}
        </div>
        <div className="remaining">
          <h3>
            Expected goals remaining{' '}
            <InfoTip text="The model’s average number of additional goals for each team over the rest of the match." />
          </h3>
          <div>
            {left.map((v, i) => (
              <span key={i}>
                <i className={'c' + i * 2} />
                {names[2 * i]}
                <b>{v.toFixed(2)}</b>
              </span>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
