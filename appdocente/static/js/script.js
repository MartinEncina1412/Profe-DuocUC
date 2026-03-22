// ============================
// Elementos del DOM
// ============================

const daysElement = document.getElementById('days');
const monthYearElement = document.getElementById('monthYear');
const prevMonthButton = document.getElementById('prevMonth');
const nextMonthButton = document.getElementById('nextMonth');
const scheduleElement = document.querySelector('#schedule tbody');
const weekRangeElement = document.getElementById('weekRange');
const barraLateral = document.querySelector(".barra-lateral");

// ============================
// Estado de la aplicación
// ============================

let selectedDate = new Date();
let modalInstance;
let reservas = [];
let selectedSalaId = null;
let allPeticiones = [];
let currentEstadoFilter = 'todas';

// ============================
// Inicialización
// ============================

document.addEventListener('DOMContentLoaded', function () {
    try {
        reservas = JSON.parse(document.getElementById('reservas-data').textContent);
    } catch (error) {
        console.error('Error al cargar las reservas:', error);
    }

    renderCalendar(selectedDate);
    displayWeek(startOfWeek(selectedDate));
    loadPeticiones();
    
    // Set Salas as the default view
    show('salas');

    // Sidebar Toggle Logic
    const btnToggle = document.getElementById('menu-toggle');
    const sidebar = document.querySelector('.barra-lateral');
    const mainContent = document.querySelector('.main-content');
    const spans = document.querySelectorAll('.barra-lateral span');
    const logoImg = document.getElementById('logo-sidebar');

    if (btnToggle) {
        btnToggle.addEventListener('click', () => {
            if (sidebar) sidebar.classList.toggle('mini-barra-lateral');
            if (mainContent) mainContent.classList.toggle('min-contenido');
            spans.forEach(span => span.classList.toggle('oculto'));
            if (logoImg) logoImg.classList.toggle('oculto');
        });
    }
});

// ============================
// Sidebar - Navegación entre secciones
// ============================

function show(param_div_id) {
    const sections = {
        'peticiones': document.getElementById('peticiones'),
        'container': document.getElementById('container'),
        'salas': document.getElementById('salas'),
        'cargar-archivo': document.getElementById('cargar-archivo'),
    };

    const menus = {
        'peticiones': 'menu1',
        'cargar-archivo': 'menu2',
        'salas': 'menu3',
        'mi-horario': 'menu4',
    };

    // Ocultar todas las secciones
    Object.values(sections).forEach(el => { if (el) el.style.display = 'none'; });

    // Mostrar la sección seleccionada
    if (param_div_id === 'mi-horario') {
        if (sections['container']) sections['container'].style.display = 'block';
        loadMiHorario();
    } else if (sections[param_div_id]) {
        sections[param_div_id].style.display = 'block';
    }

    // Actualizar clases activas del menú
    Object.entries(menus).forEach(([key, menuId]) => {
        const el = document.getElementById(menuId);
        if (el) el.className = key === param_div_id ? 'activate' : 'deactivate';
    });

    // Recargar peticiones al entrar a la sección
    if (param_div_id === 'peticiones') {
        loadPeticiones();
    }
}

function loadMiHorario() {
    const selectedSalaHeader = document.getElementById('selectedSalaHeader');
    if (selectedSalaHeader) {
        selectedSalaHeader.innerHTML = '<i class="bi bi-person-badge"></i> Mi Horario Semanal';
    }
    
    selectedSalaId = null; // No estamos en una sala específica

    fetch('/api/mi_horario/')
        .then(response => response.json())
        .then(data => {
            reservas = data.reservas;
            renderCalendar(selectedDate);
            displayWeek(startOfWeek(selectedDate));
        })
        .catch(error => console.error('Error al cargar mi horario:', error));
}

// ============================
// Peticiones del Profesor
// ============================

function loadPeticiones() {
    const tbody = document.getElementById('peticiones-tbody');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="5" class="text-center py-3">Cargando...</td></tr>';

    fetch('/api/peticiones/')
        .then(response => response.json())
        .then(data => {
            allPeticiones = data.peticiones;
            renderPeticiones();
        })
        .catch(error => {
            console.error('Error al cargar peticiones:', error);
            tbody.innerHTML = '<tr><td colspan="5" class="text-center py-3 text-danger">Error al cargar peticiones</td></tr>';
        });
}

