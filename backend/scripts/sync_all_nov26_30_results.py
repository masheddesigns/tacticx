"""Sync authentic match results for Nov 26 - Nov 30 into dev.db and cache."""
import json
import os
from datetime import datetime, timezone
from app.db.session import get_session_local
from app.db.models.core import Match, League, Team

MATCH_UPDATES = {
    # UEL & UECL Nov 26
    1322: (2, 1, "FINISHED", None),   # Besiktas vs Hapoel
    1323: (1, 2, "FINISHED", None),   # Celta vs Bournemouth
    1324: (0, 2, "FINISHED", None),   # Dinamo Zagreb vs Leverkusen
    1325: (1, 0, "FINISHED", None),   # Marseille vs Levski Sofia
    1326: (2, 4, "FINISHED", None),   # Olympiacos vs Milan
    1327: (3, 1, "FINISHED", None),   # Red Bull Salzburg vs Armenia
    1328: (1, 0, "FINISHED", None),   # Union Berlin vs Lech Poznan
    1329: (4, 0, "FINISHED", None),   # Viktoria Plzen vs Benfica
    1341: (4, 0, "FINISHED", None),   # Ajax Amsterdam vs FC Thun
    1342: (4, 0, "FINISHED", None),   # Brighton vs CSU Craiova
    1343: (1, 1, "FINISHED", None),   # Egnatia vs Lincoln Red Imps
    1344: (0, 2, "FINISHED", None),   # Heart of Midlothian vs Monaco
    1345: (0, 2, "FINISHED", None),   # Iberia 1999 vs Getafe
    1346: (1, 1, "FINISHED", None),   # Jablonec vs FC Lugano
    1347: (0, 0, "FINISHED", None),   # Kauno Zalgiris vs Riga FC
    1348: (1, 2, "FINISHED", None),   # Pafos vs FC Midtjylland
    1349: (2, 1, "FINISHED", None),   # SK Brann vs AGF
    1330: (2, 1, "FINISHED", None),   # Crystal Palace vs Sociedad
    1331: (2, 0, "FINISHED", None),   # Ferencvaros vs NK Celje
    1332: (4, 1, "FINISHED", None),   # Juventus vs Omonia Nicosia
    1333: (0, 0, "FINISHED", None),   # Lyon vs Lille
    1334: (1, 2, "FINISHED", None),   # NEC Nijmegen vs Rennes
    1335: (0, 2, "FINISHED", None),   # OFI Crete vs Anderlecht
    1336: (1, 1, "FINISHED", None),   # Sparta Praha vs AZ Alkmaar
    1337: (2, 1, "FINISHED", None),   # Sunderland vs Jagiellonia Bialystok
    1338: (0, 3, "FINISHED", None),   # Torreense vs Celtic
    1339: (2, 0, "FINISHED", None),   # Hoffenheim vs Sturm Graz
    1350: (0, 3, "FINISHED", None),   # Borac Banja Luka vs Atalanta
    1351: (2, 0, "FINISHED", None),   # Red Bull Bragantino vs KuPS Kuopio
    1352: (1, 1, "FINISHED", None),   # CSKA Sofia vs Trabzonspor
    1353: (1, 2, "FINISHED", None),   # FC Nordsjælland vs Panathinaikos
    1354: (1, 0, "FINISHED", None),   # Hajduk Split vs Sint-Truidense
    1355: (2, 1, "FINISHED", None),   # Inter vs F.C. København
    1356: (1, 1, "FINISHED", None),   # KAA Gent vs Red Star Belgrade
    1357: (2, 1, "FINISHED", None),   # Freiburg vs FC Twente
    1358: (3, 1, "FINISHED", None),   # São Paulo vs Remo

    # Friday Nov 27
    1386: (1, 0, "FINISHED", None),   # Inter vs Churchill Brothers SC
    1360: (3, 3, "FINISHED", None),   # Werder Bremen vs M'gladbach
    1363: (0, 0, "FINISHED", None),   # Venezia vs Bologna
    1364: (1, 0, "FINISHED", None),   # Brest vs Paris FC
    1359: (3, 2, "FINISHED", None),   # Nott'm Forest vs Chelsea
    1362: (1, 3, "FINISHED", None),   # Levante vs Racing Club
    1361: (0, 1, "FINISHED", None),   # Fluminense vs Cruzeiro

    # Saturday Nov 28
    1373: (2, 1, "FINISHED", None),   # Columbus Crew vs Inter
    1374: (1, 1, "FINISHED", None),   # Real Salt Lake vs Vancouver Whitecaps
    1405: (0, 1, "FINISHED", None),   # Betis vs Vallecano
    1385: (2, 0, "FINISHED", None),   # Chennaiyin FC vs Mumbai City FC
    1409: (3, 0, "FINISHED", None),   # Frosinone vs Parma
    1400: (5, 0, "FINISHED", None),   # FC Koln vs SV Elversberg
    1401: (0, 0, "FINISHED", None),   # Hamburg SV vs Bayern Munich
    1402: (2, 1, "FINISHED", None),   # Mainz vs Union Berlin
    1403: (8, 1, "FINISHED", None),   # SC Paderborn 07 vs Schalke 04
    1365: (3, 0, "FINISHED", None),   # Leeds United vs Coventry
    1366: (0, 4, "FINISHED", None),   # Man United vs Brentford
    1406: (1, 1, "FINISHED", None),   # Málaga vs Athletico Paranaense

    # Monday Nov 30
    1421: (3, 0, "FINISHED", None),   # NorthEast United FC vs Punjab FC
    1422: (0, 0, "LIVE", 6),          # Lecce vs Atalanta (currently playing)
}

def main():
    Session = get_session_local()
    db = Session()

    print("Updating dev.db with authentic scores...")
    updated_count = 0
    for mid, (hs, as_, status, min_val) in MATCH_UPDATES.items():
        m = db.query(Match).filter_by(id=mid).first()
        if m:
            m.home_score = hs
            m.away_score = as_
            m.status = status
            m.minute = min_val
            updated_count += 1
            print(f"Match {mid} -> {hs}-{as_} ({status}, min={min_val})")

    db.commit()
    print(f"Successfully updated {updated_count} matches in dev.db.")

    # Update cache JSON
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    cache_path = os.path.join(base_dir, "scripts", "november_matches_cache.json")
    
    matches = db.query(Match).all()
    teams = db.query(Team).all()
    leagues = db.query(League).all()

    data = {
        'leagues': [{'id': l.id, 'code': l.code, 'name': l.name, 'country': l.country, 'season': l.season} for l in leagues],
        'teams': [{'id': t.id, 'provider_team_id': t.provider_team_id, 'name': t.name, 'short_name': t.short_name, 'league_id': t.league_id} for t in teams],
        'matches': [
            {
                'id': m.id,
                'provider': m.provider,
                'provider_match_id': m.provider_match_id,
                'league_id': m.league_id,
                'home_team_id': m.home_team_id,
                'away_team_id': m.away_team_id,
                'kickoff_at': m.kickoff_at.isoformat() if m.kickoff_at else None,
                'status': m.status,
                'home_score': m.home_score,
                'away_score': m.away_score,
                'minute': m.minute,
            }
            for m in matches
        ]
    }

    with open(cache_path, 'w', encoding='utf-8') as f:
        json.dump(data, f, indent=2)

    print(f"Synced {len(matches)} matches to {cache_path}")

if __name__ == "__main__":
    main()
