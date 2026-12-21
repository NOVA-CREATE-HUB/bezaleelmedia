import pytest
from django.contrib.auth.models import AnonymousUser
from rest_framework.test import APIRequestFactory

from apps.common.throttling import ClientScopedRateThrottle, LoginRateThrottle, forwarded_client_ip

factory = APIRequestFactory()


def _request(ip=None, secret=None, remote="10.0.0.1"):
    headers = {"REMOTE_ADDR": remote}
    if ip:
        headers["HTTP_X_CLIENT_IP"] = ip
    if secret:
        headers["HTTP_X_FRONTEND_SECRET"] = secret
    request = factory.post("/", **headers)
    request.user = AnonymousUser()
    return request


def test_ip_trusted_only_with_secret(settings):
    settings.FRONTEND_SHARED_SECRET = "s3cret"
    assert forwarded_client_ip(_request("41.66.1.2", "s3cret")) == "41.66.1.2"
    assert forwarded_client_ip(_request("41.66.1.2", "wrong")) is None
    assert forwarded_client_ip(_request("not-an-ip", "s3cret")) is None


class _View:
    throttle_scope = "enquiries"


@pytest.mark.django_db
def test_two_visitors_get_separate_buckets(settings, monkeypatch):
    settings.FRONTEND_SHARED_SECRET = "s3cret"
    monkeypatch.setattr(ClientScopedRateThrottle, "THROTTLE_RATES", {"enquiries": "1/hour"})
    first = ClientScopedRateThrottle()
    assert first.allow_request(_request("41.66.1.2", "s3cret"), _View())
    assert not ClientScopedRateThrottle().allow_request(_request("41.66.1.2", "s3cret"), _View())
    assert ClientScopedRateThrottle().allow_request(_request("41.66.9.9", "s3cret"), _View())


@pytest.mark.django_db
def test_login_throttle_keys_on_email(monkeypatch):
    monkeypatch.setattr(LoginRateThrottle, "THROTTLE_RATES", {"login": "1/min"})

    def req(email):
        r = _request()
        r.data = {"email": email}
        return r

    assert LoginRateThrottle().allow_request(req("a@x.test"), None)
    assert not LoginRateThrottle().allow_request(req("a@x.test"), None)
    assert LoginRateThrottle().allow_request(req("b@x.test"), None)
