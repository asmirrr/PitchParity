import { useEffect, useState, useCallback } from 'react'
import { createRoot } from 'react-dom/client'
import { Radio, BookOpen, ChartSpline, PanelsTopLeft } from 'lucide-react'
import { MatchCenter, type Feed } from './Match'
import { Backtest } from './Backtest'
import { Dialog } from './shared'
import snapshot from './results.json'
import './style.css'

function App() {
  const [history, setHistory] = useState(snapshot)
  const [feed, setFeed] = useState<Feed>({ games: [], updated: 0 })
  const [tab, setTab] = useState(location.hash === '#backtest')
  const [overlay, open] = useState('')
  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/fixtures', { signal: AbortSignal.timeout(12000) })
      const data = await res.json()
      if (!res.ok || !Array.isArray(data.games)) throw Error()
      setFeed(data)
    } catch {
      setFeed((old) => ({ ...old, failed: true }))
    }
  }, [])
  useEffect(() => {
    function navigate() {
      setTab(location.hash === '#backtest')
      open('')
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', navigate)
    refresh()
    const t = setInterval(() => {
      if (!document.hidden) refresh()
    }, 60000)
    fetch('/api/season')
      .then((r) => r.json())
      .then((rows) => {
        if (Array.isArray(rows) && rows.length >= snapshot.filter((r) => r.year === 2026).length)
          setHistory([...snapshot.filter((r) => r.year < 2026), ...rows])
      })
      .catch(() => {})
    return () => {
      clearInterval(t)
      window.removeEventListener('hashchange', navigate)
    }
  }, [refresh])
  useEffect(() => {
    document.title = 'PitchParity · ' + (tab ? 'Backtest' : 'Match center')
  }, [tab])
  const live = feed.failed ? 0 : feed.games.filter((g) => g.state === 'in').length
  return (
    <>
      <header>
        <div className="wrap nav">
          <a className="brand" href="#match">
            <img src="/mark.svg" alt="" />
            Pitch<span>Parity</span>
          </a>
          <nav>
            <a href="#match" className={!tab ? 'selected' : ''}>
              <PanelsTopLeft />
              Match center
            </a>
            <a href="#backtest" className={tab ? 'selected' : ''}>
              <ChartSpline />
              Backtest
            </a>
            <button onClick={() => open('guide')}>
              <BookOpen />
              Model guide
            </button>
          </nav>
          <button
            className="secondary fixtures"
            onClick={() => {
              if (tab) {
                window.history.pushState(null, '', '#match')
                setTab(false)
              }
              open('fixtures')
              refresh()
            }}
          >
            <Radio size={17} />
            {live ? live + ' live' : 'Fixtures'}
          </button>
        </div>
      </header>
      <main className="wrap">
        <div hidden={tab}>
          <MatchCenter
            paused={tab || !!overlay}
            history={history}
            feed={feed}
            refresh={refresh}
            showFixtures={overlay === 'fixtures'}
            closeFixtures={() => open('')}
          />
        </div>
        {tab && <Backtest history={history} />}
      </main>
      <footer className="wrap">
        <span>PitchParity</span>
        <a href="https://github.com/asmirrr/PitchParity">GitHub ↗</a>
      </footer>
      {overlay === 'guide' && (
        <Dialog title="Model guide" close={() => open('')}>
          <h3>Follow or simulate a match</h3>
          <p>
            Open Fixtures for the ESPN Premier League scoreboard. Select a match to follow it with
            minute-by-minute polling. Scores may lag. In a simulation, choose teams, drag the clock and
            add goals, or generate a random match from kickoff. Generated results are fictional
            estimates, not actual results. Rewinding keeps later goals. At 1×, a second advances one
            match minute.
          </p>
          <h3>How predictions work</h3>
          <p>
            Poisson regression estimates two scoring rates from the prior 730 days of goals and shots on
            target. Each goal rate combines a home or away intercept, the scoring team’s attack and the
            opponent’s defense. Older matches lose half their weight each year. Teams without history
            start at neutral strength.
          </p>
          <p>
            Rates scale with the time left in 90 minutes. We add independent Poisson goal counts to the
            score and total the chances of a win, draw or loss. The dotted lines assume no more goals.
            Live stoppage time uses a capped clock until full time.
          </p>
          <h3>Testing forecasts</h3>
          <p>
            Each match day gets a fresh fit from earlier dates only. Halftime mode starts at the recorded
            halftime score. The previous model uses goals alone with the same time, score and training
            window. Better results appear in green.
          </p>
          <h3>Limitations and data</h3>
          <p>
            No adjustment for substitutions, cards, injuries or tactics. Small samples can be misleading.
            Historical scores from Football-Data.co.uk, fixtures and club crests via ESPN. Latest result
            in the training data is dated {history.at(-1)?.date}.
          </p>
        </Dialog>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
