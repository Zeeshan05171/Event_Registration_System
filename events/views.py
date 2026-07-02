from rest_framework import viewsets, status, filters
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, AllowAny, IsAuthenticatedOrReadOnly
from rest_framework.views import APIView
from rest_framework.authtoken.models import Token
from django.contrib.auth.models import User
from django.contrib.auth import authenticate
from django.utils import timezone
from django.db.models import Q
from .models import Event, Registration, Category
from .serializers import (
    EventListSerializer, EventDetailSerializer, EventCreateSerializer,
    RegistrationSerializer, CategorySerializer,
    UserPublicSerializer, RegisterSerializer
)


class CategoryViewSet(viewsets.ReadOnlyModelViewSet):
    queryset         = Category.objects.all()
    serializer_class = CategorySerializer
    permission_classes = [AllowAny]
    pagination_class = None


class EventViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticatedOrReadOnly]
    filter_backends    = [filters.SearchFilter, filters.OrderingFilter]
    search_fields      = ['title', 'description', 'venue', 'city', 'tags']
    ordering_fields    = ['start_datetime', 'ticket_price', 'created_at', 'registered_count']
    lookup_field       = 'slug'

    def get_queryset(self):
        qs = Event.objects.select_related('category', 'organizer').all()
        p  = self.request.query_params

        if p.get('category'):
            qs = qs.filter(category__slug=p['category'])
        if p.get('status'):
            qs = qs.filter(status=p['status'])
        if p.get('city'):
            qs = qs.filter(city__icontains=p['city'])
        if p.get('is_free') == 'true':
            qs = qs.filter(ticket_price=0)
        if p.get('is_online') == 'true':
            qs = qs.filter(is_online=True)
        if p.get('featured') == 'true':
            qs = qs.filter(featured=True)
        return qs

    def get_serializer_class(self):
        if self.action == 'list':
            return EventListSerializer
        if self.action in ['create', 'update', 'partial_update']:
            return EventCreateSerializer
        return EventDetailSerializer

    def perform_create(self, serializer):
        serializer.save(organizer=self.request.user)

    # POST /api/events/{slug}/register/
    @action(detail=True, methods=['post'], permission_classes=[IsAuthenticated])
    def register(self, request, slug=None):
        event = self.get_object()
        serializer = RegistrationSerializer(
            data={'event_id': event.id},
            context={'request': request}
        )
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    # GET /api/events/{slug}/check_registration/
    @action(detail=True, methods=['get'], permission_classes=[IsAuthenticated])
    def check_registration(self, request, slug=None):
        event = self.get_object()
        try:
            reg = Registration.objects.get(user=request.user, event=event)
            return Response(RegistrationSerializer(reg).data)
        except Registration.DoesNotExist:
            return Response({'registered': False}, status=status.HTTP_404_NOT_FOUND)

    # GET /api/events/my_events/
    @action(detail=False, methods=['get'], permission_classes=[IsAuthenticated])
    def my_events(self, request):
        events = Event.objects.filter(organizer=request.user)
        serializer = EventListSerializer(events, many=True)
        return Response(serializer.data)


class RegistrationViewSet(viewsets.GenericViewSet):
    serializer_class   = RegistrationSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Registration.objects.filter(
            user=self.request.user
        ).select_related('event', 'event__category', 'event__organizer')

    def list(self, request):
        qs = self.get_queryset()
        return Response(RegistrationSerializer(qs, many=True).data)

    def create(self, request):
        serializer = RegistrationSerializer(
            data=request.data, context={'request': request}
        )
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    # POST /api/registrations/{id}/cancel/
    @action(detail=True, methods=['post'])
    def cancel(self, request, pk=None):
        try:
            reg = Registration.objects.get(pk=pk, user=request.user)
        except Registration.DoesNotExist:
            return Response({'error': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)

        if reg.status == 'cancelled':
            return Response({'error': 'Already cancelled.'}, status=status.HTTP_400_BAD_REQUEST)
        if reg.event.start_datetime <= timezone.now():
            return Response({'error': 'Cannot cancel after the event has started.'}, status=status.HTTP_400_BAD_REQUEST)

        reg.status = 'cancelled'
        reg.cancelled_at = timezone.now()
        reg.save()
        return Response({'message': 'Registration cancelled.', 'ticket': reg.ticket_number})


# ── Auth endpoints ───────────────────────────────────────────────────────────

class RegisterView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        if serializer.is_valid():
            user  = serializer.save()
            token, _ = Token.objects.get_or_create(user=user)
            return Response({
                'token': token.key,
                'user': UserPublicSerializer(user).data
            }, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class LoginView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        username = request.data.get('username', '').strip()
        password = request.data.get('password', '')
        user = authenticate(username=username, password=password)
        if not user:
            return Response({'error': 'Invalid username or password.'}, status=status.HTTP_401_UNAUTHORIZED)
        token, _ = Token.objects.get_or_create(user=user)
        return Response({
            'token': token.key,
            'user': UserPublicSerializer(user).data,
            'is_staff': user.is_staff,
        })


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        request.user.auth_token.delete()
        return Response({'message': 'Signed out.'})


class ProfileView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        regs = Registration.objects.filter(
            user=request.user
        ).select_related('event', 'event__category')
        return Response({
            'user': UserPublicSerializer(request.user).data,
            'registrations': RegistrationSerializer(regs, many=True).data,
            'organized_count': Event.objects.filter(organizer=request.user).count(),
        })

    def patch(self, request):
        user = request.user
        user.first_name = request.data.get('first_name', user.first_name)
        user.last_name  = request.data.get('last_name',  user.last_name)
        user.email      = request.data.get('email',      user.email)
        user.save()
        return Response(UserPublicSerializer(user).data)


class DashboardStatsView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        return Response({
            'total_events':    Event.objects.count(),
            'upcoming_events': Event.objects.filter(status='upcoming').count(),
            'total_users':     User.objects.count(),
            'total_registrations': Registration.objects.filter(status='confirmed').count(),
        })
