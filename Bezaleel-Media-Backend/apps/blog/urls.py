from rest_framework.routers import SimpleRouter

from . import dashboard, views

public = SimpleRouter()
public.register("posts", views.PostViewSet, basename="posts")
public_urlpatterns = public.urls

dash = SimpleRouter()
dash.register("posts", dashboard.PostDashboardViewSet, basename="dashboard-posts")
dashboard_urlpatterns = dash.urls
