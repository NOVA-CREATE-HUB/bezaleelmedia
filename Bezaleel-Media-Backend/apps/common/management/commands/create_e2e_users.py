from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from apps.common import roles

USERS = [
    ("editor@e2e.test", "Edwin Editor (test)", roles.EDITOR),
    ("publisher@e2e.test", "Priscilla Publisher (test)", roles.PUBLISHER),
    ("admin@e2e.test", "Ama Administrator (test)", roles.ADMINISTRATOR),
    ("customer@e2e.test", "Ama Mensah (test)", roles.CUSTOMER),
]


class Command(BaseCommand):
    help = "Create the test logins for every role. Test mode only."

    def handle(self, *args, **options):
        if not getattr(settings, "E2E_MODE", False):
            raise CommandError("Refusing to run: use --settings=core.settings_e2e")
        call_command("setup_roles", verbosity=0)
        User = get_user_model()
        for email, name, role in USERS:
            user, _ = User.objects.get_or_create(email=email, defaults={"name": name})
            user.name, user.is_active = name, True
            user.set_password(settings.E2E_PASSWORD)
            user.save()
            user.groups.set([Group.objects.get(name=role)])
            if role == roles.CUSTOMER:
                self.customer(user)
        self.stdout.write(f"Test logins ready ({len(USERS)}), password from E2E_PASSWORD.")

    def customer(self, user):
        from apps.customers.models import CustomerProfile, EnquiryMessage, Quote
        from apps.enquiries.models import BudgetRange, Enquiry
        from apps.services.models import Service

        CustomerProfile.objects.update_or_create(user=user, defaults={
            "phone": "0241234567", "organisation": "Harvest Chapel (demo)",
            "email_verified_at": timezone.now(),
        })  # fmt: skip
        if Enquiry.objects.filter(customer=user).exists():
            return
        service = Service.objects.filter(slug="live-streaming").first()
        band = BudgetRange.objects.filter(range_set__is_active=True).order_by("order")[2:3].first()
        booking = Enquiry.objects.create(
            kind="booking", name=user.name, email=user.email, phone="0241234567",
            customer=user, consent=True, service=service, location="Accra",
            preferred_date=timezone.localdate() + timedelta(days=40), budget=band,
            budget_label=band.label if band else "",
            budget_version=band.range_set.name if band else "",
            description="Harvest Convention livestream (demo): three cameras, two evenings.",
            status="quoted", is_demo=True,
        )  # fmt: skip
        staff = get_user_model().objects.get(email="publisher@e2e.test")
        EnquiryMessage.objects.create(
            enquiry=booking, author=staff,
            body="Thanks! We've checked the venue plan and sent a quote for both evenings.",
        )  # fmt: skip
        Quote.objects.create(
            enquiry=booking, amount=18500, sent_by=staff,
            description="Three-camera livestream, two evenings, graphics and a recorded master.",
            valid_until=timezone.localdate() + timedelta(days=14),
        )  # fmt: skip
