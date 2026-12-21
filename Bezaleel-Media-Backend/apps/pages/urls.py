from django.urls import path
from rest_framework.routers import SimpleRouter

from . import dashboard, views

public_urlpatterns = [path("pages/", views.PageView.as_view(), name="pages")]

dash = SimpleRouter()
dash.register("pages", dashboard.PageDashboardViewSet, basename="dashboard-pages")
dashboard_urlpatterns = dash.urls
