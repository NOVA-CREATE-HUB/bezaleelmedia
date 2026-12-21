from django.urls import path

from . import site_views

public_urlpatterns = [
    path("site/", site_views.SiteView.as_view(), name="site"),
    path("home/", site_views.HomeView.as_view(), name="home"),
]

dashboard_urlpatterns = [
    path("settings/", site_views.SettingsView.as_view(), name="dashboard-settings"),
    path("home/", site_views.HomeEditView.as_view(), name="dashboard-home"),
    path(
        "home/preview-link/",
        site_views.HomePreviewLinkView.as_view(),
        name="dashboard-home-preview",
    ),
    path("menus/", site_views.MenuListView.as_view(), name="dashboard-menus"),
    path("menus/<str:location>/", site_views.MenuEditView.as_view(), name="dashboard-menu"),
]
