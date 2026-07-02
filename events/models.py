from django.db import models
from django.contrib.auth.models import User
from django.utils import timezone
from django.utils.text import slugify
import random, string


class Category(models.Model):
    name   = models.CharField(max_length=100)
    slug   = models.SlugField(unique=True)
    color  = models.CharField(max_length=7, default='#3B82F6')
    icon   = models.CharField(max_length=60, default='grid')  # feather icon name

    class Meta:
        verbose_name_plural = 'categories'
        ordering = ['name']

    def __str__(self):
        return self.name


class Event(models.Model):
    STATUS = [
        ('upcoming',  'Upcoming'),
        ('ongoing',   'Ongoing'),
        ('completed', 'Completed'),
        ('cancelled', 'Cancelled'),
    ]

    title                 = models.CharField(max_length=200)
    slug                  = models.SlugField(unique=True, blank=True)
    description           = models.TextField()
    category              = models.ForeignKey(Category, on_delete=models.SET_NULL, null=True, related_name='events')
    organizer             = models.ForeignKey(User, on_delete=models.CASCADE, related_name='organized_events')
    venue                 = models.CharField(max_length=300)
    city                  = models.CharField(max_length=100, default='Islamabad')
    is_online             = models.BooleanField(default=False)
    online_link           = models.URLField(blank=True)
    start_datetime        = models.DateTimeField()
    end_datetime          = models.DateTimeField()
    capacity              = models.PositiveIntegerField(default=100)
    registration_deadline = models.DateTimeField()
    ticket_price          = models.DecimalField(max_digits=8, decimal_places=2, default=0.00)
    status                = models.CharField(max_length=20, choices=STATUS, default='upcoming')
    tags                  = models.CharField(max_length=500, blank=True, help_text='Comma-separated')
    featured              = models.BooleanField(default=False)
    cover_color           = models.CharField(max_length=7, default='#1a1a2e', help_text='Card accent color')
    created_at            = models.DateTimeField(auto_now_add=True)
    updated_at            = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['start_datetime']

    def __str__(self):
        return self.title

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(self.title)
            slug = base
            n = 1
            while Event.objects.filter(slug=slug).exclude(pk=self.pk).exists():
                slug = f'{base}-{n}'; n += 1
            self.slug = slug
        super().save(*args, **kwargs)

    @property
    def registered_count(self):
        return self.registrations.filter(status='confirmed').count()

    @property
    def available_slots(self):
        return max(0, self.capacity - self.registered_count)

    @property
    def is_free(self):
        return float(self.ticket_price) == 0

    @property
    def is_registration_open(self):
        return (
            self.status == 'upcoming' and
            timezone.now() <= self.registration_deadline and
            self.available_slots > 0
        )

    @property
    def fill_percent(self):
        if self.capacity == 0:
            return 100
        return min(100, round((self.registered_count / self.capacity) * 100))


class Registration(models.Model):
    STATUS = [
        ('confirmed',  'Confirmed'),
        ('cancelled',  'Cancelled'),
        ('waitlisted', 'Waitlisted'),
    ]

    user          = models.ForeignKey(User, on_delete=models.CASCADE, related_name='registrations')
    event         = models.ForeignKey(Event, on_delete=models.CASCADE, related_name='registrations')
    status        = models.CharField(max_length=20, choices=STATUS, default='confirmed')
    ticket_number = models.CharField(max_length=20, unique=True, blank=True)
    notes         = models.TextField(blank=True)
    registered_at = models.DateTimeField(auto_now_add=True)
    cancelled_at  = models.DateTimeField(null=True, blank=True)

    class Meta:
        unique_together = ['user', 'event']
        ordering = ['-registered_at']

    def __str__(self):
        return f'{self.ticket_number} — {self.user.username} @ {self.event.title}'

    def save(self, *args, **kwargs):
        if not self.ticket_number:
            chars = string.ascii_uppercase + string.digits
            while True:
                ticket = 'EH-' + ''.join(random.choices(chars, k=7))
                if not Registration.objects.filter(ticket_number=ticket).exists():
                    self.ticket_number = ticket
                    break
        super().save(*args, **kwargs)
