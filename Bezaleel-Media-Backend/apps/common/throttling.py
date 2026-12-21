"""Throttles keyed on the visitor's real IP.

The browser never calls Django: the frontend server does, so every request
arrives from its IP. The frontend forwards the visitor's IP in X-Client-IP
together with X-Frontend-Secret; the IP is trusted only when the secret matches.
"""

import hmac
import ipaddress

from django.conf import settings
from rest_framework.throttling import AnonRateThrottle, ScopedRateThrottle, SimpleRateThrottle


def forwarded_client_ip(request) -> str | None:
    """The visitor IP sent by the frontend server, or None when it can't be trusted."""
    secret = getattr(settings, "FRONTEND_SHARED_SECRET", "")
    sent = request.META.get("HTTP_X_FRONTEND_SECRET", "")
    ip = request.META.get("HTTP_X_CLIENT_IP", "").strip()
    if secret and sent and ip and hmac.compare_digest(sent.encode(), secret.encode()):
        try:
            return str(ipaddress.ip_address(ip))
        except ValueError:
            return None
    return None


def is_trusted_frontend(request) -> bool:
    secret = getattr(settings, "FRONTEND_SHARED_SECRET", "")
    sent = request.META.get("HTTP_X_FRONTEND_SECRET", "")
    return bool(secret and sent and hmac.compare_digest(sent.encode(), secret.encode()))


class ForwardedClientIPMixin:
    def get_ident(self, request):
        return forwarded_client_ip(request) or super().get_ident(request)


class ClientAnonRateThrottle(ForwardedClientIPMixin, AnonRateThrottle):
    pass


class ClientScopedRateThrottle(ForwardedClientIPMixin, ScopedRateThrottle):
    pass


class LoginRateThrottle(ForwardedClientIPMixin, SimpleRateThrottle):
    scope = "login"

    def get_cache_key(self, request, view):
        email = str(request.data.get("email", "")).lower()[:254]
        return self.cache_format % {
            "scope": self.scope,
            "ident": f"{self.get_ident(request)}:{email}",
        }
