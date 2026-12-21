"""All /api/v1/ routes: public content, the staff dashboard and the customer portal."""

from django.urls import include, path

dashboard = [
    path("", include("apps.authentication.urls")),
]

urlpatterns = [
    path("dashboard/", include(dashboard)),
]
