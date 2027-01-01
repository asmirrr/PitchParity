import { useEffect, useMemo, useState } from 'react'
import {
  ChevronDown,
  FlaskConical,
  Minus,
  Pause,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Trophy,
  ArrowLeftRight,
} from 'lucide-react'
import { fit, tally, simulateGoals, type Match, type Goal, type Pair } from './model'
import { full, short, clubs, teamFor, leagues, type LeagueCode } from './teams'
import { Analytics } from './Analytics'
import { Dialog } from './shared'

type Game = {
  id: string
  date: string
  home: string
  away: string
  h: number
  a: number
  state: string
  status: string
  minute: number
  display: string
  goals: Goal[]
}
export type Feed = { games: Game[]; updated: number; failed?: boolean }
type Simulation = { teams: string[]; minute: number; goals: Goal[] }
const demo: Simulation = {
  teams: ['Arsenal', 'Man City'],
  minute: 64,
  goals: [
    { side: 0, at: 23 },
    { side: 1, at: 51 },
  ],
}
function Crest({ team }: { team: string }) {
  const [broken, setBroken] = useState('')
  return broken === team ? (
    <span className="fallback">{short(team)}</span>
  ) : (
    <img
      className="crest"
      src={'https://a.espncdn.com/i/teamlogos/soccer/500/' + clubs[team][0] + '.png'}
      alt=""
      onError={() => setBroken(team)}
    />
  )
}

function NewMatch({
  start,
  teams,
  league,
}: {
  start: (s: Simulation, automatic?: boolean) => void
  teams: string[]
  league: LeagueCode
}) {
  const [pair, update] = useState(teams)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        start({ teams: pair, minute: 0, goals: [] })
      }}
    >
      <p>
        Choose two {leagues[league].name} clubs. Start with manual controls or generate a simulated
        match.
      </p>
      <div className="new-pair">
        {pair.map((team, i) => (
          <label key={i}>
            {i ? 'Away' : 'Home'}
            <Crest team={team} />
            <select
              value={team}
              onChange={(e) => update(i ? [pair[0], e.target.value] : [e.target.value, pair[1]])}
            >
              {leagues[league].teams.map((t) => (
                <option key={t} value={t} disabled={t === pair[1 - i]}>
                  {full(t)}
                </option>
              ))}
            </select>
          </label>
        ))}
        <button
          type="button"
          aria-label="Switch home and away"
          className="swap icon"
          onClick={() => update([...pair].reverse())}
        >
          <ArrowLeftRight size={18} />
        </button>
      </div>
      <button className="primary wide">
        <Play size={16} />
        Start manual match
      </button>
      <button
        type="button"
        className="secondary wide"
        onClick={() => start({ teams: pair, minute: 0, goals: [] }, true)}
      >
        <FlaskConical size={16} /> Generate simulated match
      </button>
      <p>
        Simulated results are fictional, randomly generated estimates and do not predict actual outcomes.
      </p>
    </form>
  )
}

