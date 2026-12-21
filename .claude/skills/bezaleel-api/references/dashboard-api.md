# Dashboard (staff) API: the backend of the custom CMS

Contents: 1. Roles · 2. Auth · 3. Permission classes · 4. Content CRUD + workflow · 5. Media upload · 6. Site, home, menus · 7. Enquiries inbox + export · 8. Users · 9. Overview + activity · 10. Patterns

Base: `/api/v1/dashboard/`. Every endpoint requires a JWT (`Authorization: Bearer <access>`). The frontend server holds the tokens in httpOnly cookies and adds the header. The dashboard UI is the partner's. This API decides who can do what.

The CMS is 25 marks. Judges will log in as different roles and try things, so every rule below is enforced here, not only by hidden buttons.

## 1. Roles (`python manage.py setup_roles`, idempotent)

| Capability | Editor | Publisher | Administrator |
|---|---|---|---|
| Create/edit drafts, upload media, edit metadata | ✓ | ✓ | ✓ |
| Submit for review, get preview links | ✓ | ✓ | ✓ |
| Publish / unpublish / reject; edit published items | | ✓ | ✓ |
| Edit homepage, menus | | ✓ | ✓ |
| View enquiries, change status/notes | ✓ | ✓ | ✓ |
| Export enquiries | | ✓ | ✓ |
| Delete content or media | | ✓ | ✓ |
| Site settings (contact, social, branding, default SEO), budget ranges | | | ✓ |
| Users and roles, activity log | | | ✓ |

`setup_roles` creates the groups **Editor**, **Publisher** and **Administrator**. It grants Django model permissions (add/change/view/delete on the content models, per the table) plus the custom `core.*` permissions from `models.md` §1. Each user has exactly one role, and `role` is derived from their group. Superusers are treated as Administrator.

## 2. Auth (`apps/authentication`)

| Method | Path | Notes |
|---|---|---|
| POST | `auth/login/` | `{email, password}` → `{access, refresh, user: Me}`. Throttled 5/min per client IP + email. Wrong credentials → `400 {"non_field_errors": ["Email or password is incorrect."]}`. Same message for unknown email and wrong password. Logs `logged_in`. |
| POST | `auth/refresh/` | `{refresh}` → `{access, refresh}` (rotation on; the old refresh is blacklisted) |
| POST | `auth/logout/` | `{refresh}` → blacklists it, `204` |
| GET | `me/` | `Me = {id, name, email, role, permissions: {can_publish, can_delete, can_export, can_manage_settings, can_manage_menus, can_manage_users, can_view_activity}}` |
| POST | `me/password/` | `{current_password, new_password}`, validated with Django's password validators |

Log in by email: use a custom user model with `email` as `USERNAME_FIELD`. **Create it before the first migration.** Changing `AUTH_USER_MODEL` later is painful. Add `name` (CharField) to it. Use a subclass of SimpleJWT's `TokenObtainPairSerializer` with `username_field = "email"`, and return `user` in the response.

```python
SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=30),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=1),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "UPDATE_LAST_LOGIN": True,
}
# INSTALLED_APPS += ["rest_framework_simplejwt.token_blacklist"]
```

Deactivated users (`is_active=False`) can't log in, and their existing tokens fail. SimpleJWT checks `is_active` on each request by default.

## 3. Permission classes (`apps/common/permissions.py`)

```python
class StaffModelPermissions(permissions.DjangoModelPermissions):
    """Model perms, but GET also needs view_<model> (DRF's default lets any authenticated user read)."""
    perms_map = {**permissions.DjangoModelPermissions.perms_map,
                 "GET": ["%(app_label)s.view_%(model_name)s"],
                 "HEAD": ["%(app_label)s.view_%(model_name)s"]}


def HasPerm(perm):
    class _HasPerm(permissions.BasePermission):
        message = "Your role doesn't allow this action."
        def has_permission(self, request, view):
            return bool(request.user and request.user.is_authenticated
                        and request.user.has_perm(perm))
    _HasPerm.__name__ = f"HasPerm_{perm.replace('.', '_')}"
    return _HasPerm
```

Use `HasPerm("core.publish_content")` on the workflow actions, `HasPerm("core.export_enquiries")` on export, and so on. A `403` body must always be a human sentence, because the dashboard shows it.

## 4. Content CRUD + workflow

The same pattern applies to: `services`, `projects`, `pages`, `posts`, `testimonials`, `clients`, `videos`, `budget-ranges` (Administrator only).

