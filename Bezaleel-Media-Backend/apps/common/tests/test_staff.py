import pytest
from django.contrib.auth import get_user_model
from django.core import mail

from apps.common.activity import log
from apps.common.tests.factories import make_user

pytestmark = pytest.mark.django_db

USERS = "/api/v1/dashboard/users/"


def test_overview_one_call(editor_client, admin_client_api):
    r = editor_client.get("/api/v1/dashboard/overview/")
    assert r.status_code == 200
    assert {"counts", "enquiries", "review_queue", "media", "recent_activity"} <= r.data.keys()
    assert r.data["recent_activity"] == []  # Editors don't see the activity log
    log(admin_client_api.user, "updated", note="x")
    assert admin_client_api.get("/api/v1/dashboard/overview/").data["recent_activity"]


def test_admin_creates_staff_user_and_sends_link(
    admin_client_api, django_capture_on_commit_callbacks
):
    with django_capture_on_commit_callbacks(execute=True):
        r = admin_client_api.post(
            USERS, {"name": "Kofi", "email": "Kofi@Example.test", "role": "editor"}, format="json"
        )
    assert r.status_code == 201, r.data
    assert r.data["role"] == "editor" and r.data["email"] == "kofi@example.test"
    assert "reset-password" in mail.outbox[0].body


def test_change_role_and_deactivate(admin_client_api):
    user = make_user("Editor", email="ed@example.test")
    r = admin_client_api.patch(f"{USERS}{user.pk}/", {"role": "publisher"}, format="json")
    assert r.data["role"] == "publisher"
    r = admin_client_api.patch(f"{USERS}{user.pk}/", {"is_active": False}, format="json")
    assert r.status_code == 200 and r.data["is_active"] is False


def test_cannot_demote_self(admin_client_api):
    me = admin_client_api.user
    r = admin_client_api.patch(f"{USERS}{me.pk}/", {"role": "editor"}, format="json")
    assert r.status_code == 400
    assert "your own" in r.data["non_field_errors"][0]


def test_last_admin_guard(admin_client_api):
    other = make_user("Administrator", email="boss@example.test")
    # Another admin exists: demoting them is fine.
    assert (
        admin_client_api.patch(f"{USERS}{other.pk}/", {"role": "editor"}, format="json").status_code
        == 200
    )
    # Make `other` the only active administrator, then try to deactivate them.
    other.groups.clear()
    from django.contrib.auth.models import Group

    other.groups.add(Group.objects.get(name="Administrator"))
    get_user_model().objects.filter(pk=admin_client_api.user.pk).update(is_active=False)
    r = admin_client_api.patch(f"{USERS}{other.pk}/", {"is_active": False}, format="json")
    assert r.status_code == 400
    assert "at least one active administrator" in r.data["non_field_errors"][0]


def test_only_admins_manage_users(publisher_client):
    assert publisher_client.get(USERS).status_code == 403


def test_users_list_excludes_customers(admin_client_api):
    make_user("Customer", email="cust@example.test")
    emails = [u["email"] for u in admin_client_api.get(USERS).data["results"]]
    assert "cust@example.test" not in emails


def test_activity_admin_only_with_filters(admin_client_api, editor_client):
    log(admin_client_api.user, "published", label="Harvest")
    log(admin_client_api.user, "updated", label="Other")
    r = admin_client_api.get("/api/v1/dashboard/activity/", {"action": "published"})
    assert [a["object_label"] for a in r.data["results"]] == ["Harvest"]
    assert editor_client.get("/api/v1/dashboard/activity/").status_code == 403
