"""Rate limits, NUL characters, security headers and CORS. Calls the app directly (no database needed)."""
import asyncio

import pytest

from api import config, main, places


def call(path, query="", headers=None, method="GET", body=b""):
    """Run one request through the whole app (middleware included) and return (status, headers, body)."""
    scope = {"type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1", "method": method, "scheme": "https",
             "path": path, "raw_path": path.encode(), "query_string": query.encode(), "root_path": "",
             "headers": [(k.lower().encode(), v.encode()) for k, v in (headers or {}).items()],
             "client": ("9.9.9.9", 1234), "server": ("testserver", 443)}
    out = {"status": None, "headers": {}, "body": b""}

    async def receive():
        return {"type": "http.request", "body": body, "more_body": False}

    async def send(message):
        if message["type"] == "http.response.start":
            out["status"] = message["status"]
            out["headers"] = {k.decode().lower(): v.decode() for k, v in message["headers"]}
        elif message["type"] == "http.response.body":
            out["body"] += message.get("body", b"")

    asyncio.run(main.app(scope, receive, send))
    return out["status"], out["headers"], out["body"].decode()


@pytest.fixture(autouse=True)
def clean_counters():
    places._hits.clear()
    yield
    places._hits.clear()


@pytest.mark.parametrize("path,query", [("/stations", "q=%00"), ("/stations", "q=abc%00def"), ("/areas", "q=%00"),
                                        ("/places", "q=%00%00%00"), ("/plan", "from_lat=30&from_lon=31&from_label=a%00b&to_station=1")])
def test_nul_characters_get_a_400_in_both_languages(path, query):
    status, headers, body = call(path, query)
    assert status == 400
    assert config.BAD_INPUT_EN in body and "الطلب" in body or "\\u" in body  # JSON may escape the Arabic
    assert headers["x-content-type-options"] == "nosniff"


def test_health_needs_no_database():
    status, _, body = call("/health")
    assert status == 200 and '"ok"' in body


@pytest.mark.parametrize("name,path,query", [("route", "/route", "from_id=1&to_id=2"), ("browse", "/stations", "q=x"),
                                             ("browse", "/lines", ""), ("browse", "/areas", "q=nasr"),
                                             ("health_db", "/health/db", "")])
def test_endpoints_stop_after_their_limit_with_a_bilingual_429(monkeypatch, name, path, query):
    monkeypatch.setitem(config.RATE_LIMITS, name, (2, 60))
    # Fake pool: the first requests must not need a real database.
    class Conn:
        def __enter__(self): return self
        def __exit__(self, *a): return False
        def execute(self, *a, **k): return self
        def fetchall(self): return []
        def fetchone(self): return None
    class Pool:
        def connection(self): return Conn()
    monkeypatch.setattr(main, "get_pool", lambda: Pool())
    monkeypatch.setattr(main, "get_network", lambda: (_ for _ in ()).throw(main.routing.UnknownStation("x")))
    monkeypatch.setattr(main, "_areas", [])
    first = [call(path, query)[0] for _ in range(2)]
    assert 429 not in first
    status, headers, body = call(path, query)
    assert status == 429
    assert "Too many requests" in body and "rate_limited" in body
    assert config.TOO_MANY_AR.encode("unicode_escape").decode().lower() in body.lower() or "عدد" in body


def test_the_limits_are_the_ones_asked_for():
    assert config.RATE_LIMITS["route"] == (30, 60)
    assert config.RATE_LIMITS["browse"] == (120, 60)
    assert config.RATE_LIMITS["health_db"][0] <= 10


def test_every_answer_has_the_security_headers():
    for path in ("/health", "/nope"):
        _, headers, _ = call(path)
        assert headers["x-content-type-options"] == "nosniff"
        assert headers["referrer-policy"] == "strict-origin-when-cross-origin"
        assert headers["x-frame-options"] == "DENY"
        assert headers["permissions-policy"] == "geolocation=(self)"
        assert headers["content-security-policy"] == "default-src 'none'; frame-ancestors 'none'"


def test_cors_allows_the_website_and_localhost_only():
    assert "https://masar-website-zeta.vercel.app" in main.ALLOWED_ORIGINS
    assert "http://localhost:5173" in main.ALLOWED_ORIGINS
    assert not any("gwl9sne2h" in o for o in main.ALLOWED_ORIGINS)
    ok = call("/health", headers={"Origin": "https://masar-website-zeta.vercel.app"})[1]
    bad = call("/health", headers={"Origin": "https://evil.example"})[1]
    assert ok.get("access-control-allow-origin") == "https://masar-website-zeta.vercel.app"
    assert "access-control-allow-origin" not in bad


def test_post_plan_takes_the_trip_in_the_body_and_the_url_has_no_coordinates(monkeypatch):
    import json
    sent = {}

    def fake_plan(net, origin, dest, walker):
        sent.update(origin=origin, dest=dest)
        return {"status": "ok", "routes": []}
    monkeypatch.setattr(main.planner, "plan", fake_plan)
    monkeypatch.setattr(main, "get_network", lambda: None)
    payload = json.dumps({"from_lat": 30.05, "from_lon": 31.23, "from_label": "a\u0000b", "to_station": 1}).encode()
    status, headers, body = call("/plan", method="POST", body=payload,
                                 headers={"content-type": "application/json", "origin": "https://masar-website-zeta.vercel.app"})
    assert status == 200 and '"ok"' in body
    assert sent["origin"] == {"lat": 30.05, "lon": 31.23, "label": "ab"} and sent["dest"] == {"station_id": 1}
    assert headers["access-control-allow-origin"] == "https://masar-website-zeta.vercel.app"


def test_post_plan_preflight_is_allowed():
    status, headers, _ = call("/plan", method="OPTIONS", headers={
        "origin": "https://masar-website-zeta.vercel.app", "access-control-request-method": "POST",
        "access-control-request-headers": "content-type"})
    assert status == 200 and "POST" in headers["access-control-allow-methods"]


def test_post_plan_bad_coordinates_are_a_400():
    status, _, _ = call("/plan", method="POST", body=b'{"from_lat": 99, "from_lon": 31, "to_station": 1}',
                        headers={"content-type": "application/json"})
    assert status == 400
