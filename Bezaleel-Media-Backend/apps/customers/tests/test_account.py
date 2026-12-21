import re

import pytest
from django.core import mail
from django.urls import reverse

from apps.common.tests.factories import PASSWORD, make_user
from apps.customers.models import CustomerProfile
from apps.customers.tokens import make_verification_token
from apps.enquiries.models import Enquiry

pytestmark = pytest.mark.django_db

NEW = {"name": "Ama Mensah", "email": "Ama@Example.test", "password": "Kente-story-2026!"}


def guest_enquiry(email="ama@example.test", **extra):
    return Enquiry.objects.create(
        kind="booking", name="Ama Mensah", email=email, description="Event coverage", **extra
    )


def test_register_creates_unverified_customer_and_sends_link(
    api_client, django_capture_on_commit_callbacks
):
    with django_capture_on_commit_callbacks(execute=True):
        r = api_client.post(reverse("account-register"), NEW, format="json")
    assert r.status_code == 201
    profile = CustomerProfile.objects.get(user__email="ama@example.test")
    assert not profile.is_verified
    assert profile.user.groups.filter(name="Customer").exists()
    assert "/account/verify?token=" in mail.outbox[0].body


def test_register_existing_email_does_not_reveal_it(api_client, django_capture_on_commit_callbacks):
    make_user("Customer", email="ama@example.test")
    with django_capture_on_commit_callbacks(execute=True):
        r = api_client.post(reverse("account-register"), NEW, format="json")
    assert r.status_code == 201
    assert "already have" in mail.outbox[0].subject


def test_register_rejects_weak_password(api_client):
    r = api_client.post(reverse("account-register"), {**NEW, "password": "12345678"}, format="json")
    assert r.status_code == 400
    assert "password" in r.data


def test_verify_links_guest_bookings(api_client):
    user = make_user("Customer", email="ama@example.test")
    old = guest_enquiry(email="AMA@example.test")
    other = guest_enquiry(email="someone@example.test")
    r = api_client.post(
        reverse("account-verify"), {"token": make_verification_token(user)}, format="json"
    )
    assert r.status_code == 200
    assert r.data["linked_bookings"] == 1
    old.refresh_from_db()
    other.refresh_from_db()
    assert old.customer == user and other.customer is None
    assert CustomerProfile.objects.get(user=user).is_verified


def test_verify_bad_token(api_client):
    r = api_client.post(reverse("account-verify"), {"token": "nope"}, format="json")
    assert r.status_code == 400
    assert "expired" in r.data["token"][0]


def test_customer_login_and_staff_refused(api_client):
    make_user("Customer", email="ama@example.test", name="Ama")
    r = api_client.post(
        reverse("account-login"), {"email": "ama@example.test", "password": PASSWORD}, format="json"
    )
    assert r.status_code == 200
    assert r.data["user"]["role"] == "customer"
    assert r.data["access"]
    make_user("Editor", email="ed@example.test")
    r = api_client.post(
        reverse("account-login"), {"email": "ed@example.test", "password": PASSWORD}, format="json"
    )
    assert r.status_code == 403


def test_customer_login_wrong_password(api_client):
    make_user("Customer", email="ama@example.test")
    r = api_client.post(
        reverse("account-login"), {"email": "ama@example.test", "password": "wrong"}, format="json"
    )
    assert r.status_code == 400
    assert r.data["non_field_errors"] == ["Email or password is incorrect."]


def test_password_reset_flow(api_client):
    make_user("Customer", email="ama@example.test")
    r = api_client.post(reverse("account-reset"), {"email": "ama@example.test"}, format="json")
    assert r.status_code == 200
    uid, token = re.search(r"uid=([^&]+)&token=(\S+)", mail.outbox[0].body).groups()
    r = api_client.post(
        reverse("account-reset-confirm"),
        {"uid": uid, "token": token, "new_password": "Fresh-light-2026!"},
        format="json",
    )
    assert r.status_code == 200
    r = api_client.post(
        reverse("account-login"),
        {"email": "ama@example.test", "password": "Fresh-light-2026!"},
        format="json",
    )
    assert r.status_code == 200


def test_password_reset_unknown_email_same_answer(api_client):
    r = api_client.post(reverse("account-reset"), {"email": "ghost@example.test"}, format="json")
    assert r.status_code == 200
    assert len(mail.outbox) == 0


def test_profile_edit(customer_client):
    r = customer_client.patch(
        reverse("account-me"), {"phone": "024 123 4567", "organisation": "Harvest Church"},
        format="json",
    )  # fmt: skip
    assert r.status_code == 200
    assert r.data["phone"] == "0241234567"
    assert r.data["organisation"] == "Harvest Church"


def test_staff_cannot_use_portal(editor_client):
    assert editor_client.get(reverse("account-me")).status_code == 403


def test_anonymous_cannot_use_portal(api_client):
    assert api_client.get(reverse("account-bookings")).status_code == 401


def test_delete_account_anonymises(customer_client):
    user = customer_client.user
    booking = guest_enquiry(email=user.email, customer=user, phone="0241234567")
    r = customer_client.delete(reverse("account-me"), {"password": "wrong"}, format="json")
    assert r.status_code == 400
    r = customer_client.delete(reverse("account-me"), {"password": PASSWORD}, format="json")
    assert r.status_code == 204
    user.refresh_from_db()
    booking.refresh_from_db()
    assert not user.is_active and user.email.endswith("@deleted.invalid")
    assert booking.name == "Deleted customer" and booking.phone == "" and booking.customer is None
