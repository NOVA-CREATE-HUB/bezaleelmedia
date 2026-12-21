from django.urls import path
from rest_framework.routers import SimpleRouter

from . import dashboard, views

public = SimpleRouter()
public.register("projects", views.ProjectViewSet, basename="projects")
public_urlpatterns = [
    path("showreel/", views.ShowreelView.as_view(), name="showreel"),
    *public.urls,
]

dash = SimpleRouter()
dash.register("projects", dashboard.ProjectDashboardViewSet, basename="dashboard-projects")
dashboard_urlpatterns = dash.urls
