import pytest
from rest_framework.test import APIClient

from apps.common.tests.factories import make_user


@pytest.fixture
def api_client():
    return APIClient()


def _client_for(role):
    user = make_user(role)
    client = APIClient()
    client.force_authenticate(user)
    client.user = user
    return client


@pytest.fixture
def editor_client(db):
    return _client_for("Editor")


@pytest.fixture
def publisher_client(db):
    return _client_for("Publisher")


@pytest.fixture
def admin_client_api(db):
    return _client_for("Administrator")


@pytest.fixture
def customer_client(db):
    return _client_for("Customer")


@pytest.fixture(autouse=True)
def _clear_cache():
    from django.core.cache import cache

    cache.clear()
    yield
    cache.clear()


@pytest.fixture(autouse=True)
def _media_root(settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path / "media"