| Method | Path | Notes |
|---|---|---|
| GET | `{type}/` | All statuses. `?status=&search=&is_featured=&ordering=-updated_at`. Paginated. Includes `status`, `updated_at`, `updated_by` name, `is_demo` |
| POST | `{type}/` | Creates as `draft` (status in the body is ignored). Sets `created_by`/`updated_by`. Logs `created` |
| GET | `{type}/{id}/` | Editable shape: IDs for relations (`cover: 12`, `services: [3, 5]`), raw stored blocks, `seo: {title, description, share_image}` |
| PATCH | `{type}/{id}/` | Editors: only if status is `draft`/`in_review`, otherwise `403 "Published items can only be edited by a Publisher. Ask a Publisher or unpublish it first."` Logs `updated` |
| DELETE | `{type}/{id}/` | Publisher+. Logs `deleted` |
| POST | `{type}/{id}/submit/` | Editor+ → `in_review` |
| POST | `{type}/{id}/publish/` | Publisher+. Validates go-live requirements → `published` |
| POST | `{type}/{id}/unpublish/` | Publisher+ → `draft` |
| POST | `{type}/{id}/reject/` | Publisher+, `{note}` → `draft` |
| POST | `{type}/{id}/preview-link/` | Editor+ → `{url, token, expires_at}` (`public-api.md` §5) |
| POST | `{type}/reorder/` | `{ids: [..]}` sets `order` (services, clients, testimonials, showreel videos) |

Workflow responses return the updated detail object, so the UI refreshes in one round trip.

**Go-live validation (publish)**: if requirements are missing, return `400 {"non_field_errors": [...]}` listing each item in plain words:
- Project: cover image, summary, ≥1 service
- Service: cover, summary
- Post: cover, excerpt
- Page: title, non-empty body

These stop judges publishing a broken card during the demo.

**Editable serializers** use `PrimaryKeyRelatedField` for relations, validate blocks (`models.md` §4) and sanitise HTML. A nested `seo` object is written via a custom `update()`.

Homepage and site settings are singletons, so they follow §6 instead.

## 5. Media upload (presigned, direct to the bucket)

```
1. POST media/upload-url/   {filename, content_type, size, kind}
     → 200 {method: "presigned", upload_url, key, headers: {"Content-Type": ...}, expires_in: 600}
     → or {method: "direct"} when USE_S3 is off (local/e2e)
2. Browser PUTs the file to upload_url (bucket CORS must allow the frontend origin + PUT)
3. POST media/  {key, kind, title, alt_text, is_decorative, caption, credit, licence, collection, tags}
     → server HEADs the object (exists? size? content-type?), creates MediaAsset,
       runs process_image(), logs `uploaded`, returns the dashboard Image shape
   (direct mode: POST media/ as multipart with `file` instead of `key`)
```

- Validate **before** signing (step 1): extension and content-type allow-list, size ≤ limit (image 15 MB, document 20 MB, video 60 MB). The key is server-generated: `library/{yyyy}/{mm}/{uuid4}{ext}`. Never use the client's filename as the path.
- Validate **again** at step 3 from the HEAD result, because the client can lie. On mismatch, delete the object and return `400`.
- Presign with boto3: `s3.generate_presigned_url("put_object", Params={"Bucket": b, "Key": key, "ContentType": ct}, ExpiresIn=600)`. The R2 endpoint comes from `AWS_S3_ENDPOINT_URL`.

| Method | Path | Notes |
|---|---|---|
| GET | `media/` | `?kind=&collection=&tag=&search=&missing_alt=true`. Paginated, newest first. `missing_alt` helps editors fix accessibility gaps |
| GET/PATCH | `media/{id}/` | Edit metadata, including `focal_point: {x, y}` (0–1, validated) |
| GET | `media/{id}/usages/` | `[{type, id, title, field}]`, scanning FKs and block bodies |
| DELETE | `media/{id}/` | Publisher+. In use → `409 {"detail": "This image is used in 3 places.", "usages": [...]}`. Otherwise delete the DB row, then the file and its renditions |
| GET/POST/PATCH/DELETE | `collections/` | |

## 6. Site, home, menus

