from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenRefreshView

from apps.common.activity import log
from apps.common.permissions import IsStaffMember
from apps.common.roles import is_staff_member
from apps.common.throttling import LoginRateThrottle

from .serializers import (
    LoginResponseSerializer,
    LoginSerializer,
    LogoutSerializer,
    MeSerializer,
    PasswordChangeSerializer,
)
from .tokens import issue_tokens


@extend_schema(tags=["dashboard auth"], request=LoginSerializer, responses=LoginResponseSerializer)
class LoginView(APIView):
    """Dashboard sign-in by email. Same message for unknown email and wrong password."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [LoginRateThrottle]

    def post(self, request):
        serializer = LoginSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        if not is_staff_member(user):
            raise PermissionDenied(
                "This account doesn't have dashboard access. Customers sign in on the website."
            )
        tokens = issue_tokens(user)
        log(user, "logged_in", user, label=user.email)
        return Response({**tokens, "user": MeSerializer(user).data})


@extend_schema(tags=["dashboard auth"])
class RefreshView(TokenRefreshView):
    """Swap a refresh token for a new pair. The old refresh token is blacklisted."""

    authentication_classes = []


@extend_schema(tags=["dashboard auth"], request=LogoutSerializer, responses={204: None})
class LogoutView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            RefreshToken(serializer.validated_data["refresh"]).blacklist()
        except TokenError:
            pass  # already invalid: logging out is still a success
        return Response(status=status.HTTP_204_NO_CONTENT)


@extend_schema(tags=["dashboard auth"], responses=MeSerializer)
class MeView(APIView):
    permission_classes = [IsStaffMember]

    def get(self, request):
        return Response(MeSerializer(request.user).data)


@extend_schema(tags=["dashboard auth"], request=PasswordChangeSerializer, responses={204: None})
class PasswordChangeView(APIView):
    permission_classes = [IsStaffMember]

    def post(self, request):
        serializer = PasswordChangeSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save(update_fields=["password"])
        log(request.user, "password_changed", request.user, label=request.user.email)
        return Response(status=status.HTTP_204_NO_CONTENT)
