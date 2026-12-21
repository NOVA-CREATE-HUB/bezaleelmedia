"""All /api/v1/ routes: public content, the staff dashboard and the customer portal."""

from django.urls import include, path

from apps.clients import urls as clients
from apps.common.preview import PreviewView
from apps.media_library.urls import dashboard_urlpatterns as media_dashboard
from apps.portfolio import urls as portfolio
from apps.services import urls as services

public = [
    *services.public_urlpatterns,
    *portfolio.public_urlpatterns,
    *clients.public_urlpatterns,
    path("preview/", PreviewView.as_view(), name="preview"),
]

dashboard = [
    path("", include("apps.authentication.urls")),
    *media_dashboard,
    *services.dashboard_urlpatterns,
    *portfolio.dashboard_urlpatterns,
    *clients.dashboard_urlpatterns,
]

urlpatterns = [
    *public,
    path("dashboard/", include(dashboard)),
]
