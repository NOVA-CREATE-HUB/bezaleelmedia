from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers


class ItemStatsSerializer(serializers.Serializer):
    days = serializers.IntegerField()
    views = serializers.IntegerField()
    visitors = serializers.IntegerField()
    impressions = serializers.IntegerField()
    clicks = serializers.IntegerField()
    click_through_rate = serializers.FloatField()
    enquiry_sessions = serializers.IntegerField()


@extend_schema_field(ItemStatsSerializer(allow_null=True))
class ItemStatsField(serializers.Field):
    """Last 30 days of views, click-through and enquiries for one item.

    Filled only on single-item responses (the editor), so lists stay fast.
    """

    def __init__(self, kind, **kwargs):
        self.kind = kind
        kwargs.update(source="*", read_only=True)
        super().__init__(**kwargs)

    def to_representation(self, obj):
        view = self.context.get("view")
        if getattr(view, "action", None) != "retrieve":
            return None
        from .queries import item_stats

        return item_stats(self.kind, obj.pk)
