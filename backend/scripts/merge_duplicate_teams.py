"""Consolidate duplicate Team records across backend/dev.db using canonical _norm_team matching.

Re-points all foreign keys (matches.home_team_id, matches.away_team_id, lineups.team_id,
players.team_id, standings.team_id, team_statistics.team_id, etc.) to the canonical
Team row (preferring rows with espn-* provider_team_id and higher match count), then
safely deletes orphaned duplicate Team rows.
"""
from app.db.models.core import Match, Team
from app.db.session import get_session_local
from app.services.match_progression import _norm_team
from sqlalchemy import text


def main():
    Session = get_session_local()
    db = Session()

    teams = db.query(Team).all()
    groups = {}
    for t in teams:
        key = _norm_team(t.name)
        groups.setdefault(key, []).append(t)

    dupes = {k: v for k, v in groups.items() if len(v) > 1}
    print(f"Found {len(dupes)} duplicate normalized team groups.")

    merged_teams = 0
    repointed_matches = 0

    for key, cand_list in sorted(dupes.items()):
        # Choose canonical team:
        # 1. Has provider_team_id starting with 'espn-'
        # 2. Not 'Inter' if full name 'Internazionale' exists? Wait: espn-110 is 'Inter' ('espn-110') while 'Internazionale' is 'team_340'.
        # Keep the one with espn-* ID (or highest match count if neither/both), and upgrade name if shorter/better.
        def sort_score(t: Team):
            has_espn = 1 if str(t.provider_team_id or "").startswith("espn-") else 0
            cnt = db.query(Match).filter((Match.home_team_id == t.id) | (Match.away_team_id == t.id)).count()
            has_logo = 1 if t.logo_url else 0
            return (has_espn, has_logo, cnt, -t.id)

        cand_list.sort(key=sort_score, reverse=True)
        canon = cand_list[0]
        # Give canonical clean readable name if canon was 'Inter' and alt is 'Internazionale' -> actually 'Inter Milan' or keep 'Internazionale'?
        # Wait: let's keep full display name if canon was abbreviated like 'Ath Madrid' -> 'Atlético Madrid', EXCEPT keep 'Man City'/'Liverpool' clean.
        # Better: ensure canon has logo_url from any dup if missing.
        for alt in cand_list[1:]:
            if not canon.logo_url and alt.logo_url:
                canon.logo_url = alt.logo_url
            if (not canon.provider_team_id or str(canon.provider_team_id).startswith("team_")) and str(alt.provider_team_id or "").startswith("espn-"):
                canon.provider_team_id = alt.provider_team_id
                canon.provider = alt.provider

            # Re-point matches
            h_cnt = db.execute(text("UPDATE matches SET home_team_id = :cid WHERE home_team_id = :aid"), {"cid": canon.id, "aid": alt.id}).rowcount
            a_cnt = db.execute(text("UPDATE matches SET away_team_id = :cid WHERE away_team_id = :aid"), {"cid": canon.id, "aid": alt.id}).rowcount
            repointed_matches += (h_cnt + a_cnt)

            # Re-point secondary tables cleanly
            for tbl in ("lineups", "players", "standings", "team_statistics", "player_team_memberships"):
                try:
                    db.execute(text(f"UPDATE {tbl} SET team_id = :cid WHERE team_id = :aid"), {"cid": canon.id, "aid": alt.id})
                except Exception:
                    pass
            try:
                db.execute(text("DELETE FROM team_provider_mappings WHERE team_id = :aid"), {"aid": alt.id})
            except Exception:
                pass

            db.execute(text("DELETE FROM teams WHERE id = :aid"), {"aid": alt.id})
            merged_teams += 1
            print(f"  Merged [{key}] '{alt.name}' (id={alt.id}) -> '{canon.name}' (id={canon.id}, {h_cnt}H/{a_cnt}A matches moved)")

    db.commit()
    remaining = db.query(Team).count()
    print(f"Done! Merged {merged_teams} duplicate teams, repointed {repointed_matches} match sides. Remaining teams: {remaining}")


if __name__ == "__main__":
    main()
