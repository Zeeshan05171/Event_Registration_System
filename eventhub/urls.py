from django.contrib import admin
from django.urls import path, include, re_path
from django.views.static import serve
from django.conf import settings

frontend = settings.BASE_DIR / 'frontend'

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/',   include('events.urls')),
    path('',       serve, {'document_root': frontend, 'path': 'index.html'}),
    re_path(r'^(?P<path>css/.+|js/.+|img/.+)$', serve, {'document_root': frontend}),
]
