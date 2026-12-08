"""Criterion: Admin Donasi can record a donation; /api/reports/masuk returns 403 for this
user (barang=0, laporan only exposes sumbangan report per spec deviation note)."""
import uuid

import httpx

from .conftest import api_url


def _login(username, password):
    c = httpx.Client(base_url=api_url(), timeout=30.0)
    r = c.post("/auth/login", json={"username": username, "password": password})
    assert r.status_code == 200, r.text
    return c


def test_admin_donasi_can_record_donation_and_blocked_from_masuk_report():
    c = _login("admin_donasi", "donasi123")
    try:
        me = c.get("/auth/me").json()
        assert me["perms"]["sumbangan"] == 3
        assert me["perms"]["barang"] == 0

        suffix = uuid.uuid4().hex[:8]
        r = c.post(
            "/donations",
            json={
                "donor_name": f"tscheck-donor-{suffix}",
                "amount": 123456,
                "date": "2026-12-08",
                "note": "tscheck automated donation",
            },
        )
        assert r.status_code == 200, r.text
        donation = r.json()
        assert donation["donor_name"] == f"tscheck-donor-{suffix}"
        assert donation["amount"] == 123456

        r_report = c.get("/reports/masuk")
        assert r_report.status_code == 403, r_report.text

        # cleanup own created row
        r_del = c.delete(f"/donations/{donation['id']}")
        assert r_del.status_code == 200, r_del.text
    finally:
        c.close()
