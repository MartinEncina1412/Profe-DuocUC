from django.urls import path

from . import views

urlpatterns = [
    # Profesor
    path('', views.index, name='index'),
    path('crear_reserva/', views.crear_reserva, name='crear_reserva'),
    path('api/horario/<int:sala_id>/', views.obtener_horario_por_sala, name='obtener_horario_por_sala'),
    path('api/mi_horario/', views.api_mi_horario, name='api_mi_horario'),
    path('api/peticiones/', views.api_peticiones, name='api_peticiones'),
    # Administrador
    path('admin-panel/', views.panel_admin, name='admin_panel'),
    path('gestionar-reserva/<int:reserva_id>/<str:accion>/', views.gestionar_reserva, name='gestionar_reserva'),
    path('upload_excel/', views.upload_excel, name='upload_excel'),
    # Autenticación
    path('login/', views.user_login, name='login'),
    path('logout/', views.user_logout, name='logout'),
]