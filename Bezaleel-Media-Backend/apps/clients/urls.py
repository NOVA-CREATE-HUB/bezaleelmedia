from django.urls import path
from rest_framework.routers import SimpleRouter

from . import dashboard, views

public_urlpatterns = [path("clients/", views.ClientsView.as_view(), name="clients")]

dash = SimpleRouter()
dash.register("clients", dashboard.ClientDashboardViewSet, basename="dashboard-clients")
dash.register(
    "testimonials", dashboard.TestimonialDashboardViewSet, basename="dashboard-testimonials"
)
dashboard_urlpatterns = dash.urls