function renderPeticiones() {
    const tbody = document.getElementById('peticiones-tbody');
    if (!tbody) return;

    let filtered = allPeticiones;

    // Filtrar por estado
    if (currentEstadoFilter !== 'todas') {
        filtered = filtered.filter(p => p.estado === currentEstadoFilter);
    }

    // Filtrar por texto de búsqueda
    const searchText = document.getElementById('buscar-peticion')?.value?.toLowerCase() || '';
    if (searchText) {
        filtered = filtered.filter(p =>
            p.evento.toLowerCase().includes(searchText) ||
            p.sala.toLowerCase().includes(searchText) ||
            p.estado_display.toLowerCase().includes(searchText)
        );
    }

    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="text-center py-3">No hay peticiones para mostrar.</td></tr>';
        return;
    }

    tbody.innerHTML = filtered.map(p => {
        const estadoClass = {
            'pendiente': 'estado-pendiente',
            'aceptada': 'estado-aceptada',
            'rechazada': 'estado-rechazada',
        }[p.estado] || '';

        return `<tr>
            <td><span class="${estadoClass}">${p.estado_display}</span></td>
            <td>${p.fecha}</td>
            <td>${p.horario}</td>
            <td>${p.sala}</td>
            <td>${p.evento}</td>
        </tr>`;
    }).join('');
}

function filterPeticionesByEstado(estado) {
    currentEstadoFilter = estado;

    // Update active chip
    document.querySelectorAll('.chip').forEach(chip => {
        chip.classList.remove('chip-active');
        if (chip.getAttribute('data-estado') === estado) {
            chip.classList.add('chip-active');
        }
    });

    renderPeticiones();
}

function filterPeticiones() {
    renderPeticiones();
}

// ============================
// Date Utils
// ============================
function getLocalDateString(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

// ============================
// Calendario - Renderizado
// ============================

function renderCalendar(date) {
    daysElement.innerHTML = '';
    monthYearElement.textContent = date.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });

    const firstDayOfMonth = new Date(date.getFullYear(), date.getMonth(), 1).getDay();
    const daysInMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();

    let currentDay = 1 - (firstDayOfMonth === 0 ? 6 : firstDayOfMonth - 1);
    for (let i = 0; i < 42; i++) {
        const dayElement = document.createElement('span');
        if (currentDay > 0 && currentDay <= daysInMonth) {
            dayElement.textContent = currentDay;
            const dayDate = new Date(date.getFullYear(), date.getMonth(), currentDay);
            if (dayDate.toDateString() === selectedDate.toDateString()) {
                dayElement.classList.add('selected');
            }
            dayElement.addEventListener('click', () => {
                selectedDate = dayDate;
                renderCalendar(date);
                displayWeek(startOfWeek(dayDate));
            });
        }
        daysElement.appendChild(dayElement);
        currentDay++;
    }

    assignClickEventsToCells();
}

// Obtener el inicio de la semana (lunes)
function startOfWeek(date) {
    const day = date.getDay();
    const diff = date.getDate() - day + (day === 0 ? -6 : 1);
    return new Date(date.setDate(diff));
}

// Obtener las fechas de una semana a partir de una fecha de inicio
function getWeekDates(start) {
    const dates = [];
    for (let i = 0; i < 7; i++) {
        dates.push(new Date(start));
        start.setDate(start.getDate() + 1);
    }
    return dates;
}

// ============================
// Horario Semanal
// ============================

const HORARIO_BLOQUES = [
    "08:01 - 08:40", "08:41 - 09:20", "09:31 - 10:10", "10:11 - 10:50",
    "11:01 - 11:40", "11:41 - 12:20", "12:31 - 13:10", "13:11 - 13:50",
    "14:01 - 14:40", "14:41 - 15:20", "15:31 - 16:10", "16:11 - 16:50",
    "17:01 - 17:40", "17:41 - 18:20", "18:31 - 19:10", "19:11 - 19:50",
    "20:01 - 20:40", "20:41 - 21:20", "21:31 - 22:10", "22:11 - 22:50",
    "22:51 - 23:30"
];

