from tests.conftest import bearer, make_token


def test_dashboard_requires_auth(client):
    assert client.get("/api/v1/dashboard/summary").status_code == 401


def test_employee_without_permission_is_forbidden(client):
    r = client.get("/api/v1/dashboard/summary", headers=bearer(make_token(["employee"])))
    assert r.status_code == 403
    assert r.json()["error"]["code"] == "forbidden"


def test_ceo_sees_every_branch_and_demo_label(client):
    body = client.get("/api/v1/dashboard/summary", headers=bearer(make_token(["ceo"]))).json()
    assert body["data_source"] == "demo"
    assert "Demo data" in body["data_notice"]
    assert body["scope"]["company_wide"] is True
    assert len(body["branches"]) == 5
    assert len(body["approvals"]) == 4
    assert body["briefing"]
    assert body["ai_cost"]["month_to_date_inr"] > 0


def test_branch_manager_only_sees_own_branch(client):
    token = make_token(["branch_manager"], ["demo-branch-02"])
    body = client.get("/api/v1/dashboard/summary", headers=bearer(token)).json()
    assert body["scope"] == {"company_wide": False, "branch_ids": ["demo-branch-02"]}
    assert [b["id"] for b in body["branches"]] == ["demo-branch-02"]
    assert {a["branch_id"] for a in body["approvals"]} == {"demo-branch-02"}
    assert all(r["branch_id"] == "demo-branch-02" for r in body["risks"])
    # Company wide insight and AI spend are not exposed to a single branch.
    assert body["briefing"] == []
    assert body["ai_cost"]["daily"] == []
    kpis = {k["key"]: k["value"] for k in body["kpis"]}
    assert kpis["pending_approvals"] == "1"


def test_branch_manager_cannot_widen_scope_with_query_params(client):
    token = make_token(["branch_manager"], ["demo-branch-02"])
    r = client.get("/api/v1/dashboard/summary?branch_id=demo-branch-01", headers=bearer(token))
    assert [b["id"] for b in r.json()["branches"]] == ["demo-branch-02"]


def test_manager_with_no_branch_sees_nothing(client):
    body = client.get(
        "/api/v1/dashboard/summary", headers=bearer(make_token(["department_manager"]))
    ).json()
    assert body["branches"] == [] and body["approvals"] == [] and body["risks"] == []


def test_kill_switch_is_reported(client_factory):
    c = client_factory(ai_kill_switch=True)
    token = make_token(["ceo"])
    assert (
        c.get("/api/v1/dashboard/summary", headers=bearer(token)).json()["ai_execution_enabled"]
        is False
    )
    status = c.get("/api/v1/system/ai-status", headers=bearer(token)).json()
    assert status["ai_execution_enabled"] is False
