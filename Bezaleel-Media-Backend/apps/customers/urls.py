from django.urls import path

from apps.authentication.views import LogoutView, RefreshView

from . import dashboard, views

account_urlpatterns = [
    path("register/", views.RegisterView.as_view(), name="account-register"),
    path("verify-email/", views.VerifyEmailView.as_view(), name="account-verify"),
    path("verify-email/resend/", views.ResendVerificationView.as_view(), name="account-resend"),
    path("password-reset/", views.PasswordResetView.as_view(), name="account-reset"),
    path(
        "password-reset/confirm/",
        views.PasswordResetConfirmView.as_view(),
        name="account-reset-confirm",
    ),
    path("auth/login/", views.CustomerLoginView.as_view(), name="account-login"),
    path("auth/refresh/", RefreshView.as_view(), name="account-refresh"),
    path("auth/logout/", LogoutView.as_view(), name="account-logout"),
    path("me/", views.MeView.as_view(), name="account-me"),
    path("me/password/", views.PasswordChangeView.as_view(), name="account-password"),
    path("bookings/", views.BookingListView.as_view(), name="account-bookings"),
    path("bookings/<str:reference>/", views.BookingDetailView.as_view(), name="account-booking"),
    path(
        "bookings/<str:reference>/messages/",
        views.BookingMessagesView.as_view(),
        name="account-booking-messages",
    ),
    path(
        "bookings/<str:reference>/quotes/<int:quote_id>/respond/",
        views.QuoteResponseView.as_view(),
        name="account-quote-respond",
    ),
    path(
        "bookings/<str:reference>/files/",
        views.BookingFilesView.as_view(),
        name="account-booking-files",
    ),
    path(
        "bookings/<str:reference>/files/<int:file_id>/",
        views.BookingFileDeleteView.as_view(),
        name="account-booking-file",
    ),
    path(
        "bookings/<str:reference>/review/",
        views.BookingReviewView.as_view(),
        name="account-booking-review",
    ),
]

dashboard_urlpatterns = [
    path("enquiries/<int:pk>/messages/", dashboard.EnquiryMessagesView.as_view()),
    path("enquiries/<int:pk>/quotes/", dashboard.EnquiryQuotesView.as_view()),
    path(
        "enquiries/<int:pk>/quotes/<int:quote_id>/withdraw/",
        dashboard.QuoteWithdrawView.as_view(),
    ),
    path("enquiries/<int:pk>/files/", dashboard.EnquiryFilesView.as_view()),
    path("customers/", dashboard.CustomerListView.as_view(), name="dashboard-customers"),
]
