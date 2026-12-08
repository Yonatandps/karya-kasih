"""Criterion: Admin Data Oma & Karyawan (admin_oma) only has oma/pengurus/karyawan access;
/api/items and /api/donations must return 403 for this role."""
import httpx

from .conftest import api_url


def _login(username, password):
    c = httpx.Client(base_url=api_url(), timeout=30.0)
    r = c.post("/auth/login", json={"username": username, "password": password})
    assert r.status_code == 200, r.text
    return c


def test_admin_oma_blocked_from_barang_and_sumbangan_apis():
    c = _login("admin_oma", "oma123")
    try:
        me = c.get("/auth/me").json()
        assert me["perms"]["barang"] == 0
        assert me["perms"]["sumbangan"] == 0
        assert me["perms"]["oma"] == 3

        r_items = c.get("/items")
        assert r_items.status_code == 403, r_items.text

        r_don = c.get("/donations")
        assert r_don.status_code == 403, r_don.text

        # oma access should work (level 3)
        r_oma = c.get("/people/oma")
        assert r_oma.status_code == 200, r_oma.text
    finally:
        c.close()
