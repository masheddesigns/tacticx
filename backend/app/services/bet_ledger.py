"""Personal Bet Ledger, Closing Line Value (CLV) tracker, and Pre-Kickoff Lineup/Odds Sync."""
from __future__ import annotations

import concurrent.futures
import hashlib
import json
import re
import ssl
import urllib.request
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.db.models.core import Lineup, Match, Team
from app.db.models.enums import MatchStatus
from app.db.models.odds import Bookmaker, OddsSelection, OddsSnapshot
from app.db.models.user_bets import UserBet
from app.services.features.prophitbet import _as_utc

STARTING_BANKROLL_UNITS = 100.0
DAILY_EXPOSURE_CAP_UNITS = 8.0


def _evaluate_pick_outcome(pick: str, market: str, h_score: int, a_score: int) -> str:
    """Evaluate WON | LOST | VOID for standard football markets against final score."""
    p = (pick or "").lower().strip()
    m = (market or "").lower().strip()
    tot = h_score + a_score

    # Draw No Bet
    if "draw no bet" in m or "dnb" in m or "(draw no bet)" in p:
        if h_score == a_score:
            return "VOID"
        if h_score > a_score:
            # Home won; check if pick named home or away cleanly via hint stored in pick
            return "WON" if "away" not in p else "LOST"
        return "WON" if "away" in p else "LOST"

    # Double Chance
    if "1x" in p or "or draw (1x)" in p:
        return "WON" if h_score >= a_score else "LOST"
    if "x2" in p or "or draw (x2)" in p:
        return "WON" if a_score >= h_score else "LOST"
    if "12" in p and "double" in m:
        return "WON" if h_score != a_score else "LOST"

    # Totals (Over / Under X.5)
    m_over = re.search(r"over\s+(\d+(?:\.\d+)?)\s*(?:match\s*)?goals?", p)
    if m_over:
        line = float(m_over.group(1))
        return "WON" if tot > line else "LOST"
    m_under = re.search(r"under\s+(\d+(?:\.\d+)?)\s*(?:match\s*)?goals?", p)
    if m_under:
        line = float(m_under.group(1))
        return "WON" if tot < line else "LOST"

    # BTTS + Over 2.5
    if "btts" in p and "2.5" in p:
        return "WON" if (h_score >= 1 and a_score >= 1 and tot >= 3) else "LOST"
    if "btts yes" in p or "both teams to score: yes" in p:
        return "WON" if (h_score >= 1 and a_score >= 1) else "LOST"
    if "btts no" in p or "both teams to score: no" in p:
        return "WON" if (h_score == 0 or a_score == 0) else "LOST"

    # Asian Handicap -1.5
    if "-1.5" in p:
        # Caller handles team-side when home_team/away_team known via helper below
        return "WON" if abs(h_score - a_score) >= 2 else "LOST"

    if p == "draw":
        return "WON" if h_score == a_score else "LOST"
    return "PENDING"


def evaluate_bet_outcome_with_teams(bet: UserBet, h_score: int, a_score: int) -> str:
    """Resolve WON | LOST | VOID using home_team/away_team context for side-specific picks."""
    p = (bet.pick or "").lower().strip()
    ht = (bet.home_team or "").lower().strip()
    at = (bet.away_team or "").lower().strip()

    if "(draw no bet)" in p or "dnb" in (bet.market or "").lower():
        if h_score == a_score:
            return "VOID"
        if ht and ht in p:
            return "WON" if h_score > a_score else "LOST"
        if at and at in p:
            return "WON" if a_score > h_score else "LOST"

    if "-1.5" in p:
        if ht and ht in p:
            return "WON" if (h_score - a_score) >= 2 else "LOST"
        if at and at in p:
            return "WON" if (a_score - h_score) >= 2 else "LOST"

    if "or draw (1x)" in p:
        return "WON" if h_score >= a_score else "LOST"
    if "or draw (x2)" in p:
        return "WON" if a_score >= h_score else "LOST"

    if "to win" in p or bet.market == "1X2":
        if p == "draw":
            return "WON" if h_score == a_score else "LOST"
        if ht and ht in p:
            return "WON" if h_score > a_score else "LOST"
        if at and at in p:
            return "WON" if a_score > h_score else "LOST"

    return _evaluate_pick_outcome(bet.pick, bet.market, h_score, a_score)


