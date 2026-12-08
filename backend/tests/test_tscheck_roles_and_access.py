"""Criterion: Ketua creates custom role with per-menu perms, assigns to a new user,
new user's /auth/me reflects exact perms (sidebar is driven by this)."""
import uuid

import httpx

from .conftest import api_url


def _login(username, password):
    c = httpx.Client(base_url=api_url(), timeout=30.0)
    r = c.post("/auth/login", json={"username": username, "password": password})
    assert r.status_code == 200, r.text
    return c


def test_custom_role_create_assign_and_perms_enforced():
    admin = _login("admin", "admin123")
    try:
        suffix = uuid.uuid4().hex[:8]
        role_name = f"tscheck-role-{suffix}"
        perms = {
            "barang": 2,
            "sumbangan": 0,
            "inventaris": 0,
            "oma": 0,
            "pengurus": 0,
            "karyawan": 0,
            "laporan": 0,
        }
        r = admin.post("/roles", json={"name": role_name, "perms": perms})
        assert r.status_code == 200, r.text
        role = r.json()
        role_id = role["id"]
        assert role["perms"]["barang"] == 2

        username = f"tscheck_user_{suffix}"
        r = admin.post(
            "/users",
            json={
                "username": username,
                "password": "Tscheck123!",
                "full_name": "TS Check User",
                "role_id": role_id,
                "active": True,
            },
        )
        assert r.status_code == 200, r.text
        user_id = r.json()["id"]

        # new user logs in, perms reflect barang=2 only
        new_user = _login(username, "Tscheck123!")
        me = new_user.get("/auth/me")
        assert me.status_code == 200
        me_json = me.json()
        assert me_json["perms"]["barang"] == 2
        assert me_json["perms"]["sumbangan"] == 0
        assert me_json["perms"]["oma"] == 0

        # barang=2 (boleh mengisi) cannot delete/manage categories (level 3 required) ->
        # but can read items (level >=1 implied by module usage); sumbangan=0 blocks donations
        r2 = new_user.get("/donations")
        assert r2.status_code == 403, r2.text
        new_user.close()

        # cleanup: deactivate the created user (not admin), then delete role
        r3 = admin.put(
            f"/users/{user_id}",
            json={"full_name": "TS Check User", "role_id": role_id, "active": False},
        )
        assert r3.status_code == 200, r3.text
        r4 = admin.delete(f"/roles/{role_id}")
        # role now unused (user deactivated but still assigned) - API may still block if
        # user_count counts assigned regardless of active; accept either but role must not
        # silently vanish while in use incorrectly. We only assert no server error.
        assert r4.status_code in (200, 400), r4.text
    finally:
        admin.close()


def test_ketua_cannot_deactivate_self_and_role_in_use_protected():
    admin = _login("admin", "admin123")
    try:
        me = admin.get("/auth/me").json()
        r = admin.put(
            f"/users/{me['id']}",
            json={
                "full_name": me["full_name"],
                "role_id": me["role_id"],
                "active": False,
            },
        )
        assert r.status_code == 400, r.text
        assert "sendiri" in r.json()["detail"]

        r2 = admin.delete(f"/roles/{me['role_id']}")
        assert r2.status_code == 400, r2.text
        assert "Ketua" in r2.json()["detail"] or "dihapus" in r2.json()["detail"]
    finally:
        admin.close()
