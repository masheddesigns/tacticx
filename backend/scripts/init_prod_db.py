"""Automatic production database initialization & migration runner.
Executes safely on container startup before Uvicorn starts.
"""
import os
import sys
import logging
from sqlalchemy import text

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("init_prod_db")

def main():
    logger.info("Starting production database initialization...")
    from app.db.session import get_engine, get_session_local
    from app.config import get_settings
    
    settings = get_settings()
    engine = get_engine()
    
    # 1. Run Alembic migrations programmatically (and always ensure all ORM tables exist)
    try:
        from alembic import command
        from alembic.config import Config
        logger.info("Running Alembic migrations to head...")
        
        cfg_path = "alembic.ini"
        if not os.path.exists(cfg_path) and os.path.exists("backend/alembic.ini"):
            cfg_path = "backend/alembic.ini"
            
        cfg = Config(cfg_path)
        command.upgrade(cfg, "head")
        logger.info("Alembic migrations completed successfully.")
    except Exception as e:
        logger.error(f"Alembic migration warning: {e}")

    try:
        from app.db.base import Base
        import app.db.models  # noqa: F401
        Base.metadata.create_all(bind=engine)
        logger.info("Base.metadata.create_all verified all ORM tables.")
    except Exception as ex:
        logger.error(f"Fallback create_all failed: {ex}")

    # 2. Hydrate database from portable season snapshot if empty/sparse
    Session = get_session_local()
    db = Session()
    try:
        match_count = db.execute(text("SELECT count(*) FROM matches")).scalar()
        logger.info(f"Existing match count in DB: {match_count}")
        from app.services.cloud_sync import restore_season_snapshot_if_sparse
        snap_res = restore_season_snapshot_if_sparse(db)
        logger.info(f"Cloud snapshot hydration result: {snap_res}")
    except Exception as e:
        logger.error(f"Seeding check failed: {e}")
    finally:
        db.close()

if __name__ == "__main__":
    main()
