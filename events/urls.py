from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import views

router = DefaultRouter()
router.register(r'events',        views.EventViewSet,        basename='event')
router.register(r'registrations', views.RegistrationViewSet, basename='registration')
router.register(r'categories',    views.CategoryViewSet,     basename='category')

urlpatterns = [
    path('',               include(router.urls)),
    path('auth/register/', views.RegisterView.as_view(),      name='auth-register'),
    path('auth/login/',    views.LoginView.as_view(),         name='auth-login'),
    path('auth/logout/',   views.LogoutView.as_view(),        name='auth-logout'),
    path('auth/profile/',  views.ProfileView.as_view(),       name='auth-profile'),
    path('stats/',         views.DashboardStatsView.as_view(), name='stats'),
]
