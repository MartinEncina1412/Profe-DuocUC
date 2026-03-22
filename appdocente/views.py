import json
import pandas as pd
from datetime import datetime

from django.contrib import messages
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.decorators import login_required
from django.contrib.auth.models import Group, User
from django.core.serializers.json import DjangoJSONEncoder
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, redirect, render

from .forms import LoginForm
from .models import Reserva, Sala


# ============================
# Helpers
# ============================

def es_admin(user):
    """Verifica si el usuario pertenece al grupo Administrador."""
    return user.groups.filter(name='Administrador').exists()


def _asignar_grupo(user, email):
    """Asigna grupo según dominio del correo."""
    dominios_admin = ['@duocuc.cl']
    if any(email.endswith(d) for d in dominios_admin):
        grupo, _ = Group.objects.get_or_create(name='Administrador')
    else:
        grupo, _ = Group.objects.get_or_create(name='Profesor')
    user.groups.add(grupo)


# ============================
# Vistas del Profesor
# ============================

@login_required(login_url='login')
def index(request):
    """Vista principal del profesor: salas y horario de reservas aceptadas."""
    if es_admin(request.user):
        return redirect('admin_panel')

    salas = Sala.objects.all()
    reservas = Reserva.objects.filter(estado='aceptada')

    reservas_json = json.dumps(
        list(reservas.values(
            'fecha_inicio', 'hora_inicio', 'hora_fin', 'nombre_evento',
            'sala__nombre', 'solicitante__first_name', 'solicitante__last_name', 'solicitante__username'
        )),
        cls=DjangoJSONEncoder,
    )

    context = {
        'salas': salas,
        'reservas_json': reservas_json,
    }
    return render(request, 'index.html', context)


@login_required(login_url='login')
def obtener_horario_por_sala(request, sala_id):
    """API: retorna las reservas aceptadas de una sala en formato JSON."""
    reservas = Reserva.objects.filter(sala_id=sala_id, estado='aceptada').values(
        'fecha_inicio', 'hora_inicio', 'hora_fin', 'nombre_evento',
        'sala__nombre', 'solicitante__first_name', 'solicitante__last_name', 'solicitante__username'
    )
    return JsonResponse({'reservas': list(reservas)})

@login_required(login_url='login')
def api_mi_horario(request):
    """API: retorna las reservas aceptadas del profesor actual en formato JSON."""
    reservas = Reserva.objects.filter(solicitante=request.user, estado='aceptada').values(
        'fecha_inicio', 'hora_inicio', 'hora_fin', 'nombre_evento',
        'sala__nombre', 'solicitante__first_name', 'solicitante__last_name', 'solicitante__username'
    )
    return JsonResponse({'reservas': list(reservas)})


@login_required(login_url='login')
def crear_reserva(request):
    """Crea una solicitud de reserva con estado pendiente."""
    if request.method == 'POST':
        sala_id = request.POST.get('sala-id')

        if not sala_id or not sala_id.isdigit():
            return JsonResponse({'status': 'error', 'message': 'ID de sala no válido'}, status=400)

        sala = Sala.objects.get(id=int(sala_id))
        Reserva.objects.create(
            sala=sala,
            solicitante=request.user,
            nombre_evento=request.POST.get('nombre-evento'),
            denominacion_evento=request.POST.get('descripcion'),
            fecha_inicio=request.POST.get('fecha-ini'),
            hora_inicio=request.POST.get('hora-inicio'),
            hora_fin=request.POST.get('hora-fin'),
            estado='pendiente',
        )
        messages.success(request, 'Solicitud de reserva enviada. Espera la aprobación del administrador.')

    return redirect('index')


@login_required(login_url='login')
def api_peticiones(request):
    """API: retorna las peticiones del profesor logueado."""
    peticiones = Reserva.objects.filter(solicitante=request.user).select_related('sala').order_by('-fecha_solicitud')

    data = []
    for p in peticiones:
        data.append({
            'id': p.id,
            'estado': p.estado,
            'estado_display': p.get_estado_display(),
            'fecha': p.fecha_inicio.strftime('%d/%m/%Y'),
            'horario': f"{p.hora_inicio.strftime('%H:%M')} - {p.hora_fin.strftime('%H:%M')}",
            'sala': p.sala.nombre,
            'evento': p.nombre_evento,
        })

    return JsonResponse({'peticiones': data})


# ============================
# Vistas del Administrador
# ============================

@login_required(login_url='login')
def panel_admin(request):
    """Panel de administración: lista todas las solicitudes y horarios."""
    if not es_admin(request.user):
        return redirect('index')

    estado_filtro = request.GET.get('estado', 'todas')

    if estado_filtro in ('pendiente', 'aceptada', 'rechazada'):
        reservas = Reserva.objects.filter(estado=estado_filtro)
    else:
        reservas = Reserva.objects.all()

    reservas = reservas.select_related('sala', 'solicitante').order_by('-fecha_solicitud')

    # Para el calendario del admin
    salas = Sala.objects.all()
    reservas_calendario = Reserva.objects.filter(estado='aceptada')
    reservas_json = json.dumps(
        list(reservas_calendario.values(
            'fecha_inicio', 'hora_inicio', 'hora_fin', 'nombre_evento',
            'sala__nombre', 'solicitante__first_name', 'solicitante__last_name', 'solicitante__username'
        )),
        cls=DjangoJSONEncoder,
    )

    context = {
        'reservas': reservas,
        'estado_filtro': estado_filtro,
        'salas': salas,
        'reservas_json': reservas_json,
    }
    return render(request, 'admin_panel.html', context)