| Method | Path | Who |
|---|---|---|
| GET/PUT | `settings/` | Administrator (`core.manage_settings`) |
| GET/PUT | `home/` | Publisher+ (live on save, since it's a singleton; logs `updated`). Includes `preview-link` via `home/preview-link/` |
| GET | `menus/` | Editor+ (read) |
| PUT | `menus/{location}/` | Publisher+ (`core.manage_menus`). Body: the full tree `[{label, page \| url, open_in_new_tab, children: [...]}]`. Replace all items in one `transaction.atomic()`; validate depth ≤ 2 and exactly one of page/url per item |

## 7. Enquiries inbox + export

| Method | Path | Notes |
|---|---|---|
| GET | `enquiries/` | `?status=&kind=&service=&created_after=&created_before=&search=` (name, email, reference) |
| GET/PATCH | `enquiries/{id}/` | PATCH only `status`, `assigned_to`, `internal_notes`. Customer data is read-only |
| GET | `enquiries/export/?format=csv\|xlsx&<same filters>` | `core.export_enquiries`. Logs `exported` |
| GET | `enquiries/stats/` | `{new, in_progress, this_week, by_service: [{service, count}]}` for the overview |

Export columns: Reference, Received (Africa/Accra, `YYYY-MM-DD HH:MM`), Type, Status, Name, Email, Phone, Service, Preferred date, Location, Budget, Description, Assigned to, Internal notes. Never export `client_ip`.

```python
def export_enquiries(queryset, fmt):
    header = [...]; rows = (row_for(e) for e in queryset.iterator())
    if fmt == "xlsx":
        wb = openpyxl.Workbook(write_only=True); ws = wb.create_sheet("Enquiries")
        ws.append(header); [ws.append(r) for r in rows]
        buf = io.BytesIO(); wb.save(buf)
        resp = HttpResponse(buf.getvalue(), content_type=
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    else:
        resp = HttpResponse(content_type="text/csv; charset=utf-8")
        resp.write("\ufeff")                     # BOM so Excel opens UTF-8 (₵, names) correctly
        w = csv.writer(resp); w.writerow(header); w.writerows(rows)
    resp["Content-Disposition"] = f'attachment; filename="enquiries-{date.today():%Y-%m-%d}.{fmt}"'
    return resp
```

**Guard against CSV/Excel formula injection.** Prefix any cell starting with `= + - @` (or a tab or CR) with `'`. Visitors control these fields, so this is an easy security point to show judges.

The view must bypass DRF's JSON renderer (return a plain `HttpResponse` from the action) and declare `@extend_schema(responses={(200, "text/csv"): OpenApiTypes.BINARY, (200, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"): OpenApiTypes.BINARY})`.

## 8. Users (Administrator)

| Method | Path | Notes |
|---|---|---|
| GET | `users/` | `{id, name, email, role, is_active, last_login}` |
| POST | `users/` | `{name, email, role, password}`. Password validated. Shown once in the UI; the admin shares it out of band |
| PATCH | `users/{id}/` | `role`, `is_active`, `name`. You can't demote or deactivate yourself, and you can't remove the last active Administrator (`400` with a reason) |

No hard delete. Deactivate instead, so ActivityLog keeps its actors.

## 9. Overview + activity

- `GET overview/` → `{counts: {drafts, in_review, published, new_enquiries, media_missing_alt}, in_review: [{type, id, title, updated_by, updated_at}], recent_enquiries: [5], recent_activity: [10]}`. This is the dashboard's landing screen, and it's what makes the CMS feel "easy to navigate" to judges.
- `GET activity/?actor=&action=&type=` (Administrator) → paginated ActivityLog `{actor_name, action, type, object_id, object_label, note, created_at}`

## 10. Patterns

```python
class DashboardContentViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated, StaffModelPermissions]

    def perform_create(self, serializer):
        obj = serializer.save(status="draft", created_by=self.request.user, updated_by=self.request.user)
        log(self.request.user, "created", obj)

    def perform_update(self, serializer):
        obj = serializer.instance
        if obj.status == "published" and not self.request.user.has_perm("core.publish_content"):
            raise PermissionDenied("Published items can only be edited by a Publisher. "
                                   "Ask a Publisher or unpublish it first.")
        obj = serializer.save(updated_by=self.request.user)
        log(self.request.user, "updated", obj)

    @action(detail=True, methods=["post"], permission_classes=[IsAuthenticated, HasPerm("core.publish_content")])
    def publish(self, request, pk=None):
        obj = workflow.publish(self.get_object(), request.user)   # raises ValidationError with human messages
        return Response(self.get_serializer(obj).data)
    # submit / unpublish / reject / preview_link follow the same shape
```

Note that an `@action`'s own `permission_classes` **replaces** the viewset's, so always repeat `IsAuthenticated`.

Register each with `DefaultRouter` under `dashboard/`. Add `@extend_schema(tags=["dashboard"])` so Swagger groups them apart from the public API.
