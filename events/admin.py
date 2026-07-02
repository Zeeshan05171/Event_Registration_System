from django.contrib import admin
from django.utils.html import format_html
from .models import Event, Registration, Category


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display    = ['name', 'slug', 'color_chip', 'icon', 'event_count']
    prepopulated_fields = {'slug': ('name',)}

    def color_chip(self, obj):
        return format_html('<span style="display:inline-block;width:16px;height:16px;border-radius:3px;background:{};"></span>', obj.color)
    color_chip.short_description = 'Color'

    def event_count(self, obj):
        return obj.events.count()
    event_count.short_description = 'Events'


@admin.register(Event)
class EventAdmin(admin.ModelAdmin):
    list_display    = ['title', 'category', 'organizer', 'city', 'start_datetime', 'status', 'registered_count', 'capacity', 'is_free', 'featured']
    list_filter     = ['status', 'category', 'is_online', 'featured', 'city']
    search_fields   = ['title', 'description', 'venue', 'tags']
    prepopulated_fields = {'slug': ('title',)}
    readonly_fields = ['created_at', 'updated_at', 'registered_count', 'available_slots', 'fill_percent']
    date_hierarchy  = 'start_datetime'
    list_editable   = ['status', 'featured']
    fieldsets = (
        ('Basic Info', {'fields': ('title', 'slug', 'description', 'category', 'organizer', 'status', 'featured', 'cover_color', 'tags')}),
        ('Location',   {'fields': ('venue', 'city', 'is_online', 'online_link')}),
        ('Schedule',   {'fields': ('start_datetime', 'end_datetime', 'registration_deadline')}),
        ('Capacity & Pricing', {'fields': ('capacity', 'ticket_price', 'registered_count', 'available_slots', 'fill_percent')}),
        ('Timestamps', {'fields': ('created_at', 'updated_at'), 'classes': ('collapse',)}),
    )


@admin.register(Registration)
class RegistrationAdmin(admin.ModelAdmin):
    list_display  = ['ticket_number', 'user', 'event', 'status', 'registered_at']
    list_filter   = ['status']
    search_fields = ['ticket_number', 'user__username', 'user__email', 'event__title']
    readonly_fields = ['ticket_number', 'registered_at', 'cancelled_at']


# Admin site branding
admin.site.site_header  = 'EventHub Admin'
admin.site.site_title   = 'EventHub'
admin.site.index_title  = 'Event Management Dashboard'