@login_required(login_url='login')
def gestionar_reserva(request, reserva_id, accion):
    """Aceptar o rechazar una solicitud de reserva."""
    if not es_admin(request.user):
        return redirect('index')

    reserva = get_object_or_404(Reserva, id=reserva_id)

    if accion == 'aceptar':
        reserva.estado = 'aceptada'
        reserva.save()
    elif accion == 'rechazar':
        reserva.estado = 'rechazada'
        reserva.save()

    return redirect('admin_panel')


@login_required(login_url='login')
def upload_excel(request):
    """Procesa el archivo Excel subido por el admin para cargar el horario."""
    if not es_admin(request.user):
        return redirect('index')

    if request.method == 'POST' and request.FILES.get('excel_file'):
        excel_file = request.FILES['excel_file']
        try:
            df = pd.read_excel(excel_file)
            required_cols = ['Sala', 'Evento', 'Fecha', 'Hora Inicio', 'Hora Fin']
            
            if not all(col in df.columns for col in required_cols):
                messages.error(request, 'El archivo Excel no tiene las columnas requeridas: Sala, Evento, Fecha, Hora Inicio, Hora Fin')
                return redirect('admin_panel')

            count = 0
            for index, row in df.iterrows():
                if pd.isna(row['Sala']) or pd.isna(row['Fecha']):
                    continue
                    
                sala_nombre = str(row['Sala']).strip()
                evento = str(row['Evento']).strip()
                
                # Parsear Fecha
                if isinstance(row['Fecha'], pd.Timestamp):
                    fecha = row['Fecha'].date()
                else:
                    fecha_str = str(row['Fecha']).strip()
                    try:
                        fecha = datetime.strptime(fecha_str, '%d/%m/%Y').date()
                    except ValueError:
                        try:
                            fecha = datetime.strptime(fecha_str, '%Y-%m-%d').date()
                        except:
                            fecha = datetime.now().date()
                
                # Parsear Hora Inicio
                try:
                    h_ini = str(row['Hora Inicio']).strip()
                    hora_inicio = datetime.strptime(h_ini, '%H:%M:%S').time() if len(h_ini) > 5 else datetime.strptime(h_ini, '%H:%M').time()
                except:
                    if isinstance(row['Hora Inicio'], datetime):
                        hora_inicio = row['Hora Inicio'].time()
                    else:
                        hora_inicio = datetime.strptime('08:00', '%H:%M').time()
                
                # Parsear Hora Fin
                try:
                    h_fin = str(row['Hora Fin']).strip()
                    hora_fin = datetime.strptime(h_fin, '%H:%M:%S').time() if len(h_fin) > 5 else datetime.strptime(h_fin, '%H:%M').time()
                except:
                    if isinstance(row['Hora Fin'], datetime):
                        hora_fin = row['Hora Fin'].time()
                    else:
                        hora_fin = datetime.strptime('09:00', '%H:%M').time()

                # Buscar o crear la sala
                sala_obj, created = Sala.objects.get_or_create(nombre=sala_nombre, defaults={'tipo_sala': 'Clase generica'})
                
                # Crear la reserva ya pre-aceptada
                Reserva.objects.create(
                    sala=sala_obj,
                    solicitante=request.user, # El admin que lo subió
                    nombre_evento=evento,
                    fecha_inicio=fecha,
                    hora_inicio=hora_inicio,
                    hora_fin=hora_fin,
                    estado='aceptada'
                )
                count += 1
                
            messages.success(request, f'✅ Horario cargado exitosamente. Se importaron {count} clases.')
        except Exception as e:
            messages.error(request, f'Error al procesar el archivo: {str(e)}')
            
    return redirect('admin_panel')


# ============================
# Autenticación
# ============================

def user_login(request):
    """Login principal: autentica o registra al usuario y asigna rol."""
    if request.user.is_authenticated:
        if es_admin(request.user):
            return redirect('admin_panel')
        return redirect('index')

    if request.method == 'POST':
        form = LoginForm(request.POST)
        if form.is_valid():
            email = form.cleaned_data['email']
            password = form.cleaned_data['password']
            username = email.split('@')[0]

            user = authenticate(request, username=username, password=password)
            if user is not None:
                login(request, user)
                if es_admin(user):
                    return redirect('admin_panel')
                return redirect('index')
            else:
                try:
                    user = User.objects.create_user(username=username, email=email, password=password)
                    _asignar_grupo(user, email)
                    login(request, user)
                    if es_admin(user):
                        return redirect('admin_panel')
                    return redirect('index')
                except Exception as e:
                    messages.error(request, f"Error al crear la cuenta: {e}")
        else:
            messages.error(request, "Credenciales no válidas. Revisa el formato del correo institucional.")
    else:
        form = LoginForm()

    return render(request, 'registration/login.html', {'form': form})


def user_logout(request):
    """Cierra la sesión del usuario."""
    logout(request)
    return redirect('login')