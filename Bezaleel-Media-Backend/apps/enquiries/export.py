"""CSV / Excel export of enquiries, safe against spreadsheet formula injection."""

import csv
import io
from datetime import date

import openpyxl
from django.http import HttpResponse
from django.utils import timezone

HEADER = [
    "Reference",
    "Received",
    "Type",
    "Status",
    "Name",
    "Email",
    "Phone",
    "Service",
    "Preferred date",
    "Location",
    "Budget",
    "Budget version",
    "Description",
    "Assigned to",
    "Internal notes",
]
DANGEROUS = ("=", "+", "-", "@", "\t", "\r")


def safe(value) -> str:
    text = "" if value is None else str(value)
    return "'" + text if text.startswith(DANGEROUS) else text


def row_for(e) -> list[str]:
    received = timezone.localtime(e.created_at).strftime("%Y-%m-%d %H:%M")
    return [
        safe(v)
        for v in (
            e.reference,
            received,
            e.get_kind_display(),
            e.get_status_display(),
            e.name,
            e.email,
            e.phone,
            e.service.title if e.service else "",
            e.preferred_date.isoformat() if e.preferred_date else "",
            e.location,
            e.budget_label,
            e.budget_version,
            e.description,
            e.assigned_to.get_full_name() if e.assigned_to else "",
            e.internal_notes,
        )
    ]


def export_enquiries(queryset, fmt: str) -> HttpResponse:
    rows = (row_for(e) for e in queryset.select_related("service", "assigned_to").iterator())
    if fmt == "xlsx":
        wb = openpyxl.Workbook(write_only=True)
        ws = wb.create_sheet("Enquiries")
        ws.append(HEADER)
        for r in rows:
            ws.append(r)
        buf = io.BytesIO()
        wb.save(buf)
        resp = HttpResponse(
            buf.getvalue(),
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
    else:
        resp = HttpResponse(content_type="text/csv; charset=utf-8")
        resp.write("\ufeff")  # BOM so Excel reads UTF-8 (GH₵, accented names)
        writer = csv.writer(resp)
        writer.writerow(HEADER)
        writer.writerows(rows)
    resp["Content-Disposition"] = f'attachment; filename="enquiries-{date.today():%Y-%m-%d}.{fmt}"'
    return resp
