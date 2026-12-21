from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.response import Response

from apps.common.public import PublicAPIView

from .models import Client
from .serializers import ClientSerializer, TestimonialSerializer, testimonial_queryset


class ClientsPageSerializer(serializers.Serializer):
    clients = ClientSerializer(many=True)
    testimonials = TestimonialSerializer(many=True)


@extend_schema(tags=["public"], responses=ClientsPageSerializer)
class ClientsView(PublicAPIView):
    def get(self, request):
        context = {"request": request}
        clients = Client.objects.filter(show_logo=True).select_related("logo")
        return Response(
            {
                "clients": ClientSerializer(clients, many=True, context=context).data,
                "testimonials": TestimonialSerializer(
                    testimonial_queryset(), many=True, context=context
                ).data,
            }
        )