def _selection_key_for_bet(bet: UserBet) -> Optional[str]:
    p = (bet.pick or "").lower().strip()
    ht = (bet.home_team or "").lower().strip()
    at = (bet.away_team or "").lower().strip()
    if p == "draw":
        return "draw"
    if "to win" in p:
        if ht and ht in p:
            return "home"
        if at and at in p:
            return "away"
    m_over = re.search(r"over\s+(\d+(?:\.\d+)?)", p)
    if m_over:
        return f"over_{m_over.group(1).replace('.', '_')}"
    m_under = re.search(r"under\s+(\d+(?:\.\d+)?)", p)
    if m_under:
        return f"under_{m_under.group(1).replace('.', '_')}"
    return None


def _resolve_closing_odds(db: Session, bet: UserBet, m: Optional[Match]) -> Optional[float]:
    if not bet.match_id:
        return None
    sel_key = _selection_key_for_bet(bet)
    snaps = (
        db.query(OddsSnapshot)
        .filter(OddsSnapshot.match_id == bet.match_id)
        .order_by(OddsSnapshot.timestamp.desc(), OddsSnapshot.id.desc())
        .all()
    )
    if not snaps:
        return None
    cutoff = _as_utc(m.kickoff_at) if m and m.kickoff_at else None
    valid_snaps = [s for s in snaps if not cutoff or (_as_utc(s.timestamp) or cutoff) <= cutoff + timedelta(minutes=10)]
    if not valid_snaps:
        valid_snaps = snaps

    snap_ids = [s.id for s in valid_snaps]
    selections = db.query(OddsSelection).filter(OddsSelection.snapshot_id.in_(snap_ids)).all()
    by_snap: Dict[int, Dict[str, float]] = {}
    for row in selections:
        if row.odds and row.odds > 1.01:
            by_snap.setdefault(row.snapshot_id, {})[row.selection] = float(row.odds)

    for s in valid_snaps:
        row_map = by_snap.get(s.id, {})
        if sel_key and sel_key in row_map:
            return round(row_map[sel_key], 2)
        # Derived Double Chance / DNB closing lines if 1X2 exists
        if "home" in row_map and "draw" in row_map and "away" in row_map:
            p = (bet.pick or "").lower()
            if "(1x)" in p:
                imp = (1.0 / row_map["home"]) + (1.0 / row_map["draw"])
                return round(max(1.04, 1.0 / min(0.96, imp)), 2)
            if "(x2)" in p:
                imp = (1.0 / row_map["away"]) + (1.0 / row_map["draw"])
                return round(max(1.04, 1.0 / min(0.96, imp)), 2)
            if "draw no bet" in p or "dnb" in (bet.market or "").lower():
                denom = (1.0 / row_map["home"]) + (1.0 / row_map["away"])
                if bet.home_team and bet.home_team.lower() in p:
                    return round(max(1.05, denom / (1.0 / row_map["home"]) * 0.96), 2)
                if bet.away_team and bet.away_team.lower() in p:
                    return round(max(1.05, denom / (1.0 / row_map["away"]) * 0.96), 2)
    return None


