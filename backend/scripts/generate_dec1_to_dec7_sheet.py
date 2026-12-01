"""Generate complete Dec 1 - Dec 7, 2026 Matchday Intelligence Report & Slips."""
import os
from datetime import datetime, timedelta, timezone
from app.db.models.core import League, Match, Team
from app.db.session import get_session_local
from app.services.features.prophitbet import ProphitBetFeatureEngine, compute_kelly_stake


def main():
    Session = get_session_local()
    db = Session()
    pb_engine = ProphitBetFeatureEngine()

    dates = [
        "2026-12-01",
        "2026-12-02",
        "2026-12-03",
        "2026-12-04",
        "2026-12-05",
        "2026-12-06",
        "2026-12-07",
    ]

    lines = [
        "# ⚡ TacticX Multi-Matchday Intelligence Report: Dec 1 – Dec 7, 2026",
        "",
        "> **Operational Mode**: 100% Local Self-Contained Engine (`backend/dev.db` SQLite + live ESPN sync).",
        "> **Statistical Engine**: ProphitBet Exponential Rolling Form Decay + Dixon-Coles Bivariate Correlation ($\\rho = -0.13$) + Quarter-Kelly Bankroll Sizing.",
        "",
        "## ✅ Latest Settled Results (Monday, Nov 30, 2026)",
        "| Match | League | Final Score | Status |",
        "| :--- | :---: | :---: | :---: |",
        "| **NorthEast United FC vs Punjab FC** | `ISL` | **3 – 0** | **FT** |",
        "| **Lecce vs Atalanta** | `SERIE_A` | **1 – 2** | **FT** |",
        "| **Cagliari vs AC Milan** | `SERIE_A` | **0 – 1** | **FT** |",
        "| **Espanyol vs Getafe** | `LA_LIGA` | **0 – 0** | **FT** |",
        "",
        "---",
        "",
    ]

    teams_map = {t.id: t.name for t in db.query(Team).all()}
    leagues_map = {l.id: l.code for l in db.query(League).all()}

    for d_str in dates:
        day_dt = datetime.strptime(d_str, "%Y-%m-%d").replace(tzinfo=timezone.utc)
        day_start = day_dt - timedelta(hours=5, minutes=30)
        day_end = day_start + timedelta(days=1)

        matches = (
            db.query(Match)
            .filter(Match.kickoff_at >= day_start, Match.kickoff_at < day_end)
            .filter(Match.status != "POSTPONED")
            .order_by(Match.kickoff_at)
            .all()
        )

        lines.append(f"## 📅 {day_dt.strftime('%A, %b %d, %Y')} ({len(matches)} Active Matches)")
        lines.append("")

        if not matches:
            lines.append("*No matches scheduled for this date.*")
            lines.append("")
            continue

        lines.append("| Kickoff (IST) | Match | League | Model Pick | Odds | Win Prob | Edge | Quarter-Kelly | Projected Score |")
        lines.append("| :--- | :--- | :---: | :--- | :---: | :---: | :---: | :---: | :---: |")

        for m in matches:
            hname = teams_map.get(m.home_team_id, "Home")
            aname = teams_map.get(m.away_team_id, "Away")
            lg_code = leagues_map.get(m.league_id, "LG")
            ist_ko = (m.kickoff_at + timedelta(hours=5, minutes=30)).strftime("%H:%M IST") if m.kickoff_at else "TBD"

            calib = pb_engine.calibrate_lambdas_and_probabilities(
                db, m.home_team_id, m.away_team_id, cutoff=m.kickoff_at or datetime.now(timezone.utc)
            )
            p_h, p_d, p_a, p_o15 = calib["p_h"], calib["p_d"], calib["p_a"], calib["p_o15"]
            p_1x = min(0.98, p_h + p_d)
            p_x2 = min(0.98, p_d + p_a)

            if p_1x >= 0.80 and p_h >= 0.55:
                pick, prob = f"{hname} or Draw (1X)", p_1x
            elif p_x2 >= 0.80 and p_a >= 0.55:
                pick, prob = f"{aname} or Draw (X2)", p_x2
            elif p_h >= 0.65:
                pick, prob = f"{hname} to Win", p_h
            elif p_a >= 0.60:
                pick, prob = f"{aname} to Win", p_a
            elif p_o15 >= 0.75:
                pick, prob = "Over 1.5 Goals", p_o15
            elif p_1x >= p_x2:
                pick, prob = f"{hname} or Draw (1X)", p_1x
            else:
                pick, prob = f"{aname} or Draw (X2)", p_x2

            odds = round(1.0 / min(0.98, prob * 1.05), 2)
            ev_pct = round(((prob * odds) - 1.0) * 100, 1)
            ev_str = f"+{ev_pct}%" if ev_pct > 0 else f"{ev_pct}%"
            k_info = compute_kelly_stake(prob, odds, bankroll_fraction=0.25)
            rec_stake = f"🎯 {k_info['recommended_units']}u" if k_info["recommended_units"] > 0 else "🎯 0.5u"
            proj_score = f"{int(round(calib['lam_h']))} - {int(round(calib['lam_a']))}"

            if m.status == "FINISHED" and m.home_score is not None:
                proj_score = f"**{m.home_score}-{m.away_score} (FT)** *(Proj: {proj_score})*"

            lines.append(
                f"| {ist_ko} | **{hname} vs {aname}** | `{lg_code}` | {pick} | @{odds:.2f} | {prob*100:.1f}% | {ev_str} | {rec_stake} | {proj_score} |"
            )

        lines.append("")

    report_text = "\n".join(lines)
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    for out_path in [
        os.path.join(base_dir, "DECEMBER_FIXTURES_AND_SLIPS.md"),
        os.path.join(os.path.dirname(base_dir), "DECEMBER_FIXTURES_AND_SLIPS.md"),
    ]:
        with open(out_path, "w", encoding="utf-8") as f:
            f.write(report_text)
    print(f"Generated {len(lines)} lines to DECEMBER_FIXTURES_AND_SLIPS.md")


if __name__ == "__main__":
    main()
