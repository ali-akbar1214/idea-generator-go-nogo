from __future__ import annotations

from config.schemas import StudentProfile
from services.storage.src.repository import InMemoryRepository, VersionedCache


def test_cache_key_includes_profile_and_rubric_versions() -> None:
    cache = VersionedCache(ttl_s=60.0)
    k1 = cache.build_key("verdict", "idea_1", profile_version="1", rubric_version="r1")
    k2 = cache.build_key("verdict", "idea_1", profile_version="2", rubric_version="r1")
    k3 = cache.build_key("verdict", "idea_1", profile_version="1", rubric_version="r2")
    assert k1 != k2
    assert k1 != k3

    cache.set(k1, {"verdict": "GO"})
    val, hit = cache.get(k1)
    assert hit is True
    assert val == {"verdict": "GO"}

    val2, hit2 = cache.get(k2)
    assert hit2 is False
    assert val2 is None


def test_repository_profile_versioning() -> None:
    repo = InMemoryRepository()
    p = StudentProfile(
        user_id="u1",
        skills=["python"],
        hours_per_week=10,
        weeks_available=10,
        team_size=1,
        goal="portfolio",
    )
    v1 = repo.save_profile(p)
    v2 = repo.save_profile(p.model_copy(update={"hours_per_week": 15}))
    assert v1 == 1
    assert v2 == 2
