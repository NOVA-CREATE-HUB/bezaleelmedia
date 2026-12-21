from django.urls import path

from . import views

urlpatterns = [
    path("auth/login/", views.LoginView.as_view(), name="dashboard-login"),
    path("auth/refresh/", views.RefreshView.as_view(), name="dashboard-refresh"),
    path("auth/logout/", views.LogoutView.as_view(), name="dashboard-logout"),
    path("me/", views.MeView.as_view(), name="dashboard-me"),
    path("me/password/", views.PasswordChangeView.as_view(), name="dashboard-password"),
]