function displayWeek(weekStartDate) {
    const scheduleEl = document.getElementById('schedule');
    if (!scheduleEl) return;

    scheduleEl.innerHTML = '';

    const weekDates = getWeekDates(new Date(weekStartDate));
    if (weekRangeElement) {
        weekRangeElement.textContent = `Semana del ${weekDates[0].toLocaleDateString('es-ES')} al ${weekDates[5].toLocaleDateString('es-ES')}`;
    }

    // Generate grid time labels and empty cells
    for(let r = 0; r < HORARIO_BLOQUES.length; r++) {
        // Time label in col 1
        const timeCell = document.createElement('div');
        timeCell.className = 'calendar-time-cell';
        timeCell.style.gridRow = r + 1;
        timeCell.style.gridColumn = 1;
        timeCell.textContent = HORARIO_BLOQUES[r];
        scheduleEl.appendChild(timeCell);

        // Day cells in col 2-8
        for(let c = 0; c < 7; c++) {
            const cell = document.createElement('div');
            cell.className = 'calendar-grid-cell cell';
            cell.style.gridRow = r + 1;
            cell.style.gridColumn = c + 2; // +2 porque col 1 es tiempo
            const currentDateStr = getLocalDateString(weekDates[c]);
            cell.setAttribute('data-day', currentDateStr);
            cell.setAttribute('data-time', HORARIO_BLOQUES[r]);
            scheduleEl.appendChild(cell);
        }
    }

    // Populate events
    reservas.forEach(reserva => {
        const reservaFecha = reserva.fecha_inicio;
        
        // Find if this event falls in the current displayed week
        const dayIndex = weekDates.findIndex(d => getLocalDateString(d) === reservaFecha);
        if (dayIndex === -1 || dayIndex > 6) return; 

        const startHm = reserva.hora_inicio.substring(0, 5);
        const endHm = reserva.hora_fin.substring(0, 5);
        
        let startIdx = HORARIO_BLOQUES.findIndex(b => b.startsWith(startHm));
        if (startIdx === -1) startIdx = HORARIO_BLOQUES.findIndex(b => startHm >= b.substring(0,5) && startHm <= b.substring(8,13));
        
        let endIdx = HORARIO_BLOQUES.findIndex(b => b.endsWith(endHm));
        if (endIdx === -1) endIdx = HORARIO_BLOQUES.findIndex(b => endHm >= b.substring(0,5) && endHm <= b.substring(8,13));

        if (startIdx !== -1 && endIdx !== -1) {
            const eventCard = document.createElement('div');
            eventCard.className = 'event-card';
            eventCard.style.gridColumn = dayIndex + 2;
            eventCard.style.gridRow = `${startIdx + 1} / ${endIdx + 2}`;

            const sala = reserva.sala__nombre || 'Sala no espec.';
            const prof = (reserva.solicitante__first_name && reserva.solicitante__last_name) 
                            ? `${reserva.solicitante__first_name} ${reserva.solicitante__last_name}`
                            : (reserva.solicitante__username || '');

            eventCard.innerHTML = `
                <div class="event-title" title="${reserva.nombre_evento}">${reserva.nombre_evento}</div>
                <div class="event-details">${sala} • ${prof}</div>
            `;
            
            // Mark underlying cells as reserved
            for(let r = startIdx; r <= endIdx; r++) {
               const cellQuery = `.calendar-grid-cell[data-day="${reservaFecha}"][data-time="${HORARIO_BLOQUES[r]}"]`;
               const cellEl = scheduleEl.querySelector(cellQuery);
               if (cellEl) cellEl.classList.add('reserved-cell');
            }

            scheduleEl.appendChild(eventCard);
        }
    });

    assignClickEventsToCells();
}

// ============================
// Modales de Reserva
// ============================

