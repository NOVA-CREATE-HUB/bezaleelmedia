"""Analytics collection (frontend server only) and the dashboard insight views."""

import csv
import hashlib
import io
import json
from datetime import timedelta

from django.core.cache import cache
from django.core.serializers.json import DjangoJSONEncoder
from django.http import HttpResponse
from django.utils import timezone
from django.utils.dateparse import parse_date
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common import roles
from apps.common.activity import log
from apps.common.permissions import IsStaffMember, staff
from apps.common.throttling import ClientScopedRateThrottle, is_trusted_frontend

from . import collect, insights, queries
from .models import Channel, Device
from .queries import Range

CACHE_SECONDS = 300


class EventInSerializer(serializers.Serializer):
    type = serializers.ChoiceField(choices=sorted(collect.ACCEPTED))
    path = serializers.CharField(required=False)
    occurred_at = serializers.DateTimeField(required=False)
    referrer = serializers.CharField(required=False)
    utm_source = serializers.CharField(required=False)
    utm_medium = serializers.CharField(required=False)
    utm_campaign = serializers.CharField(required=False)
    content_type = serializers.ChoiceField(choices=sorted(collect.CONTENT_TYPES), required=False)
    object_id = serializers.IntegerField(required=False)
    value = serializers.DictField(required=False)


class EventBatchSerializer(serializers.Serializer):
    events = EventInSerializer(many=True, max_length=collect.MAX_BATCH)


class EventResultSerializer(serializers.Serializer):
    accepted = serializers.IntegerField()
    dropped = serializers.IntegerField()


@extend_schema(
    tags=["analytics collection"],
    request=EventBatchSerializer,
    responses={202: EventResultSerializer},
    parameters=[
        OpenApiParameter("X-Frontend-Secret", str, OpenApiParameter.HEADER, required=True),
        OpenApiParameter("X-Client-IP", str, OpenApiParameter.HEADER, required=True),
        OpenApiParameter("X-Client-UA", str, OpenApiParameter.HEADER, required=True),
        OpenApiParameter("X-Client-Country", str, OpenApiParameter.HEADER),
        OpenApiParameter("X-Client-DNT", str, OpenApiParameter.HEADER, description="1 drops all"),
        OpenApiParameter("X-Client-Staff", str, OpenApiParameter.HEADER, description="1 drops all"),
        OpenApiParameter("X-Preview", str, OpenApiParameter.HEADER, description="1 drops all"),
    ],
)
class EventCollectView(APIView):
    """Batches of up to 25 events from the frontend server. Invalid events are dropped
    quietly; the answer is always 202 so tracking can never break a page."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ClientScopedRateThrottle]
    throttle_scope = "events"

    def post(self, request):
        if not is_trusted_frontend(request):
            raise PermissionDenied("Events are only accepted from the website's server.")
        raw = request.data.get("events") if isinstance(request.data, dict) else None
        if not isinstance(raw, list):
            raise ValidationError({"events": ["Send a list of events."]})
        visit = collect.visit_from_request(request)
        if visit is None:
            return Response({"accepted": 0, "dropped": len(raw)}, status=202)
        accepted, dropped = collect.record(visit, raw)
        return Response({"accepted": accepted, "dropped": dropped}, status=202)


# Dashboard -------------------------------------------------------------------------

RANGE_PARAMS = [
    OpenApiParameter("from", OpenApiTypes.DATE, description="Default: 29 days before `to`"),
    OpenApiParameter("to", OpenApiTypes.DATE, description="Default: today"),
    OpenApiParameter(
        "compare", bool, description="Compare with the previous period (default true)"
    ),
    OpenApiParameter("channel", str, enum=[c for c, _ in Channel.choices]),
    OpenApiParameter("source", str, description="e.g. instagram, google, whatsapp"),
    OpenApiParameter("device", str, enum=[d for d, _ in Device.choices]),
    OpenApiParameter("country", str, description="Two-letter code, e.g. GH"),
]


def parse_range(params) -> Range:
    today = timezone.localdate()
    end = parse_date(params.get("to", "") or "") or today
    start = parse_date(params.get("from", "") or "") or end - timedelta(days=29)
    if start > end:
        raise ValidationError({"from": ["The start date must be before the end date."]})
    if (end - start).days > 366:
        raise ValidationError({"from": ["Choose a range of one year or less."]})
    country = (params.get("country") or "").upper()[:2]
    return Range(start, end, params.get("channel", "")[:10], params.get("source", "")[:60],
                 params.get("device", "")[:8], country)  # fmt: skip


def includes_demo(r: Range) -> bool:
    return r.sessions().filter(is_demo=True).exists()


class AnalyticsView(APIView):
    """Shared by every insight view: range parsing, a 5-minute cache, demo flag."""

    permission_classes = [IsStaffMember]
    name = ""

    def compute(self, r: Range, request):
        raise NotImplementedError

    def get(self, request):
        r = parse_range(request.query_params)
        digest = hashlib.sha256(json.dumps(sorted(request.query_params.items())).encode())
        key = f"analytics:{self.name}:{digest.hexdigest()}"
        data = cache.get(key)
        if data is None:
            data = {
                "from": r.start,
                "to": r.end,
                "includes_demo": includes_demo(r),
                **self.compute(r, request),
            }
            data = json.loads(json.dumps(data, cls=DjangoJSONEncoder))
            cache.set(key, data, CACHE_SECONDS)
        return Response(data)


def schema(name, description):
    return extend_schema(
        tags=["dashboard analytics"],
        parameters=RANGE_PARAMS,
        responses=OpenApiTypes.OBJECT,
        description=description,
    )


@schema("overview", "Headline numbers against the previous period, a daily series, on site now.")
class OverviewView(AnalyticsView):
    name = "overview"

    def compute(self, r, request):
        return queries.overview(r, request.query_params.get("compare", "true") != "false")


@schema("acquisition", "Channels, sources, campaigns, devices, countries and landing pages.")
class AcquisitionView(AnalyticsView):
    name = "acquisition"

    def compute(self, r, request):
        return queries.acquisition(r)


@extend_schema(
    tags=["dashboard analytics"],
    parameters=[
        *RANGE_PARAMS,
        OpenApiParameter("type", str, enum=["project", "service", "post", "page"]),
    ],
    responses=OpenApiTypes.OBJECT,
    description="Views, impressions, click-through, engagement and content that converts.",
)
class ContentView(AnalyticsView):
    name = "content"

    def compute(self, r, request):
        return queries.content(r, request.query_params.get("type", ""))


@extend_schema(
    tags=["dashboard analytics"],
    parameters=[*RANGE_PARAMS, OpenApiParameter("form", str, enum=["booking", "contact"])],
    responses=OpenApiTypes.OBJECT,
    description="Form view → start → submit, per-field completion, errors and abandonment.",
)
class FunnelView(AnalyticsView):
    name = "funnel"

    def compute(self, r, request):
        form = request.query_params.get("form", "booking")
        return queries.funnel(r, form if form in ("booking", "contact") else "booking")


@schema("engagement", "Button clicks, outbound clicks, filters, shares, video and gallery use.")
class EngagementView(AnalyticsView):
    name = "engagement"

    def compute(self, r, request):
        return queries.engagement(r)


@schema("enquiries", "Enquiries by service, budget, place and source; pipeline; quotes; response.")
class EnquiryStatsView(AnalyticsView):
    name = "enquiries"

    def compute(self, r, request):
        return queries.enquiries(r)


@schema("customers", "Sign-ups, verified accounts, repeat customers and reviews.")
class CustomerStatsView(AnalyticsView):
    name = "customers"

    def compute(self, r, request):
        return queries.customers(r)


@schema("insights", "Plain-English findings, most urgent first, each with a suggested action.")
class InsightsView(AnalyticsView):
    name = "insights"

    def compute(self, r, request):
        return {"cards": insights.build(r)}


@extend_schema(
    tags=["dashboard analytics"],
    responses=OpenApiTypes.OBJECT,
    description="The last 5 minutes. Never cached.",
)
class RealtimeView(APIView):
    permission_classes = [IsStaffMember]

    def get(self, request):
        return Response(json.loads(json.dumps(queries.realtime(), cls=DjangoJSONEncoder)))


VIEWS = {
    "overview": OverviewView,
    "acquisition": AcquisitionView,
    "content": ContentView,
    "funnel": FunnelView,
    "engagement": EngagementView,
    "enquiries": EnquiryStatsView,
    "customers": CustomerStatsView,
}


def flatten(data, prefix="") -> list[tuple[str, list[dict]]]:
    """Every list of rows in a view's answer, as (section name, rows)."""
    out = []
    if isinstance(data, list) and data and all(isinstance(x, dict) for x in data):
        return [(prefix, data)]
    if isinstance(data, dict):
        scalars = {k: v for k, v in data.items() if not isinstance(v, dict | list)}
        if scalars and prefix:
            out.append((prefix, [scalars]))
        for key, value in data.items():
            if isinstance(value, dict | list):
                out.extend(flatten(value, f"{prefix}.{key}" if prefix else key))
    return out