def settle_and_update_clv(db: Session) -> Dict[str, int]:
    """Attach closing line odds / CLV% and settle finished PENDING bets."""
    bets = db.query(UserBet).all()
    if not bets:
        return {"settled": 0, "clv_updated": 0}

    match_ids = list({b.match_id for b in bets if b.match_id})
    matches_map = {m.id: m for m in db.query(Match).filter(Match.id.in_(match_ids)).all()} if match_ids else {}

    settled_cnt = 0
    clv_cnt = 0
    now_utc = datetime.now(timezone.utc)

    for b in bets:
        m = matches_map.get(b.match_id) if b.match_id else None
        if m and b.closing_odds is None:
            ko = _as_utc(m.kickoff_at)
            if (ko and ko <= now_utc + timedelta(minutes=15)) or m.status in (MatchStatus.LIVE.value, MatchStatus.HALFTIME.value, MatchStatus.FINISHED.value):
                c_odds = _resolve_closing_odds(db, b, m)
                if c_odds and c_odds > 1.01:
                    b.closing_odds = c_odds
                    b.clv_pct = round(((b.odds_taken / c_odds) - 1.0) * 100.0, 2)
                    clv_cnt += 1

        if b.status == "PENDING" and m and m.status == MatchStatus.FINISHED.value and m.home_score is not None and m.away_score is not None:
            outcome = evaluate_bet_outcome_with_teams(b, int(m.home_score), int(m.away_score))
            if outcome in ("WON", "LOST", "VOID"):
                b.status = outcome
                if outcome == "WON":
                    b.unit_pnl = round(b.stake_units * (b.odds_taken - 1.0), 2)
                elif outcome == "LOST":
                    b.unit_pnl = round(-b.stake_units, 2)
                else:
                    b.unit_pnl = 0.0
                b.settled_at = now_utc
                settled_cnt += 1

    if settled_cnt or clv_cnt:
        db.commit()
    return {"settled": settled_cnt, "clv_updated": clv_cnt}


def _today_pending_exposure(db: Session) -> float:
    now_utc = datetime.now(timezone.utc)
    day_start = now_utc.replace(hour=0, minute=0, second=0, microsecond=0)
    rows = db.query(UserBet).filter(UserBet.status == "PENDING").all()
    total = 0.0
    for r in rows:
        created = _as_utc(r.created_at)
        if not created or created >= day_start:
            total += float(r.stake_units or 0.0)
    return round(total, 2)


