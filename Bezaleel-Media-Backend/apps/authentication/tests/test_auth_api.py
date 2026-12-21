import pytest
from django.contrib.auth.models import Group

from apps.common.models import ActivityLog
from apps.common.tests.factories import PASSWORD, make_user

LOGIN = "/api/v1/dashboard/auth/login/"
pytestmark = pytest.mark.django_db


def test_login_returns_tokens_and_role(api_client):
    make_user("Publisher", email="pub@example.test")
    res = api_client.post(LOGIN, {"email": "PUB@example.test", "password": PASSWORD})
    assert res.status_code == 200
    assert res.data["user"]["role"] == "publisher"
    assert res.data["user"]["permissions"]["can_publish"] is True
    assert res.data["access"] and res.data["refresh"]
    assert ActivityLog.objects.filter(action="logged_in").count() == 1


@pytest.mark.parametrize("email", ["ed@example.test", "nobody@example.test"])
def test_login_errors_are_identical(api_client, email):
    make_user("Editor", email="ed@example.test")
    res = api_client.post(LOGIN, {"email": email, "password": "wrong-password"})
    assert res.status_code == 400
    assert res.data == {"non_field_errors": ["Email or password is incorrect."]}


def test_customer_cannot_log_in_to_dashboard(api_client):
    make_user("Customer", email="cust@example.test")
    res = api_client.post(LOGIN, {"email": "cust@example.test", "password": PASSWORD})
    assert res.status_code == 403
    assert "dashboard access" in res.data["detail"]


def test_inactive_user_cannot_log_in(api_client):
    user = make_user("Editor", email="gone@example.test")
    user.is_active = False
    user.save()
    res = api_client.post(LOGIN, {"email": "gone@example.test", "password": PASSWORD})
    assert res.status_code == 400


def test_refresh_rotates_and_blacklists(api_client):
    make_user("Editor", email="ed@example.test")
    tokens = api_client.post(LOGIN, {"email": "ed@example.test", "password": PASSWORD}).data
    first = api_client.post("/api/v1/dashboard/auth/refresh/", {"refresh": tokens["refresh"]})
    assert first.status_code == 200 and first.data["refresh"] != tokens["refresh"]
    again = api_client.post("/api/v1/dashboard/auth/refresh/", {"refresh": tokens["refresh"]})
    assert again.status_code == 401


def test_logout_blacklists_refresh(api_client):
    make_user("Editor", email="ed@example.test")
    tokens = api_client.post(LOGIN, {"email": "ed@example.test", "password": PASSWORD}).data
    assert (
        api_client.post(
            "/api/v1/dashboard/auth/logout/", {"refresh": tokens["refresh"]}
        ).status_code
        == 204
    )
    res = api_client.post("/api/v1/dashboard/auth/refresh/", {"refresh": tokens["refresh"]})
    assert res.status_code == 401


def test_me_requires_login(api_client):
    assert api_client.get("/api/v1/dashboard/me/").status_code == 401


def test_me_rejects_customers(customer_client):
    res = customer_client.get("/api/v1/dashboard/me/")
    assert res.status_code == 403
    assert res.data["detail"] == "This area is for Bezaleel staff only."


def test_me_with_bearer_token(api_client):
    make_user("Administrator", email="admin@example.test")
    tokens = api_client.post(LOGIN, {"email": "admin@example.test", "password": PASSWORD}).data
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    res = api_client.get("/api/v1/dashboard/me/")
    assert res.status_code == 200
    assert res.data["permissions"]["can_manage_users"] is True


def test_editor_flags(editor_client):
    flags = editor_client.get("/api/v1/dashboard/me/").data["permissions"]
    assert not flags["can_publish"] and not flags["can_export"] and not flags["can_manage_users"]


def test_password_change(editor_client):
    url = "/api/v1/dashboard/me/password/"
    bad = editor_client.post(
        url, {"current_password": "nope", "new_password": "An0ther-strong-one"}
    )
    assert bad.status_code == 400 and "current_password" in bad.data
    weak = editor_client.post(url, {"current_password": PASSWORD, "new_password": "123"})
    assert weak.status_code == 400 and "new_password" in weak.data
    ok = editor_client.post(
        url, {"current_password": PASSWORD, "new_password": "An0ther-strong-one"}
    )
    assert ok.status_code == 204
    editor_client.user.refresh_from_db()
    assert editor_client.user.check_password("An0ther-strong-one")


def test_setup_roles_is_idempotent():
    from django.core.management import call_command

    call_command("setup_roles", verbosity=0)
    before = {g.name: set(g.permissions.values_list("id", flat=True)) for g in Group.objects.all()}
    call_command("setup_roles", verbosity=0)
    after = {g.name: set(g.permissions.values_list("id", flat=True)) for g in Group.objects.all()}
    assert before == after
    assert set(before) == {"Editor", "Publisher", "Administrator", "Customer"}
