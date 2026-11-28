from fastapi.testclient import TestClient

from app.main import app


def _group(client, name="Goa Trip"):
    r = client.post("/api/groups", json={"name": name})
    assert r.status_code == 201, r.text
    return r.json()


def _join(client, group):
    r = client.post(f"/api/invites/{group['invite_code']}/join")
    assert r.status_code == 200, r.text
    return r.json()


class TestAuth:
    def test_signup_login_logout_me(self, make_user):
        client, user = make_user("Riya")
        assert client.get("/api/auth/me").json()["id"] == user["id"]

        assert client.post("/api/auth/logout").status_code == 204
        assert client.get("/api/auth/me").status_code == 401

        r = client.post("/api/auth/login", json={"email": user["email"].upper(), "password": "correct-horse-9"})
        assert r.status_code == 200
        assert client.get("/api/auth/me").status_code == 200

    def test_session_cookie_is_httponly(self):
        r = TestClient(app).post(
            "/api/auth/signup", json={"email": "c@example.com", "name": "C", "password": "correct-horse-9"}
        )
        cookie = r.headers["set-cookie"].lower()
        assert "httponly" in cookie and "samesite=lax" in cookie
        assert "password" not in r.text

    def test_duplicate_email_and_bad_login(self, make_user):
        client, user = make_user("Riya")
        dup = TestClient(app).post(
            "/api/auth/signup", json={"email": user["email"], "name": "X", "password": "another-pass-1"}
        )
        assert dup.status_code == 409
        bad = TestClient(app).post("/api/auth/login", json={"email": user["email"], "password": "wrong-pass"})
        unknown = TestClient(app).post("/api/auth/login", json={"email": "nobody@example.com", "password": "wrong"})
        assert bad.status_code == unknown.status_code == 401
        assert bad.json() == unknown.json()  # same message: don't reveal which emails exist

    def test_short_password_rejected(self):
        r = TestClient(app).post("/api/auth/signup", json={"email": "s@example.com", "name": "S", "password": "short"})
        assert r.status_code == 422

    def test_tampered_token_rejected(self):
        client = TestClient(app)
        client.cookies.set("sp_session", "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.forged")
        assert client.get("/api/auth/me").status_code == 401

    def test_login_rate_limited(self):
        client = TestClient(app)
        codes = [
            client.post("/api/auth/login", json={"email": "x@example.com", "password": "nope"}).status_code
            for _ in range(11)
        ]
        assert codes[:10] == [401] * 10 and codes[10] == 429

    def test_upi_id_validated(self, make_user):
        client, _ = make_user("Riya")
        assert client.patch("/api/auth/me", json={"upi_id": "nonsense"}).status_code == 422
        assert client.patch("/api/auth/me", json={"upi_id": "riya@okaxis"}).json()["upi_id"] == "riya@okaxis"
        assert client.patch("/api/auth/me", json={"upi_id": ""}).json()["upi_id"] is None


class TestGroupsAndAccess:
    def test_create_invite_join(self, make_user):
        riya, _ = make_user("Riya")
        arjun, arjun_user = make_user("Arjun")
        group = _group(riya)

        preview = arjun.get(f"/api/invites/{group['invite_code']}").json()
        assert preview["group_name"] == "Goa Trip" and preview["already_member"] is False

        detail = _join(arjun, group)
        assert [m["name"] for m in detail["members"]] == ["Riya", "Arjun"]
        # Joining twice is harmless.
        assert len(_join(arjun, group)["members"]) == 2
        assert [g["name"] for g in arjun.get("/api/groups").json()] == ["Goa Trip"]

    def test_members_cannot_see_each_others_email(self, make_user):
        riya, _ = make_user("Riya")
        group = _group(riya)
        assert "email" not in riya.get(f"/api/groups/{group['id']}").json()["members"][0]

    def test_outsiders_get_404_everywhere(self, make_user):
        riya, riya_user = make_user("Riya")
        outsider, _ = make_user("Mallory")
        gid = _group(riya)["id"]
        for path in ("", "/expenses", "/balances", "/activity"):
            assert outsider.get(f"/api/groups/{gid}{path}").status_code == 404
        r = outsider.post(
            f"/api/groups/{gid}/expenses",
            json={"description": "x", "amount_paise": 100, "paid_by": riya_user["id"], "participants": [riya_user["id"]]},
        )
        assert r.status_code == 404

    def test_unauthenticated_requests_rejected(self):
        client = TestClient(app)
        assert client.get("/api/groups").status_code == 401
        assert client.post("/api/groups", json={"name": "x"}).status_code == 401

    def test_bad_invite_code(self, make_user):
        client, _ = make_user("Riya")
        assert client.post("/api/invites/does-not-exist/join").status_code == 404


