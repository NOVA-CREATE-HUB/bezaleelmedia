"""All /api/v1/ routes: public content, the staff dashboard and the customer portal."""

from django.urls import include, path

from apps.analytics import urls as analytics
from apps.blog import urls as blog
from apps.clients import urls as clients
from apps.common import urls as common
from apps.common.preview import PreviewView
from apps.customers import urls as customers
from apps.enquiries import urls as enquiries
from apps.media_library.urls import dashboard_urlpatterns as media_dashboard
from apps.pages import urls as pages
from apps.portfolio import urls as portfolio
from apps.services import urls as services

public = [
    *common.public_urlpatterns,
    *pages.public_urlpatterns,
    *services.public_urlpatterns,
    *blog.public_urlpatterns,
    *portfolio.public_urlpatterns,
    *clients.public_urlpatterns,
    *enquiries.public_urlpatterns,
    *analytics.urlpatterns,
    path("preview/", PreviewView.as_view(), name="preview"),
]

dashboard = [
    path("", include("apps.authentication.urls")),
    *common.dashboard_urlpatterns,
    *media_dashboard,
    *pages.dashboard_urlpatterns,
    *services.dashboard_urlpatterns,
    *blog.dashboard_urlpatterns,
    *portfolio.dashboard_urlpatterns,
    *clients.dashboard_urlpatterns,
    *customers.dashboard_urlpatterns,
    *analytics.dashboard_urlpatterns,
    *enquiries.dashboard_urlpatterns,
]

urlpatterns = [
    *public,
    path("dashboard/", include(dashboard)),
    path("account/", include(customers.account_urlpatterns)),
]
