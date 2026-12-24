import os
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

os.environ["ENABLE_ORDER_SIMULATOR"] = "false"
os.environ["ENABLE_EVAL_ENDPOINT"] = "true"

from backend.app.config import reset_settings_cache
from backend.app.database.seed import seed_database
from backend.app.database.session import Base, configure_database, get_engine, get_session_factory
from backend.app.main import create_app


@pytest.fixture(scope="session")
def test_db_path():
    with tempfile.TemporaryDirectory() as tmpdir:
        db_file = Path(tmpdir) / "test_twiggy.db"
        db_url = f"sqlite:///{db_file.as_posix()}"
        os.environ["DATABASE_URL"] = db_url
        reset_settings_cache()
        configure_database(db_url)
        Base.metadata.create_all(bind=get_engine())
        session_factory = get_session_factory()
        db = session_factory()
        try:
            seed_database(db, force=True)
        finally:
            db.close()
        yield db_url
        get_engine().dispose()


@pytest.fixture(scope="session")
def client(test_db_path):
    app = create_app()
    with TestClient(app) as c:
        yield c


@pytest.fixture
def db_session(test_db_path):
    session_factory = get_session_factory()
    db = session_factory()
    try:
        yield db
    finally:
        db.close()


def create_eval_headers(client: TestClient, diet="veg", allergens=None, city="Bengaluru", budget=500):
    resp = client.post(
        "/api/eval/token",
        json={"diet": diet, "allergens": allergens or [], "city": city, "budget": budget},
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()
    return {"Authorization": f"Bearer {data['token']}"}, data
