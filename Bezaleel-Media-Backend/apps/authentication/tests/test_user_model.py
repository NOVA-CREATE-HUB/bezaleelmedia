import pytest
from django.contrib.auth import authenticate, get_user_model

User = get_user_model()


@pytest.mark.django_db
def test_create_user_normalises_email_and_hashes_password():
    user = User.objects.create_user(
        email="Ama.Mensah@Example.COM", password="s3cure-Pass!", name="Ama"
    )

    assert user.email == "ama.mensah@example.com"
    assert user.check_password("s3cure-Pass!")
    assert user.password != "s3cure-Pass!"
    assert not user.is_staff
    assert not user.is_superuser


@pytest.mark.django_db
def test_create_user_requires_email():
    with pytest.raises(ValueError, match="email address"):
        User.objects.create_user(email="", password="s3cure-Pass!")


@pytest.mark.django_db
def test_create_superuser_sets_flags():
    admin = User.objects.create_superuser(email="admin@example.com", password="s3cure-Pass!")

    assert admin.is_staff
    assert admin.is_superuser


@pytest.mark.django_db
def test_email_is_unique():
    User.objects.create_user(email="kofi@example.com", password="s3cure-Pass!")

    with pytest.raises(Exception):  # noqa: B017 - IntegrityError, backend-specific subclass
        User.objects.create_user(email="kofi@example.com", password="another-Pass1")


@pytest.mark.django_db
def test_authenticates_with_email():
    User.objects.create_user(email="editor@example.com", password="s3cure-Pass!")

    assert authenticate(username="editor@example.com", password="s3cure-Pass!") is not None
    assert authenticate(username="editor@example.com", password="wrong") is None


@pytest.mark.django_db
def test_inactive_user_cannot_authenticate():
    User.objects.create_user(email="old@example.com", password="s3cure-Pass!", is_active=False)

    assert authenticate(username="old@example.com", password="s3cure-Pass!") is None
