from django.urls import path

from . import views

urlpatterns = [
    path("analytics/events/", views.EventCollectView.as_view(), name="analytics-events"),
]

dashboard_urlpatterns = [
    path("analytics/overview/", views.OverviewView.as_view(), name="analytics-overview"),
    path("analytics/acquisition/", views.AcquisitionView.as_view(), name="analytics-acquisition"),
    path("analytics/content/", views.ContentView.as_view(), name="analytics-content"),
    path("analytics/funnel/", views.FunnelView.as_view(), name="analytics-funnel"),
    path("analytics/engagement/", views.EngagementView.as_view(), name="analytics-engagement"),
    path("analytics/enquiries/", views.EnquiryStatsView.as_view(), name="analytics-enquiries"),
    path("analytics/customers/", views.CustomerStatsView.as_view(), name="analytics-customers"),
    path("analytics/insights/", views.InsightsView.as_view(), name="analytics-insights"),
    path("analytics/realtime/", views.RealtimeView.as_view(), name="analytics-realtime"),
    path("analytics/export/", views.ExportView.as_view(), name="analytics-export"),
]
