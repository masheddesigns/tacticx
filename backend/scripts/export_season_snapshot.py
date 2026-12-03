"""Generate compressed portable season_snapshot.json.gz from local backend/dev.db."""
from __future__ import annotations

import os
import sys

# Ensure backend/ is importable
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.db.session import get_session_local
from app.services.cloud_sync import export_season_snapshot


def main() -> None:
    out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "season_snapshot.json.gz")
    db = get_session_local()()
    try:
        stats = export_season_snapshot(db, out_path)
        print("Exported season snapshot:", stats)
    finally:
        db.close()


if __name__ == "__main__":
    main()
