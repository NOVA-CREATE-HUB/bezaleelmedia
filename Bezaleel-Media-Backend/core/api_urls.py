"""All /api/v1/ routes: public content, the staff dashboard and the customer portal."""

from django.urls import include, path

from apps.media_library.urls import dashboard_urlpatterns as media_dashboard

dashboard = [
    path("", include("apps.authentication.urls")),
    *media_dashboard,
]

urlpatterns = [
    path("dashboard/", include(dashboard)),
]