export function MatchCenter({
  league,
  history,
  feed,
  showFixtures,
  closeFixtures,
  refresh,
  paused,
}: {
  league: LeagueCode
  paused: boolean
  history: Match[]
  feed: Feed
  showFixtures: boolean
  closeFixtures: () => void
  refresh: () => void
}) {
  const [sim, setSim] = useState<Simulation>(
    league === 'E0' ? demo : { teams: leagues[league].featured, minute: 0, goals: [] },
  )
  const [selected, select] = useState<Game>()
  const [modal, setModal] = useState<'new' | 'home' | 'away'>()
  const [playing, play] = useState(false)
  const [speed, setSpeed] = useState(1)
  const latest = feed.games.find((g) => g.id === selected?.id)
  useEffect(() => {
    if (latest) select(latest)
  }, [latest])
  const game = latest ?? selected
  const stale = !!game && (feed.failed || !feed.games.some((g) => g.id === game.id))
  const teams = game ? [teamFor(game.home, league)!, teamFor(game.away, league)!] : sim.teams
  const minute = game?.minute ?? sim.minute
  const goals = game?.goals ?? sim.goals
  const score: Pair = game ? [game.h, game.a] : tally(goals, minute)
  const tracked = tally(goals, minute).every((v, i) => v === score[i])
  const before =
    game?.date.slice(0, 10) ??
    new Date(Date.parse(history.at(-1)!.date) + 86400000).toISOString().slice(0, 10)
  const model = useMemo(() => fit(history, before), [history, before])
  const rates = model.rates(teams[0], teams[1])
  const active = playing && !paused && !game && !modal && !showFixtures && minute < 90
  useEffect(() => {
    if (!active) return
    const timer = setInterval(
      () => setSim((s) => ({ ...s, minute: Math.min(90, s.minute + 1) })),
      1000 / speed,
    )
    return () => clearInterval(timer)
  }, [active, speed])
  useEffect(() => {
    if (minute === 90) play(false)
  }, [minute])
  function start(s: Simulation, automatic = false) {
    play(automatic)
    select(undefined)
    if (automatic) {
      setSim({ ...s, minute: 0, goals: simulateGoals(model.rates(s.teams[0], s.teams[1])) })
      setSpeed(4)
    } else setSim(s)
    setModal(undefined)
  }
  function change(side: 0 | 1, add: boolean) {
    const next = [...goals].sort((a, b) => a.at - b.at)
    if (add) next.push({ at: minute, side })
    else
      next.splice(
        next.findLastIndex((g) => g.side === side && g.at <= minute),
        1,
      )
    setSim({ ...sim, goals: next })
  }
  function team(side: 0 | 1) {
    const name = teams[side]
    return (
      <button
        className="club"
        disabled={!!game}
        onClick={() => setModal(side ? 'away' : 'home')}
        aria-label={(side ? 'Away' : 'Home') + ' team, ' + full(name)}
      >
        <Crest team={name} />
        <strong>
          {full(name)}
          {!game && <ChevronDown size={16} />}
        </strong>
      </button>
    )
  }
  function controls(side: 0 | 1) {
    if (game) return null
    const name = teams[side]
    return (
      <div className="steppers">
        <button
          disabled={score[side] >= 20}
          aria-label={'Add goal for ' + full(name)}
          onClick={() => change(side, true)}
        >
          <Plus />
        </button>
        <button
          disabled={!score[side]}
          aria-label={'Remove goal for ' + full(name)}
          onClick={() => change(side, false)}
        >
          <Minus />
        </button>
      </div>
    )
  }
  const side = modal === 'home' ? 0 : 1
  return (
    <>
      <div className="heading">
        <h1>Match center</h1>
        <span className="badge">
          {game ? (
            <>
              <Radio size={14} />
              {stale ? 'Last update' : game.status}
            </>
          ) : (
            <>
              <FlaskConical size={14} />
              Simulation
            </>
          )}
        </span>
        <button className="primary" onClick={() => setModal('new')}>
          <Plus size={18} />
          New match
        </button>
      </div>
      <section className="stadium">
        <div className="field">
          <div className="league">
            <Trophy size={15} /> {leagues[league].name}
          </div>
          <div className="matchup">
            {team(0)}
            <div className="center">
              <div className="numbers">
                {controls(0)}
                <b>{score[0]}</b>
                <span>–</span>
                <b>{score[1]}</b>
                {controls(1)}
              </div>
              <div className="clock">
                {game?.state === 'pre' ? (
                  'Kickoff'
                ) : minute === 90 ? (
                  'FT'
                ) : (
                  <>
                    <i />
                    {game ? game.display : String(minute).padStart(2, '0') + ':00'}
                  </>
                )}
              </div>
            </div>
            {team(1)}
          </div>
        </div>
        {game ? (
          <div className="feedbar">
            <span>
              {stale
                ? 'Feed interrupted · Last known score'
                : game.state === 'pre'
                  ? new Date(game.date).toLocaleString()
                  : 'Updated ' + new Date(feed.updated).toLocaleTimeString()}
            </span>
            <button className="secondary" onClick={() => start({ teams, minute: 0, goals: [] })}>
              Simulate from kickoff
            </button>
          </div>
        ) : (
          <div className="transport">
            <button
              disabled={minute === 90}
              className="play"
              aria-label={active ? 'Pause simulation' : 'Play simulation'}
              onClick={() => play(!playing)}
            >
              {active ? <Pause /> : <Play />}
            </button>
            <div className="timeline">
              <div className="rail">
                <div style={{ width: minute / 0.9 + '%' }} />
                {goals
                  .filter((g) => g.at <= minute)
                  .map((g, i) => (
                    <i key={i} className={'c' + g.side * 2} style={{ left: g.at / 0.9 + '%' }} />
                  ))}
              </div>
              <input
                type="range"
                aria-label="Match minute"
                min={0}
                max={90}
                value={minute}
                onChange={(e) => {
                  play(false)
                  setSim({ ...sim, minute: +e.target.value })
                }}
              />
              {[0, 15, 30, 45, 60, 75, 90].map((t) => (
                <span key={t} style={{ left: t / 0.9 + '%' }}>
                  {t}′
                </span>
              ))}
            </div>
            <button
              className="speed"
              title="Match minutes per second"
              onClick={() => setSpeed(speed === 4 ? 1 : speed * 2)}
            >
              {speed}×
            </button>
            <button
              className="icon"
              title="Reset score and clock"
              aria-label="Reset score and clock"
              onClick={() => start({ teams, minute: 0, goals: [] })}
            >
              <RotateCcw size={18} />
            </button>
          </div>
        )}
      </section>
      {!game && (
        <div className="simulation-help">
          <button className="secondary" onClick={() => start({ teams, minute: 0, goals: [] }, true)}>
            <FlaskConical size={16} /> Generate simulated match
          </button>
          <p>
            Use + and − to edit the score. Generated results are fictional, randomly generated estimates
            and do not predict actual outcomes.
          </p>
        </div>
      )}
      {league === 'UCL' && (
        <p className="simulation-help">
          Forecasts cover 90 minutes only. They do not include extra time, penalties or aggregate scores.
        </p>
      )}
      <Analytics {...{ teams, rates, goals, minute, score, tracked }} />
      <div className="source">
        Poisson regression · {model.count} training matches · Results through{' '}
        {history.findLast((r) => r.date < before)?.date}
      </div>
      {modal && (
        <Dialog
          title={modal === 'new' ? 'New match' : 'Select ' + modal + ' team'}
          close={() => setModal(undefined)}
        >
          {modal === 'new' ? (
            <NewMatch start={start} teams={teams} league={league} />
          ) : (
            <div className="choices">
              {leagues[league].teams
                .filter((t) => t !== teams[1 - side])
                .map((t) => (
                  <button
                    key={t}
                    aria-pressed={teams[side] === t}
                    onClick={() => start({ ...sim, teams: side ? [teams[0], t] : [t, teams[1]] })}
                  >
                    <Crest team={t} />
                    {full(t)}
                  </button>
                ))}
            </div>
          )}
        </Dialog>
      )}
      {showFixtures && (
        <Dialog title={leagues[league].name + ' fixtures'} close={closeFixtures}>
          <div className="feed-info">
            <span>
              {feed.failed
                ? 'Feed unavailable'
                : feed.updated
                  ? 'Checked ' + new Date(feed.updated).toLocaleTimeString()
                  : 'Checking fixtures…'}
            </span>
            <button className="icon" aria-label="Refresh fixtures" onClick={refresh}>
              <RotateCcw size={16} />
            </button>
          </div>
          {!feed.games.length && (
            <p>
              {feed.failed
                ? 'Try refreshing, or use the simulator to enter a score manually.'
                : feed.updated
                  ? 'No matches listed right now. The simulator is available at any time.'
                  : ''}
            </p>
          )}
          {feed.games.map((g) => {
            const home = teamFor(g.home, league),
              away = teamFor(g.away, league)
            if (!home || !away) return null
            return (
              <button
                className="fixture"
                key={g.id}
                onClick={() => {
                  select(g)
                  play(false)
                  closeFixtures()
                }}
              >
                <small>
                  {new Date(g.date).toLocaleString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                  })}{' '}
                  · {g.state === 'in' ? g.display : g.status}
                </small>
                <span>
                  <Crest team={home} />
                  {full(home)}
                </span>
                <b>{g.state === 'pre' ? 'vs' : g.h + ' – ' + g.a}</b>
                <span>
                  {full(away)}
                  <Crest team={away} />
                </span>
              </button>
            )
          })}
          <p>ESPN scoreboard · Refreshes every minute. Updates may be delayed.</p>
          {game && (
            <button
              className="secondary wide"
              onClick={() => {
                select(undefined)
                closeFixtures()
              }}
            >
              Return to simulation
            </button>
          )}
        </Dialog>
      )}
    </>
  )
}
