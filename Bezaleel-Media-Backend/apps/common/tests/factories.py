"""Small helpers for creating users in each role."""

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.management import call_command

PASSWORD = "Str0ng-test-pass!"


def ensure_roles():
    call_command("setup_roles", verbosity=0)


def make_user(role=None, email=None, **extra):
    ensure_roles()
    User = get_user_model()
    email = email or f"{(role or 'nobody').lower()}@example.test"
    user = User.objects.create_user(email=email, password=PASSWORD, name=extra.pop("name", "Test"))
    if role:
        user.groups.add(Group.objects.get(name=role))
    return user
