import logging

from django.contrib.auth import authenticate, password_validation
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from apps.common import roles

logger = logging.getLogger(__name__)


class PermissionFlagsSerializer(serializers.Serializer):
    can_publish = serializers.BooleanField()
    can_delete = serializers.BooleanField()
    can_export = serializers.BooleanField()
    can_edit_home = serializers.BooleanField()
    can_manage_settings = serializers.BooleanField()
    can_manage_menus = serializers.BooleanField()
    can_manage_users = serializers.BooleanField()
    can_manage_customers = serializers.BooleanField()
    can_view_activity = serializers.BooleanField()
    can_export_analytics = serializers.BooleanField()


def permission_flags(user) -> dict:
    return {
        "can_publish": user.has_perm(roles.PUBLISH),
        "can_delete": user.has_perm(roles.DELETE),
        "can_export": user.has_perm(roles.EXPORT_ENQUIRIES),
        "can_edit_home": user.has_perm(roles.MANAGE_HOME),
        "can_manage_settings": user.has_perm(roles.MANAGE_SETTINGS),
        "can_manage_menus": user.has_perm(roles.MANAGE_MENUS),
        "can_manage_users": user.has_perm(roles.MANAGE_USERS),
        "can_manage_customers": user.has_perm(roles.MANAGE_CUSTOMERS),
        "can_view_activity": user.has_perm(roles.VIEW_ACTIVITY),
        "can_export_analytics": user.has_perm(roles.EXPORT_ANALYTICS),
    }


class MeSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()
    email = serializers.EmailField()
    role = serializers.ChoiceField(
        choices=["administrator", "publisher", "editor"], allow_null=True
    )
    permissions = PermissionFlagsSerializer()

    def to_representation(self, user):
        return {
            "id": user.pk,
            "name": user.name,
            "email": user.email,
            "role": roles.role_of(user),
            "permissions": permission_flags(user),
        }


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(trim_whitespace=False, write_only=True)

    default_error = "Email or password is incorrect."

    def validate(self, attrs):
        request, email = self.context.get("request"), attrs["email"].strip().lower()
        password = attrs["password"]
        user = authenticate(request, email=email, password=password)
        if user is None and password != password.strip():
            # Pasted passwords often carry a stray space or newline.
            user = authenticate(request, email=email, password=password.strip())
        if user is None:
            logger.warning(
                "login failed: email=%s length=%d padded=%s",
                email, len(password), password != password.strip(),
            )  # fmt: skip
        if user is None or not user.is_active:
            raise serializers.ValidationError({"non_field_errors": [self.default_error]})
        attrs["user"] = user
        return attrs


class TokenPairSerializer(serializers.Serializer):
    access = serializers.CharField()
    refresh = serializers.CharField()


class LoginResponseSerializer(TokenPairSerializer):
    user = MeSerializer()


class LogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField()


class PasswordChangeSerializer(serializers.Serializer):
    current_password = serializers.CharField(trim_whitespace=False, write_only=True)
    new_password = serializers.CharField(trim_whitespace=False, write_only=True)

    def validate_current_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("Your current password is incorrect.")
        return value

    def validate(self, attrs):
        try:
            password_validation.validate_password(
                attrs["new_password"], self.context["request"].user
            )
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"new_password": exc.messages}) from exc
        return attrs
