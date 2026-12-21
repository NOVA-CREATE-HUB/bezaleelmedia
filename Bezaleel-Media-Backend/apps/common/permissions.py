from rest_framework import permissions

from .roles import is_staff_member, role_of

DENIED = "Your role doesn't allow this action."


class IsStaffMember(permissions.BasePermission):
    """Signed in with a dashboard role (Editor, Publisher or Administrator)."""

    message = "This area is for Bezaleel staff only."

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and is_staff_member(user))


class IsCustomer(permissions.BasePermission):
    message = "Sign in to your customer account to continue."

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and role_of(user) == "customer")


class StaffModelPermissions(permissions.DjangoModelPermissions):
    """Model permissions, where reading also needs view_<model>."""

    message = DENIED
    perms_map = {
        **permissions.DjangoModelPermissions.perms_map,
        "GET": ["%(app_label)s.view_%(model_name)s"],
        "HEAD": ["%(app_label)s.view_%(model_name)s"],
    }


def HasPerm(perm):  # noqa: N802 - reads like a class in permission_classes lists
    class _HasPerm(permissions.BasePermission):
        message = DENIED

        def has_permission(self, request, view):
            user = request.user
            return bool(user and user.is_authenticated and user.has_perm(perm))

    _HasPerm.__name__ = f"HasPerm_{perm.replace('.', '_')}"
    return _HasPerm


def staff(*perms):
    """Permission list for dashboard @actions (an action's list replaces the viewset's)."""
    return [IsStaffMember, *[HasPerm(p) for p in perms]]