@extend_schema(
    tags=["dashboard analytics"],
    parameters=[*RANGE_PARAMS, OpenApiParameter("view", str, enum=list(VIEWS), required=True)],
    responses={(200, "text/csv"): OpenApiTypes.BINARY},
    description="One analytics view as CSV (Publisher and above).",
)
class ExportView(APIView):
    permission_classes = staff(roles.EXPORT_ANALYTICS)

    def get(self, request):
        name = request.query_params.get("view", "")
        if name not in VIEWS:
            raise ValidationError({"view": [f"Choose one of: {', '.join(VIEWS)}."]})
        view = VIEWS[name]()
        r = parse_range(request.query_params)
        data = json.loads(json.dumps(view.compute(r, request), cls=DjangoJSONEncoder))
        buffer = io.StringIO()
        buffer.write("\ufeff")
        writer = csv.writer(buffer)
        writer.writerow([f"Bezaleel analytics: {name}", f"{r.start} to {r.end}"])
        for section, rows in flatten(data):
            writer.writerow([])
            writer.writerow([section])
            keys = list(dict.fromkeys(k for row in rows for k in row))
            writer.writerow(keys)
            for row in rows:
                writer.writerow([_safe(row.get(k, "")) for k in keys])
        log(request.user, "exported", note=f"Analytics {name} {r.start}–{r.end}",
            label="Analytics export")  # fmt: skip
        response = HttpResponse(buffer.getvalue(), content_type="text/csv; charset=utf-8")
        response["Content-Disposition"] = (
            f'attachment; filename="bezaleel-{name}-{r.start}-{r.end}.csv"'
        )
        return response


def _safe(value):
    text = "" if value is None else str(value)
    return f"'{text}" if text[:1] in ("=", "+", "-", "@") and not _number(text) else text


def _number(text):
    try:
        float(text)
    except ValueError:
        return False
    return True
