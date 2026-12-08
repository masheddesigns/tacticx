# TacticX — Multi-Sport Match Intelligence & Probability Engine

**Version:** `v2.6.0` · **Phase:** `Phase 41 · Multi-Sport Basketball & Player Props`

TacticX is a deterministic, multi-sport quantitative analytics and probability engine covering **Football**, **Cricket**, and **Basketball** with live fixtures, league tables, Parimatch-style micro-markets, player scoring & booking projections, and a cross-sport Custom Slip Builder with PNG image export.

> **Analytical Disclaimer:** TacticX provides objective model probabilities, expected goal/run/point projections, and market consensus for research and analytics. Strictly no betting execution or wagering advice.

---

## Key Features by Sport

### 1. Football (`/` · `/matches/:matchId`)
- **Core Match Engine**: Dixon-Coles bivariate Poisson + Time-Decay Elo + Shin-devigged market consensus + MiroFish scenario & Monte Carlo simulations.
- **Who Will Score? (Player `xG` & Goalscorers)**: Adapted from [`martineastwood/penaltyblog`](https://github.com/martineastwood/penaltyblog) and [`ML-KULeuven/soccer_xg`](https://github.com/ML-KULeuven/soccer_xg) — computes team `xG`, player `xG` shares, expected shots & shots on target (`SOT`), **Anytime Goalscorer**, **First Goalscorer**, and **2+ Goals** probabilities & fair odds.
- **Yellow Cards, Red Cards & Possible Player Bookings**: Historical `MatchStatistic` discipline rates + Poisson card ladder (`2.5`–`5.5`), **Red Card (Yes/No)**, **Team Most Cards**, and **Player To Be Booked** probabilities.
- **Match Context**: League standings, home/away splits, recent form, H2H history, and tournament futures (`EPL`, `UCL`, `La Liga`, `Serie A`, `Bundesliga`, `Ligue 1`, `ISL`, `Saudi Pro`, etc.).

### 2. Cricket (`/cricket` · `/cricket/matches/:eventId`)
- **Multi-Format Coverage**: International (`Tests`, `ODIs`, `T20Is`) and major domestic/franchise leagues (`IPL`, `BBL`, `PSL`, `SA20`, `ILT20`, `WPL`, `Ranji Trophy`, `Sheffield Shield`, `County Championship`).
- **DLS + Phase Hazard Engine**: Live chase target awareness, pitch/venue par profiles, and 3-phase run-rate & wicket-risk visualizations (**Projected Scoring Worm SVG** + **Phase Pace**).
- **Parimatch-Style Micro-Markets & Recommendations**:
  - **Next Delivery**: `Exact runs off delivery` (`0`, `1`, `2`, `3`, `4`, `5+`) & `Runs total in delivery` (`0.5`, `1.5`, `3.5`).
  - **Runs in Over & Odd/Even**: Next-over Poisson projection + `Over/Under` + `Odd/Even`.
  - **First 5 & 10 Overs**: Session `Over/Under` & `Even/Odd`.
  - **Innings Total Runs**: 5-line `Over/Under` ladder + `Total Sixes`.
  - **Dismissal Markets**: `2-Way` (`Caught` / `Not caught`), `6-Way` (`Caught`, `Bowled`, `LBW`, `Run out`, `Stumped`, `Other`), and `Total runs before dismissal`.
  - **Batter & Bowler Projections**: Adapted from [`arko-saha/Beyond-Instinct-Data-driven-Cricket-Projection`](https://github.com/arko-saha/Beyond-Instinct-Data-driven-Cricket-Projection) & [`nsaranga/cricketstats`](https://github.com/nsaranga/cricketstats) — `xR`, `4s/6s`, `SR`, `25+/50+` milestones, `Individual total runs O/U`, `Catch out`, plus **Bowler `xW` (`1+ Wkt`, `2+ Wkts`, Economy)**.

### 3. Basketball (`/basketball` · `/basketball/matches/:eventId`)
- **Multi-League Coverage**: `NBA`, `EuroLeague`, `FIBA`, `NCAA Division I Men's`, and `WNBA` with `Yesterday` / `Today` / `Tomorrow` (IST) slates, live scores, quarter line-scores, and standings.
- **GitHub-Adapted Quantitative Engine**: Combines [`gmalbert/nba-predictions`](https://github.com/gmalbert/nba-predictions) (Elo + Home Court Spread + Normal Win Probability), [`nba-stats-analysis/FourFactorsAnalysis`](https://github.com/nba-stats-analysis/FourFactorsAnalysis) (Dean Oliver's Four Factors: `eFG%`, `TOV%`, `ORB%`, `FTR`, `Pace`), and [`parlayparlor/nba-prop-prediction-model`](https://github.com/parlayparlor/nba-prop-prediction-model) (`PTS`, `REB`, `AST`, `PRA`, `3PM`).
- **Parimatch Markets**: `Winner (incl. OT)`, `1X2 (Regular Time)`, `Handicap (incl. OT)` 5-line ladder, `Total (incl. OT)` 5-line ladder, `Q1–Q4` O/U & Winner, `Race to 20/40/60`, `Total Even/Odd`, and **Player Statistics** (`Points`, `Rebounds`, `Assists`, `P+R+A`, `3-Pointers Made`).

### 4. Cross-Sport Slips, Ledger & PNG Export
- **Daily Curated Slips & Accas**: Date-wise active slips (strictly filtering out finished matches on Today/Future slates) with clickable match legs redirecting straight to match detail pages.
- **Custom Slip Builder & Share PNG**: Multi-sport parlay drawer (`Football + Cricket + Basketball`) with Kelly/stake sizing, text copy, and high-DPI PNG export backed by an SSRF-safe same-origin `/api/v1/sports/logo-proxy` for crisp team/league crests.
- **Prediction Settlement Ledger**: Immutable date-wise accuracy tracking (`Slips Win Rate`, `W/L`, `Net Return`, `Bankers Accuracy`).

---

## Architecture

```mermaid
flowchart LR
  UI["React + Vite + Tailwind<br/>(Football · Cricket · Basketball · Slip Builder)"] --> API["FastAPI Backend (/api/v1)"]
  API --> FB["Football Engines<br/>Dixon-Coles · Elo · Player xG · Cards"]
  API --> CR["Cricket Engines<br/>DLS · Micro-Markets · Batter/Bowler Props"]
  API --> BB["Basketball Engines<br/>Elo Spread · Four Factors · Player PRA"]
  API --> PROXY["Same-Origin Logo Proxy<br/>(/sports/logo-proxy)"]
  FB --> DB["SQLite / PostgreSQL"]
  CR --> ESPN["ESPN Live Cricket & Basketball Feeds"]
  BB --> ESPN
```

### Repository Layout
```text
backend/
  app/
    api/routes/          # FastAPI endpoints (matches, sports, intelligence, version, health)
    services/
      predictions/       # Football Dixon-Coles, Elo, player_scoring_engine, tournament_simulator
      sports/            # registry, cricket, cricket_ml, cricket_micromarkets, basketball, basketball_ml
      intelligence_v2/   # Strict prematch intelligence contract
      mirofish/          # Scenario simulation & agreement engine
    version.py           # Dynamic version, phase, git build_number & commit
  tests/                 # Pytest suite
frontend/
  src/
    api/                 # Typed API client & React Query hooks
    components/
      dashboard/         # DailyAIPredictionsSection, ShareSlipModal, Settlement Ledger
      intelligence/      # FootballPlayerScoringCard, FootballCardsAnalyticsCard, etc.
      sports/            # CricketMicroMarketsSection, BasketballMicroMarketsSection, SlipBuilderDrawer
    pages/               # DashboardPage, MatchIntelligencePage, CricketPage, BasketballPage, etc.
```

---

## Quickstart

### Backend (FastAPI)
```bash
cd backend
PYTHONPATH=. DATABASE_URL="sqlite:///./dev.db" ENVIRONMENT="development" python3 -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

### Frontend (Vite + React)
```bash
cd frontend
npm install
npm run dev -- --host 0.0.0.0 --port 3000
```

### Tests & Build Verification
```bash
# Backend
cd backend && PYTHONPATH=. python3 -m pytest tests/test_sports_basketball.py tests/test_sports_cricket.py tests/test_phase6.py -q

# Frontend
cd frontend && npm test -- --run && npx tsc --noEmit && npm run build
```
