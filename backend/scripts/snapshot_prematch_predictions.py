"""Freeze immutable PreMatchPredictionSnapshot records for upcoming fixtures."""
import hashlib
import json
from datetime import datetime, timezone

from app.db.models.core import Match
from app.db.models.enums import MatchStatus
from app.db.models.prediction_snapshots import PreMatchPredictionSnapshot
from app.db.session import get_session_local
from app.services.features.prophitbet import ProphitBetFeatureEngine


def main():
    Session = get_session_local()
    db = Session()
    pb = ProphitBetFeatureEngine()
    now_utc = datetime.now(timezone.utc)

    upcoming = (
        db.query(Match)
        .filter(Match.status.in_([MatchStatus.SCHEDULED.value, MatchStatus.PRE_MATCH.value]))
        .filter(Match.kickoff_at >= now_utc)
        .all()
    )

    existing_keys = {r[0] for r in db.query(PreMatchPredictionSnapshot.execution_key).all()}
    created = 0

    for m in upcoming:
        if not m.home_team_id or not m.away_team_id:
            continue
        calib = pb.calibrate_lambdas_and_probabilities(
            db, m.home_team_id, m.away_team_id, cutoff=m.kickoff_at or now_utc
        )
        payload = {
            "match_id": m.id,
            "lam_h": calib["lam_h"],
            "lam_a": calib["lam_a"],
            "p_h": calib["p_h"],
            "p_d": calib["p_d"],
            "p_a": calib["p_a"],
            "p_o15": calib["p_o15"],
            "p_o25": calib["p_o25"],
            "p_u25": calib["p_u25"],
            "p_btts": calib["p_btts"],
            "p_1h_o05": calib["p_1h_o05"],
            "top_scorelines": calib["top_scorelines"],
        }
        payload_json = json.dumps(payload, sort_keys=True)
        p_hash = hashlib.sha256(f"{m.id}:prophitbet_dc_v2:{payload_json}".encode()).hexdigest()
        exec_key = p_hash[:64]
        if exec_key in existing_keys:
            continue
        existing_keys.add(exec_key)

        snap = PreMatchPredictionSnapshot(
            prediction_id=f"pb_dc_{m.id}_{p_hash[:12]}",
            match_id=m.id,
            prediction_version=2,
            model_id="prophitbet_dixon_coles",
            model_version="2.0.0",
            prediction_mode="PRE_MATCH",
            cutoff_time=now_utc,
            kickoff_time=m.kickoff_at or now_utc,
            readiness_certificate_id=f"cert_local_{m.id}",
            readiness_certificate_hash=p_hash[:32],
            readiness_state="READY",
            feature_snapshot_id=f"feat_{m.id}_{p_hash[:12]}",
            feature_snapshot_hash=p_hash[:32],
            prediction_payload=payload,
            prediction_hash=p_hash,
            execution_key=exec_key,
            provenance={"engine": "ProphitBetFeatureEngine+DixonColes"},
        )
        db.add(snap)
        created += 1

    db.commit()
    total = db.query(PreMatchPredictionSnapshot).count()
    print(f"Pre-match snapshots frozen: +{created} created (total={total}).")


if __name__ == "__main__":
    main()