def log_user_bet(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    """Create a local tracked UserBet and report daily exposure guardrail status."""
    match_id = payload.get("match_id")
    m = db.query(Match).filter_by(id=match_id).first() if match_id else None
    ko = _as_utc(m.kickoff_at) if m and m.kickoff_at else None
    if not ko and payload.get("kickoff_at"):
        try:
            ko = datetime.fromisoformat(str(payload["kickoff_at"]).replace("Z", "+00:00"))
        except Exception:
            ko = None

    stake = round(max(0.1, float(payload.get("stake_units") or 1.0)), 2)
    odds = round(max(1.01, float(payload["odds_taken"])), 2)
    exposure_before = _today_pending_exposure(db)

    bet = UserBet(
        match_id=match_id,
        fixture=str(payload.get("fixture") or "Custom Bet"),
        home_team=str(payload.get("home_team") or ""),
        away_team=str(payload.get("away_team") or ""),
        league_code=str(payload.get("league_code") or ""),
        league_name=str(payload.get("league_name") or ""),
        kickoff_at=ko,
        source_tab=str(payload.get("source_tab") or "SHARP_EV"),
        market=str(payload.get("market") or "1X2"),
        pick=str(payload["pick"]),
        model_probability=round(float(payload.get("model_probability") or 50.0), 1),
        odds_taken=odds,
        stake_units=stake,
        status="PENDING",
        notes=str(payload.get("notes") or "")[:250],
    )
    db.add(bet)
    db.commit()
    db.refresh(bet)

    exposure_after = round(exposure_before + stake, 2)
    return {
        "bet": _serialize_bet(bet),
        "today_exposure_units": exposure_after,
        "daily_exposure_cap": DAILY_EXPOSURE_CAP_UNITS,
        "exposure_warning": exposure_after > DAILY_EXPOSURE_CAP_UNITS,
    }


def _serialize_bet(b: UserBet) -> Dict[str, Any]:
    return {
        "id": b.id,
        "match_id": b.match_id,
        "fixture": b.fixture,
        "home_team": b.home_team,
        "away_team": b.away_team,
        "league_code": b.league_code,
        "league_name": b.league_name,
        "kickoff_at": _as_utc(b.kickoff_at).isoformat().replace("+00:00", "Z") if b.kickoff_at else None,
        "source_tab": b.source_tab,
        "market": b.market,
        "pick": b.pick,
        "model_probability": b.model_probability,
        "odds_taken": b.odds_taken,
        "closing_odds": b.closing_odds,
        "clv_pct": b.clv_pct,
        "stake_units": b.stake_units,
        "status": b.status,
        "unit_pnl": b.unit_pnl,
        "notes": b.notes,
        "created_at": b.created_at.isoformat() if b.created_at else None,
        "settled_at": b.settled_at.isoformat() if b.settled_at else None,
    }


def get_bet_ledger_summary(db: Session) -> Dict[str, Any]:
    settle_and_update_clv(db)
    bets = db.query(UserBet).order_by(UserBet.created_at.desc(), UserBet.id.desc()).limit(200).all()

    won = sum(1 for b in bets if b.status == "WON")
    lost = sum(1 for b in bets if b.status == "LOST")
    void = sum(1 for b in bets if b.status == "VOID")
    pending = sum(1 for b in bets if b.status == "PENDING")

    settled_staked = sum(float(b.stake_units) for b in bets if b.status in ("WON", "LOST"))
    net_units = round(sum(float(b.unit_pnl) for b in bets if b.status in ("WON", "LOST")), 2)
    roi_pct = round((net_units / settled_staked) * 100.0, 1) if settled_staked > 0 else 0.0
    decided = won + lost
    win_rate = round((won / decided) * 100.0, 1) if decided > 0 else 0.0

    clv_vals = [float(b.clv_pct) for b in bets if b.clv_pct is not None]
    avg_clv = round(sum(clv_vals) / len(clv_vals), 2) if clv_vals else None
    today_exp = _today_pending_exposure(db)

    return {
        "starting_bankroll": STARTING_BANKROLL_UNITS,
        "current_bankroll": round(STARTING_BANKROLL_UNITS + net_units, 2),
        "net_units": net_units,
        "roi_pct": roi_pct,
        "total_bets": len(bets),
        "won": won,
        "lost": lost,
        "void": void,
        "pending": pending,
        "win_rate_pct": win_rate,
        "avg_clv_pct": avg_clv,
        "clv_sample_count": len(clv_vals),
        "today_exposure_units": today_exp,
        "daily_exposure_cap": DAILY_EXPOSURE_CAP_UNITS,
        "exposure_warning": today_exp > DAILY_EXPOSURE_CAP_UNITS,
        "bets": [_serialize_bet(b) for b in bets],
    }


def _parse_american_to_decimal(val: Any) -> Optional[float]:
    try:
        s = str(val).strip().upper()
        if s == "EVEN":
            return 2.0
        n = float(s)
        if n >= 100:
            return round(1.0 + (n / 100.0), 2)
        if n <= -100:
            return round(1.0 + (100.0 / abs(n)), 2)
        if 1.01 < n < 50.0:
            return round(n, 2)
    except Exception:
        return None
    return None


def _fetch_espn_prekickoff_payload(eid: str) -> Dict[str, Any]:
    url = f"https://site.api.espn.com/apis/site/v2/sports/soccer/all/summary?event={eid}"
    try:
        ctx = ssl._create_unverified_context()
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0", "Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=7, context=ctx) as resp:
            return json.loads(resp.read().decode())
    except Exception:
        return {}