function assignClickEventsToCells() {
    const cells = document.querySelectorAll('.cell');
    const modalElement = document.getElementById('modalReserva');
    
    if (!modalElement) {
        return; // El administrador no tiene este modal, por ende no asocia eventos de click.
    }
    
    modalInstance = new bootstrap.Modal(modalElement, {
        keyboard: false,
        backdrop: 'static'
    });

    const fechaInput = document.getElementById('fecha-ini');
    const horaInicioInput = document.getElementById('hora-inicio');
    const horaFinInput = document.getElementById('hora-fin');
    const salaInput = document.getElementById('sala');

    cells.forEach(cell => {
        cell.addEventListener('click', function () {
            if (cell.classList.contains('reserved-cell')) {
                alert('Este bloque de horario ya está reservado y no se pueden agregar más eventos.');
                return;
            }

            const day = cell.getAttribute('data-day');
            const time = cell.getAttribute('data-time');

            const date = new Date(day);
            if (!isNaN(date)) {
                fechaInput.value = date.toISOString().split('T')[0];
            }

            const timeParts = time ? time.split(' - ') : [];
            if (timeParts.length === 2) {
                horaInicioInput.value = timeParts[0];
                horaFinInput.value = timeParts[1];
            }

            if (salaInput && selectedSalaId !== null) {
                const salaName = document.querySelector(`[data-sala-id="${selectedSalaId}"] h2`).textContent;
                salaInput.value = salaName;
            }

            modalInstance.show();
        });
    });

    document.getElementById('modalReserva').addEventListener('hidden.bs.modal', function () {
        horaInicioInput.value = '';
        horaFinInput.value = '';
    });
}

// ============================
// Selección de Sala
// ============================

function selectSala(salaId) {
    selectedSalaId = salaId;
    const salasElement = document.getElementById('salas');
    const containerElement = document.getElementById('container');
    const selectedSalaHeader = document.getElementById('selectedSalaHeader');
    const salaInput = document.getElementById('sala');
    const salaIdInput = document.getElementById('sala-id');

    if (salasElement) salasElement.style.display = 'none';
    if (containerElement) containerElement.style.display = 'block';

    const salaNameElement = document.querySelector(`[data-sala-id="${salaId}"] h2`);
    const modalSalaNameElement = document.getElementById('modalSalaName');

    if (salaNameElement && selectedSalaHeader && modalSalaNameElement) {
        const salaName = salaNameElement.textContent;
        selectedSalaHeader.textContent = `Sala: ${salaName}`;
        modalSalaNameElement.textContent = salaName;

        if (salaInput) salaInput.value = salaName;
        if (salaIdInput) salaIdInput.value = salaId;
    }

    // Cargar horario filtrado por sala
    fetch(`/api/horario/${salaId}`)
        .then(response => response.json())
        .then(data => {
            reservas = data.reservas;
            renderCalendar(selectedDate);
            displayWeek(startOfWeek(selectedDate));
        })
        .catch(error => {
            console.error('Error al cargar el horario:', error);
        });
}

// ============================
// Navegación del Calendario
// ============================

prevMonthButton.addEventListener('click', () => {
    selectedDate.setMonth(selectedDate.getMonth() - 1);
    renderCalendar(selectedDate);
});

nextMonthButton.addEventListener('click', () => {
    selectedDate.setMonth(selectedDate.getMonth() + 1);
    renderCalendar(selectedDate);
});

// ============================
// Event Listeners de Modales
// ============================

document.getElementById('abrirModalConfirmacion').addEventListener('click', function () {
    document.getElementById('modalReserva').classList.add('modal-opacity');
    const modalConfirmacion = new bootstrap.Modal(document.getElementById('modalConfirmacion'));
    modalConfirmacion.show();
});

document.getElementById('cancelarSegundoModal').addEventListener('click', function () {
    document.getElementById('modalReserva').classList.remove('modal-opacity');
    const modalConfirmacion = bootstrap.Modal.getInstance(document.getElementById('modalConfirmacion'));
    modalConfirmacion.hide();
});

document.getElementById('cancelarPrimerModal').addEventListener('click', function () {
    const modalReserva = bootstrap.Modal.getInstance(document.getElementById('modalReserva'));
    modalReserva.hide();
});
