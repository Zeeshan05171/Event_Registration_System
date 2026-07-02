from rest_framework import serializers
from django.contrib.auth.models import User
from .models import Event, Registration, Category


class CategorySerializer(serializers.ModelSerializer):
    event_count = serializers.SerializerMethodField()

    class Meta:
        model  = Category
        fields = ['id', 'name', 'slug', 'color', 'icon', 'event_count']

    def get_event_count(self, obj):
        return obj.events.filter(status='upcoming').count()


class OrganizerSerializer(serializers.ModelSerializer):
    full_name = serializers.SerializerMethodField()

    class Meta:
        model  = User
        fields = ['id', 'username', 'first_name', 'last_name', 'email', 'full_name']

    def get_full_name(self, obj):
        return f'{obj.first_name} {obj.last_name}'.strip() or obj.username


class EventListSerializer(serializers.ModelSerializer):
    category             = CategorySerializer(read_only=True)
    organizer            = OrganizerSerializer(read_only=True)
    registered_count     = serializers.ReadOnlyField()
    available_slots      = serializers.ReadOnlyField()
    is_registration_open = serializers.ReadOnlyField()
    is_free              = serializers.ReadOnlyField()
    fill_percent         = serializers.ReadOnlyField()

    class Meta:
        model  = Event
        fields = [
            'id', 'title', 'slug', 'description', 'category', 'organizer',
            'venue', 'city', 'is_online', 'start_datetime', 'end_datetime',
            'capacity', 'registered_count', 'available_slots', 'fill_percent',
            'ticket_price', 'status', 'tags', 'featured', 'cover_color',
            'is_registration_open', 'is_free',
        ]


class EventDetailSerializer(EventListSerializer):
    class Meta(EventListSerializer.Meta):
        fields = EventListSerializer.Meta.fields + [
            'online_link', 'registration_deadline', 'created_at', 'updated_at'
        ]


class EventCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model  = Event
        fields = [
            'title', 'description', 'category', 'venue', 'city',
            'is_online', 'online_link', 'start_datetime', 'end_datetime',
            'capacity', 'registration_deadline', 'ticket_price', 'cover_color', 'tags',
        ]

    def create(self, validated_data):
        validated_data['organizer'] = self.context['request'].user
        return super().create(validated_data)


class RegistrationSerializer(serializers.ModelSerializer):
    event    = EventListSerializer(read_only=True)
    event_id = serializers.PrimaryKeyRelatedField(
        queryset=Event.objects.all(), source='event', write_only=True
    )

    class Meta:
        model  = Registration
        fields = ['id', 'event', 'event_id', 'status', 'ticket_number', 'registered_at', 'notes']
        read_only_fields = ['status', 'ticket_number', 'registered_at']

    def validate_event_id(self, event):
        user = self.context['request'].user
        if Registration.objects.filter(user=user, event=event, status='confirmed').exists():
            raise serializers.ValidationError('You are already registered for this event.')
        if not event.is_registration_open:
            raise serializers.ValidationError('Registration is not open for this event.')
        return event

    def create(self, validated_data):
        validated_data['user'] = self.context['request'].user
        return super().create(validated_data)


class UserPublicSerializer(serializers.ModelSerializer):
    full_name = serializers.SerializerMethodField()

    class Meta:
        model  = User
        fields = ['id', 'username', 'first_name', 'last_name', 'email', 'full_name', 'date_joined']

    def get_full_name(self, obj):
        return f'{obj.first_name} {obj.last_name}'.strip() or obj.username


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6)
    password2 = serializers.CharField(write_only=True)

    class Meta:
        model  = User
        fields = ['username', 'email', 'first_name', 'last_name', 'password', 'password2']

    def validate(self, data):
        if data['password'] != data['password2']:
            raise serializers.ValidationError({'password2': 'Passwords do not match.'})
        return data

    def create(self, validated_data):
        validated_data.pop('password2')
        return User.objects.create_user(**validated_data)
