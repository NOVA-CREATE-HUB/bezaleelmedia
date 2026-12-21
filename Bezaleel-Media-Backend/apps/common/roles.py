"""Role names and helpers. Roles are Django groups; permissions live on SiteSettings."""

EDITOR = "Editor"
PUBLISHER = "Publisher"
ADMINISTRATOR = "Administrator"
CUSTOMER = "Customer"

STAFF_ROLES = (EDITOR, PUBLISHER, ADMINISTRATOR)

# Highest first: a user in several groups takes the strongest role.
ROLE_ORDER = (ADMINISTRATOR, PUBLISHER, EDITOR, CUSTOMER)


def perm(codename: str) -> str:
    return f"common.{codename}"


PUBLISH = perm("publish_content")
DELETE = perm("delete_content")
MANAGE_SETTINGS = perm("manage_settings")
MANAGE_HOME = perm("manage_home")
MANAGE_MENUS = perm("manage_menus")
MANAGE_USERS = perm("manage_users")
EXPORT_ENQUIRIES = perm("export_enquiries")
VIEW_ACTIVITY = perm("view_activity")
EXPORT_ANALYTICS = perm("export_analytics")
MANAGE_CUSTOMERS = perm("manage_customers")


def role_of(user) -> str | None:
    """'administrator', 'publisher', 'editor', 'customer' or None."""
    if not user or not user.is_authenticated:
        return None
    if user.is_superuser:
        return ADMINISTRATOR.lower()
    names = set(user.groups.values_list("name", flat=True))
    for role in ROLE_ORDER:
        if role in names:
            return role.lower()
    return None


def is_staff_member(user) -> bool:
    return role_of(user) in {r.lower() for r in STAFF_ROLES}
