# TacticX — Multi-Sport Match Intelligence & Probability Engine

**TacticX** is a multi-sport quantitative match intelligence, probability modeling, and scenario simulation platform covering **Football** and **Cricket** (with **Basketball** and **Tennis** on the roadmap).

> **Live Web App:** https://tacticx-five.vercel.app

---

## Key Capabilities

### 1. Football Intelligence & Market Analytics
- **Global Coverage (16+ Competitions, 2024–2027)**: Premier League, La Liga, Serie A, Bundesliga, Ligue 1, UEFA Champions League, Saudi Pro League, MLS, Japanese J.League, Brasileirão Série A, Liga Profesional Argentina, ISL, UEFA Nations League, and International Friendlies.
- **Unified Football Engine v2**:
  - **Dixon-Coles & Poisson Goal Models**: Expected goals ($\lambda_H, \lambda_A$), low-score correlation adjustments ($\tau$), 1X2 probabilities, Over/Under totals, BTTS, and exact scoreline distributions.
  - **Time-Decay Elo & Bayesian Shrinkage**: Exponential recency weighting across multi-season match history with shrinkage toward league priors for thin histories.
  - **Shin (1991) Bookmaker Margin Stripping**: Removes bookmaker overround and favorite-longshot bias to compute true implied probabilities and `+EV` market edges.
  - **Live In-Play Pace Scanner**: Non-linear second-half decay, red-card xG multipliers, shots on target, and corner surges.
- **Cross-Competition Match History & H2H**: Full league, cup, and continental head-to-head records and recent form on `/matches/:matchId`.
- **Football Tournament Winner & Top-4 Forecast**: 400-iteration Monte Carlo season simulation combining Time-Decay Elo, Dixon-Coles match probabilities, and pairwise H2H across remaining fixtures.

### 2. Cricket Intelligence (International & Major Domestic)
- **Formats & Competitions**: International **Tests**, **ODIs**, and **T20Is**, plus major domestic tournaments including **IPL**, **Big Bash League (BBL)**, **PSL**, **SA20**, **ILT20**, **Syed Mushtaq Ali Trophy (SMAT)**, **Ranji Trophy**, **Sheffield Shield**, **County Championship**, and **CSA 4-Day Series**.
- **Unified Cricket ML & DLS Resource Engine v2**:
  - **DLS Remaining Batting Resource Curve**: Smooth resource-remaining model calibrated for Test, ODI, and T20 formats.
  - **Live Chase & Test Lead Modeling**: Real-time Required Run Rate (RRR) & wickets-in-hand chase win probabilities, 1st-innings run-rate projections, and multi-innings Test lead/deficit modeling.
  - **21-Day Persisted Match History & Power Rankings**: Tracks recent L5 form (`WWW`, `LLL`), pairwise H2H records, venue pitch/par-score profiles, and live Cricket Power Rankings.
  - **Live Bookmaker Odds Blending**: Integrates live Cricket `h2h` odds (Shin margin-stripped) with the statistical ensemble.
- **Dedicated Cricket Match Detail Screen (`/cricket/matches/:eventId`)**: Full scoreboard, DLS resource breakdown, model agreement, market consensus, H2H history, and recent form.
- **Cricket Tournament Winner & Top-4 Playoff Forecast**: 400-iteration Monte Carlo round-robin + Top-4 knockout simulation.

### 3. MiroFish Qualitative Scenario Simulation
- Isolated tactical scenario stress-testing layer (`mirofish_contract_v1`) running locally across 7 whitelisted scenarios (`baseline`, `home_strength_up/down`, `away_strength_up/down`, `high_scoring`, `low_scoring`) without mutating core statistical probabilities.

### 4. Betting Slips, Custom Slip Builder & Share Cards
- **Curated Slips & Accas**: High-Probability Bankers, High-Return Value Accumulators, Live In-Play Momentum Slips, and Verified Outcomes Track Record.
- **Interactive Custom Slip Builder**: Add picks from Cricket or Football into the floating **My Slip** drawer with live combined odds, win probability, and unit return estimates.
- **Share & Copy Betting Slip**: Export any slip as a styled **PNG image**, copy image to clipboard, or copy formatted text.
- **Automatic Local Timezone Detection**: Displays fixtures and schedules in your browser's detected timezone (with manual override).

---

## System Architecture

```
                      Internet / Client
                              │
                              ▼
                 ┌─────────────────────────┐
                 │  React + Vite Frontend  │
                 │  Tailwind + TanStack Q  │
                 └────────────┬────────────┘
                              │ REST API (/api/v1)
                              ▼
                 ┌─────────────────────────┐
                 │     FastAPI Backend     │
                 │  Uvicorn · RateLimit ·  │
                 │  Unified Engines v2     │
                 └──────┬────────────┬─────┘
                        │            │
            SQLAlchemy  ▼            ▼  External Feeds
         ┌─────────────────┐      ┌─────────────────────────┐
         │ SQLite / PG DB  │      │ ESPN Football & Cricket │
         │ + Cricket Hist  │      │ The Odds API (Shin)     │
         └─────────────────┘      └─────────────────────────┘
```

---

## Local Development & Verification

### Backend
```bash
cd backend
PYTHONPATH=. DATABASE_URL="sqlite:///./dev.db" python3 -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Run targeted backend tests:
```bash
cd backend
PYTHONPATH=. python3 -m pytest tests/test_sports_cricket.py tests/test_mirofish.py tests/test_phase17b_match_intelligence.py tests/test_phase6.py tests/test_phase23_prediction_regression.py -q
```

### Frontend
```bash
cd frontend
npm install
npx vite --host 0.0.0.0 --port 3000
```

Run frontend tests & production build:
```bash
cd frontend
npm test -- --run
npx tsc --noEmit && npm run build
```

---

## Documentation Links
- **[PHASE22_REPORT.md](PHASE22_REPORT.md)**: Production reliability & benchmark report.
- **[PHASE22_DEPLOYMENT.md](PHASE22_DEPLOYMENT.md)**: Production deployment & migration guide.
- **[PHASE22_OPERATIONS.md](PHASE22_OPERATIONS.md)**: Operations & health monitoring runbook.
- **[PHASE22_SECURITY.md](PHASE22_SECURITY.md)**: Security architecture & headers.
- **[PHASE21_UI_ARCHITECTURE.md](PHASE21_UI_ARCHITECTURE.md)**: Frontend component architecture.
