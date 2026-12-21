from django.urls import path
from rest_framework.routers import SimpleRouter

from . import dashboard, views

public_urlpatterns = [
    path("enquiries/", views.EnquiryCreateView.as_view(), name="enquiries"),
    path("enquiries/options/", views.EnquiryOptionsView.as_view(), name="enquiry-options"),
]

dash = SimpleRouter()
dash.register("enquiries", dashboard.EnquiryViewSet, basename="dashboard-enquiries")
dash.register("budget-bands", dashboard.BudgetRangeSetViewSet, basename="dashboard-budget-bands")
dashboard_urlpatterns = dash.urls
