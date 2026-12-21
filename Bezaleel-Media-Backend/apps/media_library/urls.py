from django.urls import path
from rest_framework.routers import SimpleRouter

from . import dashboard_views

router = SimpleRouter()
router.register("media", dashboard_views.MediaAssetViewSet, basename="dashboard-media")
router.register("collections", dashboard_views.CollectionViewSet, basename="dashboard-collections")
router.register("videos", dashboard_views.VideoViewSet, basename="dashboard-videos")

dashboard_urlpatterns = [
    path("media/upload-url/", dashboard_views.UploadUrlView.as_view(), name="dashboard-upload-url"),
    *router.urls,
]
