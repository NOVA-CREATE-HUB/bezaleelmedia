"""Turning request headers into anonymous, coarse descriptions of a visit."""

import hashlib
import re
import secrets
from urllib.parse import urlsplit

from django.utils import timezone

from .models import Channel, DailySalt, Device

BOT = re.compile(
    r"bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|"
    r"embedly|curl|wget|python-requests|httpx|axios|go-http|java/|playwright|phantom",
    re.I,
)
SEARCH = ("google.", "bing.", "duckduckgo.", "yahoo.", "yandex.", "ecosia.", "baidu.")
SOCIAL = {
    "facebook.com": "facebook",
    "fb.me": "facebook",
    "instagram.com": "instagram",
    "t.co": "x",
    "twitter.com": "x",
    "x.com": "x",
    "linkedin.com": "linkedin",
    "lnkd.in": "linkedin",
    "tiktok.com": "tiktok",
    "youtube.com": "youtube",
    "youtu.be": "youtube",
    "whatsapp.com": "whatsapp",
    "wa.me": "whatsapp",
    "snapchat.com": "snapchat",
    "pinterest.com": "pinterest",
    "vimeo.com": "vimeo",
}
SOCIAL_NAMES = set(SOCIAL.values())
EMAIL_HINTS = ("mail.", "outlook.", "email", "newsletter")
PAID_MEDIUMS = {"cpc", "ppc", "paid", "paidsocial", "paid_social", "ads", "display", "cpm"}


def todays_salt() -> str:
    today = timezone.localdate()
    salt = DailySalt.objects.filter(date=today).values_list("salt", flat=True).first()
    if salt:
        return salt
    obj, _ = DailySalt.objects.get_or_create(date=today, defaults={"salt": secrets.token_hex(32)})
    return obj.salt


def visitor_hash(ip: str, user_agent: str) -> str:
    raw = f"{todays_salt()}|{ip}|{user_agent}".encode()
    return hashlib.sha256(raw).hexdigest()[:32]


def is_bot(user_agent: str) -> bool:
    return not user_agent or bool(BOT.search(user_agent))


def device_of(user_agent: str) -> str:
    ua = user_agent or ""
    if re.search(r"iPad|Tablet|PlayBook|Silk|Android(?!.*Mobile)", ua):
        return Device.TABLET
    if re.search(r"Mobi|iPhone|iPod|Android|Opera Mini|IEMobile", ua):
        return Device.MOBILE
    return Device.DESKTOP


def browser_of(user_agent: str) -> str:
    ua = user_agent or ""
    for pattern, name in (
        (r"Edg/", "Edge"),
        (r"OPR/|Opera", "Opera"),
        (r"SamsungBrowser", "Samsung Internet"),
        (r"Firefox/|FxiOS", "Firefox"),
        (r"Chrome/|CriOS", "Chrome"),
        (r"Safari/", "Safari"),
    ):
        if re.search(pattern, ua):
            return name
    return "Other"


def domain_of(url: str) -> str:
    if not url:
        return ""
    host = urlsplit(url if "//" in url else f"//{url}").hostname or ""
    host = host.lower()
    return host[4:] if host.startswith("www.") else host


def classify(referrer: str, utm_source: str, utm_medium: str, own_domain: str = "") -> tuple:
    """(channel, source) from the referrer and UTM tags."""
    domain = domain_of(referrer)
    if own_domain and domain.endswith(own_domain):
        domain = ""
    source = (utm_source or "").strip().lower()[:60]
    medium = (utm_medium or "").strip().lower()
    if medium in PAID_MEDIUMS:
        return Channel.PAID, source or domain or "paid"
    if medium == "email" or source in ("email", "newsletter"):
        return Channel.EMAIL, source or "email"
    if medium == "social" or source in SOCIAL_NAMES:
        return Channel.SOCIAL, source or social_name(domain) or domain
    if social_name(domain):
        return Channel.SOCIAL, social_name(domain)
    if any(domain.startswith(s) or f".{s}" in f".{domain}" for s in SEARCH):
        return Channel.SEARCH, domain.split(".")[0] if domain else "search"
    if any(h in domain for h in EMAIL_HINTS):
        return Channel.EMAIL, domain
    if source:
        return Channel.REFERRAL, source
    if domain:
        return Channel.REFERRAL, domain[:60]
    return Channel.DIRECT, "direct"


def social_name(domain: str) -> str:
    for host, name in SOCIAL.items():
        if domain == host or domain.endswith(f".{host}"):
            return name
    return ""
