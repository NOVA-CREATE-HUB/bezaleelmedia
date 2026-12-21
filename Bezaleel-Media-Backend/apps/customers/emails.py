"""Emails customers receive. Links point at the frontend, which calls the API."""

from django.contrib.auth.tokens import default_token_generator
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode

from apps.common.mail import frontend, send
from apps.enquiries.notify import staff_recipients

from .tokens import make_verification_token

SIGN_OFF = "\n\nBezaleel Media Production"


def verification(user):
    link = frontend(f"/account/verify?token={make_verification_token(user)}")
    send(
        "Confirm your email for Bezaleel Media",
        f"Hello {user.get_short_name()},\n\nConfirm your email to see your bookings in one place:\n"
        f"{link}\n\nThe link works for 3 days.{SIGN_OFF}",
        user.email,
    )


def already_registered(email):
    send(
        "You already have a Bezaleel Media account",
        "Someone tried to create an account with this email. You already have one, so just "
        f"sign in: {frontend('/login')}\n"
        f"Forgot your password? {frontend('/account/forgot-password')}{SIGN_OFF}",
        email,
    )


def password_reset(user):
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    token = default_token_generator.make_token(user)
    link = frontend(f"/account/reset-password?uid={uid}&token={token}")
    send(
        "Reset your Bezaleel Media password",
        f"Hello {user.get_short_name()},\n\nChoose a new password here:\n{link}\n\n"
        f"If you didn't ask for this, ignore this email.{SIGN_OFF}",
        user.email,
    )


def booking_link(enquiry) -> str:
    return frontend(f"/account/bookings/{enquiry.reference}")


def message_to_customer(message):
    enquiry = message.enquiry
    reply = (
        f"Reply here: {booking_link(enquiry)}"
        if enquiry.customer_id
        else "Reply to this email, or create an account with this address to follow your booking."
    )
    send(
        f"New message about your booking {enquiry.reference}",
        f"Hello {enquiry.name.split(' ')[0]},\n\n{message.body}\n\n{reply}{SIGN_OFF}",
        enquiry.email,
    )


def message_to_staff(message):
    enquiry = message.enquiry
    to = [enquiry.assigned_to.email] if enquiry.assigned_to else staff_recipients()
    send(
        f"{enquiry.name} replied on {enquiry.reference}",
        f"{message.body}\n\nOpen it: {frontend(f'/dashboard/enquiries/{enquiry.pk}')}",
        to,
    )


def quote_sent(quote):
    enquiry = quote.enquiry
    send(
        f"Your quote for {enquiry.reference}",
        f"Hello {enquiry.name.split(' ')[0]},\n\nYour quote is ready: {quote.currency} "
        f"{quote.amount:,.2f}, valid until {quote.valid_until:%d %B %Y}.\n\n{quote.description}\n\n"
        f"Accept or decline it here: {booking_link(enquiry)}{SIGN_OFF}",
        enquiry.email,
    )


def quote_answered(quote):
    enquiry = quote.enquiry
    to = [quote.sent_by.email] if quote.sent_by else staff_recipients()
    send(
        f"Quote {quote.get_status_display().lower()} on {enquiry.reference}",
        f"{enquiry.name} {quote.get_status_display().lower()} the quote of {quote.currency} "
        f"{quote.amount:,.2f}.\n\n{quote.customer_note}",
        to,
    )


STATUS_NEWS = {
    "in_progress": "We're working on your enquiry.",
    "quoted": "We've sent you a quote.",
    "booked": "Your booking is confirmed.",
    "completed": "Your project is complete. Thank you for working with us! "
    "We'd love a short review of how it went.",
}


def status_changed(enquiry):
    news = STATUS_NEWS.get(enquiry.status)
    if not news:
        return
    link = booking_link(enquiry) if enquiry.customer_id else frontend("/contact")
    send(
        f"Update on your booking {enquiry.reference}",
        f"Hello {enquiry.name.split(' ')[0]},\n\n{news}\n\n{link}{SIGN_OFF}",
        enquiry.email,
    )
