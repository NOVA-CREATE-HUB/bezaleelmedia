from rest_framework.routers import SimpleRouter

from . import dashboard, views

public = SimpleRouter()
public.register("services", views.ServiceViewSet, basename="services")
public_urlpatterns = public.urls

dash = SimpleRouter()
dash.register("services", dashboard.ServiceDashboardViewSet, basename="dashboard-services")
dashboard_urlpatterns = dash.urls
