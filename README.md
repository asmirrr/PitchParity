# PitchParity

Premier League, Bundesliga, La Liga, Serie A, Ligue 1 and Champions League match probabilities, a match simulator and a walk-forward backtest. Built with React, TypeScript, Vite and two small Vercel functions. No accounts or API keys required.

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Run `npm test` for model and feed checks, and `npm run build` to type-check and build the client. Vite serves the same API handlers during development and preview as Vercel uses in production. A static file server supports simulation and backtesting from the bundled snapshot but cannot serve the two API routes.

## Match center

The opening Arsenal–Manchester City scenario is fictional. Use the league selector to choose a competition. Open **Fixtures** to follow a match in that competition. The app polls the ESPN scoreboard every minute while visible. It can also show scheduled or completed fixtures. Updates may lag or be unavailable. In a simulation, choose clubs, set the minute and use **+** and **−** to record goals. **Generate simulated match** samples goals for both teams from the model's Poisson rates, then plays them through the match from kickoff. Generating again replaces the scenario. The generated result is fictional and random. Playback advances the clock and replays recorded goals. One second at 1× equals one match minute. Dotted lines show how the forecast changes if the score stays fixed.

## Model

For home club i and away club j, the two independent Poisson rates are

```text
log λ_home = β_home + attack_i + defense_j
log λ_away = β_away + attack_j + defense_i
```

Positive defense coefficients indicate more goals conceded. The fit maximizes weighted Poisson log likelihood with a ridge penalty of 2/2 times the sum of squared team coefficients. Its training target blends 50% actual goals and 50% shots on target multiplied by the aggregate goals-per-shot-on-target ratio in the training window. This is a simple proxy, not expected goals. Matches without shot data use actual goals. Match weights halve every 365 days. The default training window is 730 days. Unseen teams get zero team coefficients. The remaining mean is λ × (90 − minute) / 90 for each side. The model enumerates the joint goal distribution, adds the current score and sums probabilities by result.

This assumes constant scoring rates and independent goals. No extra time, lineups, red cards or tactical adjustments. The live clock is capped at 89 minutes in second-half stoppage time until the final result arrives. If goal timestamps are missing or inconsistent, only the current prediction is shown.

## Backtest

Choose league, season, forecast time, window and club. Changes recalculate the report automatically. Each league has separate training and backtest data. The fit uses only earlier calendar dates, excluding all matches on the forecast day. Halftime predictions use the recorded halftime score. Filtering a club changes which forecasts are evaluated and keeps league-wide training. The comparison uses the previous goals-only model with the same training window and penalty. Model parameters were selected on English data and have not been tuned separately for the new leagues.

Champions League forecasts cover the result after 90 minutes, not qualification, aggregate scores, extra time or penalties. Historical data is reconstructed from ESPN match events. Matches that went to extra time or penalties and matches with incomplete scoring events are excluded from training and backtests. This omission can bias the backtest, especially in knockout rounds. Shots-on-target data is unavailable for this dataset, so both the current and previous models use goals alone and produce the same probabilities. The league's schedule is much sparser than domestic leagues, and clubs without recent competition data use neutral team strength.

Accuracy counts the most probable outcome. Brier score sums squared errors over three outcomes per match. Log loss uses natural logs. For both losses lower is better. Calibration groups all three forecasts per match into ten probability bands. CSV export includes all filtered matches, predictions, baseline probabilities and individual model losses.

### Candidate comparison

Run `node scripts/compare-candidates.mjs` to reproduce a kickoff comparison of 36 combinations of recent-form weighting, goal-rate scaling and draw probability adjustments against the previous goals-only model. Each forecast uses only results from earlier dates. Across the 2023/24 through 2025/26 full seasons, no candidate exceeded that model's combined accuracy. Several tied it with worse log loss. A 25% recent-form blend achieved 47.6% accuracy in 2025/26 versus 48.2% for the goals-only model. The 2026/27 snapshot is partial and the seasons have been inspected in prior model selection, so these results are exploratory rather than an independent holdout.

The comparison above refers to the previous goals-only model. Subsequent experiments used total shots and shots on target in place of portions of the goal target. The 50% shots-on-target blend increased kickoff accuracy from 48.2% to 50.0% in 2025/26, but halftime accuracy fell from 62.1% to 60.8%. In the partial 2026/27 sample kickoff accuracy rose from 48.9% to 49.4% while log loss rose from 1.021 to 1.026. These seasons have been inspected repeatedly, so none is a fresh independent test. Run `node scripts/compare-shots.mjs` to reproduce the shots-on-target comparisons.

## Data

- Historical scores and shots on target come from Football-Data.co.uk, E0, D1, SP1, I1 and F1 files. Only teams, dates, scores and shots on target are retained. The bundled snapshot starts in 2021/22. The first two seasons supply training history. The 2024/25 Bundesliga snapshot excludes one awarded match without a halftime score. Run `npm run refresh` to rebuild all snapshots.
- Champions League historical regulation scores and halftime scores come from ESPN scoring events, checked against reported scores. `npm run refresh:champions` refreshes the snapshot and ESPN club metadata. Fixtures after 90 minutes show the regulation score when the feed contains enough scoring events to establish it. The 2026/27 list contains 36 competition clubs.
- The latest season (2026/27) is requested at startup with a six-hour server cache. If unavailable, the snapshot remains usable. The displayed data date reflects the last included result.
- Live fixtures come from ESPN’s public scoreboard. Club crests are loaded from ESPN and belong to their respective owners. The unofficial feed can change. The club lists reflect the 2026/27 season. To roll forward a season, update the year selection, results fetcher, current clubs and feed IDs.
- The stadium backdrop was generated for PitchParity. Fonts are bundled through Fontsource.
