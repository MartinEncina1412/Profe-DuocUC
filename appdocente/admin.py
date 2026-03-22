from django.contrib import admin

from .models import Reserva, Sala


@admin.register(Sala)
class SalaAdmin(admin.ModelAdmin):
    list_display = ('nombre', 'tipo_sala')


@admin.register(Reserva)
class ReservaAdmin(admin.ModelAdmin):
    list_display = ('nombre_evento', 'sala', 'solicitante', 'fecha_inicio', 'hora_inicio', 'hora_fin', 'estado')
    list_filter = ('estado', 'sala')
    search_fields = ('nombre_evento', 'solicitante__username')