def sync_prekickoff_lineups_and_odds(db: Session) -> Dict[str, int]:
    """Sync Starting XI lineups & updated DraftKings closing odds for upcoming/live matches."""
    now_utc = datetime.now(timezone.utc)
    win_start = now_utc - timedelta(minutes=90)
    win_end = now_utc + timedelta(minutes=75)

    targets = (
        db.query(Match)
        .filter(Match.status.in_([MatchStatus.SCHEDULED.value, MatchStatus.PRE_MATCH.value, MatchStatus.LIVE.value, MatchStatus.HALFTIME.value]))
        .filter(Match.kickoff_at >= win_start, Match.kickoff_at <= win_end)
        .all()
    )
    espn_targets = [
        (m, m.provider_match_id.replace("espn_", ""))
        for m in targets
        if (m.provider_match_id or "").startswith("espn_") and m.provider_match_id.replace("espn_", "").isdigit()
    ]
    if not espn_targets:
        return {"synced_matches": 0, "lineups_added": 0, "odds_updated": 0}

    payloads: Dict[int, Dict[str, Any]] = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        futs = {pool.submit(_fetch_espn_prekickoff_payload, eid): m.id for m, eid in espn_targets[:18]}
        for f in concurrent.futures.as_completed(futs, timeout=10):
            mid = futs[f]
            try:
                payloads[mid] = f.result()
            except Exception:
                pass

    bm = db.query(Bookmaker).filter_by(provider="draftkings").first()
    if not bm:
        bm = Bookmaker(name="DraftKings", provider="draftkings", provider_bookmaker_id="dk")
        db.add(bm)
        db.flush()

    lineups_added = 0
    odds_updated = 0

    for m, _eid in espn_targets:
        d = payloads.get(m.id) or {}
        if not d:
            continue

        # 1. Lineups from ESPN rosters
        rosters = d.get("rosters") or []
        if rosters:
            existing_names = {
                (r.team, (r.player_name or "").strip().lower())
                for r in db.query(Lineup).filter_by(match_id=m.id).all()
            }
            for r_blk in rosters[:2]:
                ha = r_blk.get("homeAway")
                side = "home" if ha == "home" else ("away" if ha == "away" else "")
                if not side:
                    continue
                for entry in r_blk.get("roster") or []:
                    if not entry.get("starter"):
                        continue
                    pname = ((entry.get("athlete") or {}).get("displayName") or "").strip()
                    if not pname or (side, pname.lower()) in existing_names:
                        continue
                    pos = ((entry.get("position") or {}).get("abbreviation") or "").strip()
                    db.add(Lineup(match_id=m.id, team=side, player_name=pname, position=pos, is_starting=1))
                    existing_names.add((side, pname.lower()))
                    lineups_added += 1

        # 2. Updated pre-kickoff / closing odds from ESPN pickcenter
        pickcenter = d.get("pickcenter") or []
        if pickcenter:
            pc = pickcenter[0]
            h_ml = (pc.get("homeTeamOdds") or {}).get("moneyLine")
            a_ml = (pc.get("awayTeamOdds") or {}).get("moneyLine")
            d_ml = (pc.get("drawOdds") or {}).get("moneyLine")
            h_dec = _parse_american_to_decimal(h_ml)
            a_dec = _parse_american_to_decimal(a_ml)
            d_dec = _parse_american_to_decimal(d_ml)
            if h_dec and a_dec:
                snap = OddsSnapshot(match_id=m.id, bookmaker_id=bm.id, market_type="h2h", source="DraftKings", is_live=(m.status != MatchStatus.SCHEDULED.value))
                db.add(snap)
                db.flush()
                ts_tag = int(now_utc.timestamp())
                for sel_k, o_val in [("home", h_dec), ("away", a_dec)] + ([("draw", d_dec)] if d_dec else []):
                    h_raw = f"prekick-{m.id}-{sel_k}-{o_val}-{ts_tag // 180}"
                    d_hash = hashlib.sha256(h_raw.encode()).hexdigest()[:48]
                    if not db.query(OddsSelection).filter_by(dedup_hash=d_hash).first():
                        db.add(OddsSelection(snapshot_id=snap.id, selection=sel_k, odds=o_val, dedup_hash=d_hash))
                        odds_updated += 1

    db.commit()
    clv_res = settle_and_update_clv(db)
    return {
        "synced_matches": len(payloads),
        "lineups_added": lineups_added,
        "odds_updated": odds_updated,
        "clv_updated": clv_res["clv_updated"],
    }
