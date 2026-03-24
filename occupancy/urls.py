from django.urls import path
from . import views

urlpatterns = [
    path('', views.home, name='home'),
    path('area/<int:area_id>/', views.area_detail, name='area_detail'),

    # APIs
    path('api/areas/', views.api_areas, name='api_areas'),
    path('api/latest/<int:area_id>/', views.api_latest, name='api_latest'),
    path('api/history/<int:area_id>/', views.api_history, name='api_history'),
    path('api/daily-stats/<int:area_id>/', views.api_daily_stats, name='api_daily_stats'),
    path('api/export-csv/<int:area_id>/', views.api_export_csv, name='api_export_csv'),
    path('api/process-frame/<int:area_id>/', views.api_process_frame, name='api_process_frame'),
]