class TestExpensesAndSettleUp:
    def _goa(self, make_user):
        riya, r = make_user("Riya", upi_id="riya@okaxis")
        arjun, a = make_user("Arjun")
        meena, m = make_user("Meena")
        karthik, k = make_user("Karthik")
        group = _group(riya)
        for c in (arjun, meena, karthik):
            _join(c, group)
        gid = group["id"]
        everyone = [r["id"], a["id"], m["id"], k["id"]]
        for client, payer, desc, amount, parts in [
            (riya, r, "Hotel", 800_000, everyone),
            (arjun, a, "Dinner", 240_000, everyone),
            (meena, m, "Cab", 120_000, [m["id"], k["id"]]),
        ]:
            resp = client.post(
                f"/api/groups/{gid}/expenses",
                json={"description": desc, "amount_paise": amount, "paid_by": payer["id"], "participants": parts},
            )
            assert resp.status_code == 201, resp.text
        return gid, (riya, r), (arjun, a), (meena, m), (karthik, k)

    def test_full_flow(self, make_user):
        gid, (riya, r), (arjun, a), (meena, m), (karthik, k) = self._goa(make_user)

        data = riya.get(f"/api/groups/{gid}/balances").json()
        assert {b["user_id"]: b["net_paise"] for b in data["balances"]} == {
            r["id"]: 540_000, a["id"]: -20_000, m["id"]: -200_000, k["id"]: -320_000,
        }
        first = data["suggestions"][0]
        assert (first["from_user_id"], first["to_user_id"], first["amount_paise"]) == (k["id"], r["id"], 320_000)
        assert first["upi_link"].startswith("upi://pay?pa=riya%40okaxis&pn=Riya&am=3200.00&cu=INR")
        assert len(data["suggestions"]) == 3

        # Karthik pays; it counts immediately as pending.
        s = karthik.post(f"/api/groups/{gid}/settlements", json={"to_user_id": r["id"], "amount_paise": 320_000})
        assert s.status_code == 201 and s.json()["status"] == "pending"
        sid = s.json()["id"]
        data = riya.get(f"/api/groups/{gid}/balances").json()
        assert len(data["suggestions"]) == 2 and data["pending"][0]["id"] == sid

        # Only the receiver can confirm.
        assert karthik.post(f"/api/settlements/{sid}/confirm").status_code == 403
        assert riya.post(f"/api/settlements/{sid}/confirm").json()["status"] == "confirmed"
        assert riya.post(f"/api/settlements/{sid}/confirm").status_code == 409
        assert riya.get(f"/api/groups/{gid}/balances").json()["pending"] == []

        activity = [x["message"] for x in riya.get(f"/api/groups/{gid}/activity").json()]
        assert activity[0] == "Riya confirmed the ₹3,200.00 payment from Karthik"
        assert "Riya added “Hotel” (₹8,000.00)" in activity

    def test_rejected_payment_stops_counting(self, make_user):
        gid, (riya, r), _, _, (karthik, k) = self._goa(make_user)
        sid = karthik.post(
            f"/api/groups/{gid}/settlements", json={"to_user_id": r["id"], "amount_paise": 320_000}
        ).json()["id"]
        assert riya.post(f"/api/settlements/{sid}/reject").json()["status"] == "rejected"
        balances = {b["user_id"]: b["net_paise"] for b in riya.get(f"/api/groups/{gid}/balances").json()["balances"]}
        assert balances[k["id"]] == -320_000

    def test_payer_can_cancel_pending(self, make_user):
        gid, (riya, r), _, _, (karthik, _) = self._goa(make_user)
        sid = karthik.post(
            f"/api/groups/{gid}/settlements", json={"to_user_id": r["id"], "amount_paise": 100}
        ).json()["id"]
        assert riya.post(f"/api/settlements/{sid}/cancel").status_code == 403
        assert karthik.post(f"/api/settlements/{sid}/cancel").json()["status"] == "cancelled"

    def test_cannot_pay_self_or_outsider(self, make_user):
        gid, (riya, r), *_ = self._goa(make_user)
        _, outsider = make_user("Mallory")
        assert riya.post(f"/api/groups/{gid}/settlements", json={"to_user_id": r["id"], "amount_paise": 1}).status_code == 422
        assert riya.post(
            f"/api/groups/{gid}/settlements", json={"to_user_id": outsider["id"], "amount_paise": 1}
        ).status_code == 422

    def test_expense_validation(self, make_user):
        gid, (riya, r), (arjun, a), *_ = self._goa(make_user)
        _, outsider = make_user("Mallory")
        base = {"description": "Snacks", "amount_paise": 1000, "paid_by": r["id"]}
        assert riya.post(f"/api/groups/{gid}/expenses", json={**base, "participants": [outsider["id"]]}).status_code == 422
        assert riya.post(f"/api/groups/{gid}/expenses", json={**base, "participants": []}).status_code == 422
        bad_exact = {**base, "split_type": "exact", "participants": [r["id"], a["id"]],
                     "values": {str(r["id"]): 100, str(a["id"]): 100}}
        resp = riya.post(f"/api/groups/{gid}/expenses", json=bad_exact)
        assert resp.status_code == 422 and "add up" in resp.json()["detail"]
        assert riya.post(f"/api/groups/{gid}/expenses", json={**base, "amount_paise": -5, "participants": [r["id"]]}).status_code == 422

    def test_percent_split_via_api(self, make_user):
        gid, (riya, r), (arjun, a), *_ = self._goa(make_user)
        resp = riya.post(
            f"/api/groups/{gid}/expenses",
            json={"description": "Fuel", "amount_paise": 99_999, "paid_by": r["id"], "split_type": "percent",
                  "participants": [r["id"], a["id"]], "values": {str(r["id"]): 3333, str(a["id"]): 6667}},
        )
        assert resp.status_code == 201
        assert sum(s["share_paise"] for s in resp.json()["splits"]) == 99_999

    def test_delete_expense_permissions(self, make_user):
        gid, (riya, r), (arjun, a), (meena, _), _ = self._goa(make_user)
        hotel = next(e for e in riya.get(f"/api/groups/{gid}/expenses").json() if e["description"] == "Hotel")
        assert meena.delete(f"/api/groups/{gid}/expenses/{hotel['id']}").status_code == 403
        assert riya.delete(f"/api/groups/{gid}/expenses/{hotel['id']}").status_code == 204
        assert riya.delete(f"/api/groups/{gid}/expenses/{hotel['id']}").status_code == 404
        names = [e["description"] for e in riya.get(f"/api/groups/{gid}/expenses").json()]
        assert "Hotel" not in names
        balances = {b["user_id"]: b["net_paise"] for b in riya.get(f"/api/groups/{gid}/balances").json()["balances"]}
        assert balances[r["id"]] == -60_000  # owes their dinner share only
        assert sum(balances.values()) == 0
