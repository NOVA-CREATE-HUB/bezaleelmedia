"""Customer account logic kept out of the views."""

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.db import transaction
from django.utils import timezone

from apps.common import roles
from apps.enquiries.models import Enquiry

from .models import CustomerProfile, EnquiryMessage, ReferenceFile

REMOVED = "[Removed at the customer's request]"


@transaction.atomic
def register(name, email, password, phone="", organisation="", marketing_consent=False):
    User = get_user_model()
    user = User.objects.create_user(email=email, password=password, name=name)
    group, _ = Group.objects.get_or_create(name=roles.CUSTOMER)
    user.groups.add(group)
    CustomerProfile.objects.create(
        user=user, phone=phone, organisation=organisation, marketing_consent=marketing_consent
    )
    return user


def profile_for(user) -> CustomerProfile:
    profile, _ = CustomerProfile.objects.get_or_create(user=user)
    return profile


@transaction.atomic
def verify_email(user) -> int:
    """Mark the email verified and link earlier guest enquiries made with it."""
    profile = profile_for(user)
    if not profile.email_verified_at:
        profile.email_verified_at = timezone.now()
        profile.save(update_fields=["email_verified_at", "updated_at"])
    return Enquiry.objects.filter(customer__isnull=True, email__iexact=user.email).update(
        customer=user
    )


@transaction.atomic
def delete_account(user) -> None:
    """Remove personal data but keep booking records for the business."""
    from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

    placeholder = f"deleted-{user.pk}@deleted.invalid"
    bookings = Enquiry.objects.filter(customer=user)
    EnquiryMessage.objects.filter(enquiry__in=bookings, from_customer=True).update(body=REMOVED)
    for ref in ReferenceFile.objects.filter(enquiry__in=bookings):
        ref.file.delete(save=False)
        ref.delete()
    bookings.update(
        name="Deleted customer", email=placeholder, phone="", location="", client_ip=None,
        customer=None,
    )  # fmt: skip
    from apps.clients.models import Testimonial

    Testimonial.objects.filter(submitted_by=user).exclude(status="published").delete()
    Testimonial.objects.filter(submitted_by=user).update(submitted_by=None)
    CustomerProfile.objects.filter(user=user).delete()
    for token in OutstandingToken.objects.filter(user=user):
        BlacklistedToken.objects.get_or_create(token=token)
    user.email, user.name, user.is_active = placeholder, "Deleted customer", False
    user.set_unusable_password()
    user.save()
    user.groups.clear()
