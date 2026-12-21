"""Create or refresh the role groups. Safe to run any number of times."""

from django.contrib.auth.models import Group, Permission
from django.core.management.base import BaseCommand

from apps.common import roles

# Content editors work on (model label -> extra actions beyond add/change/view).
CONTENT_MODELS = [
    "services.service",
    "portfolio.project",
    "portfolio.projectimage",
    "portfolio.projectvideo",
    "pages.page",
    "blog.post",
    "clients.client",
    "clients.testimonial",
    "media_library.mediaasset",
    "media_library.collection",
    "media_library.video",
]
# Everyone on staff can read these; Editors may also change enquiries (status, notes).
STAFF_READ = [
    "enquiries.enquiry",
    "enquiries.budgetrange",
    "enquiries.budgetrangeset",
    "common.homepage",
    "common.menu",
    "common.menuitem",
    "common.sitesettings",
    "customers.enquirymessage",
    "customers.quote",
    "customers.referencefile",
    "customers.customerprofile",
]
EDITOR_EXTRA = ["enquiries.change_enquiry", "customers.add_enquirymessage"]
PUBLISHER_EXTRA = [
    "customers.add_quote",
    "customers.change_quote",
    "common.change_homepage",
    "common.change_menu",
    "common.add_menuitem",
    "common.change_menuitem",
    "common.delete_menuitem",
]
ADMIN_EXTRA = [
    "enquiries.add_budgetrange",
    "enquiries.change_budgetrange",
    "enquiries.delete_budgetrange",
    "enquiries.add_budgetrangeset",
    "enquiries.change_budgetrangeset",
    "enquiries.delete_budgetrangeset",
    "common.change_sitesettings",
    "authentication.view_user",
    "authentication.add_user",
    "authentication.change_user",
]

EDITOR_CUSTOM = []
PUBLISHER_CUSTOM = [
    "publish_content",
    "delete_content",
    "manage_home",
    "manage_menus",
    "export_enquiries",
    "export_analytics",
    "manage_customers",
]
ADMIN_CUSTOM = [*PUBLISHER_CUSTOM, "manage_settings", "manage_users", "view_activity"]


def _model_perms(labels, actions):
    return [
        f"{label.split('.')[0]}.{action}_{label.split('.')[1]}"
        for label in labels
        for action in actions
    ]


def role_permissions():
    editor = (
        _model_perms(CONTENT_MODELS, ["add", "change", "view"])
        + _model_perms(STAFF_READ, ["view"])
        + EDITOR_EXTRA
        + [f"common.{c}" for c in EDITOR_CUSTOM]
    )
    publisher = (
        editor
        + _model_perms(CONTENT_MODELS, ["delete"])
        + PUBLISHER_EXTRA
        + [f"common.{c}" for c in PUBLISHER_CUSTOM]
    )
    admin = publisher + ADMIN_EXTRA + [f"common.{c}" for c in ADMIN_CUSTOM]
    return {
        roles.EDITOR: editor,
        roles.PUBLISHER: publisher,
        roles.ADMINISTRATOR: admin,
        roles.CUSTOMER: [],
    }


def resolve(perm_strings):
    wanted = {tuple(p.split(".", 1)) for p in perm_strings}
    found = Permission.objects.select_related("content_type").filter(
        content_type__app_label__in={a for a, _ in wanted}
    )
    return [p for p in found if (p.content_type.app_label, p.codename) in wanted]


class Command(BaseCommand):
    help = "Create or refresh the Editor, Publisher, Administrator and Customer groups."

    def handle(self, *args, **options):
        for name, perm_strings in role_permissions().items():
            group, _ = Group.objects.get_or_create(name=name)
            perms = resolve(set(perm_strings))
            group.permissions.set(perms)
            if options.get("verbosity", 1):
                self.stdout.write(f"{name}: {len(perms)} permissions")
