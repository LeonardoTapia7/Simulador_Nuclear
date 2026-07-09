// VARIABLES DE ESTADO DEL REACTOR
let variables = {
    potencia: 950,       // MWe
    agua: 64,            // %
    temperatura: 312,    // °C
    presion: 152,        // bar
    radiacion: 0.08,     // µSv/h
    ventilacion: false,
    pasoActual: 1,
    simulacionActiva: true,
    tiempo: 0,
    tiempoAguaBaja: 0,
    reactorApagado: false,
    turbinasDescontroladas: false // NUEVO: Para el castigo del Paso 2
};

// Elementos de la Interfaz
const ui = {
    reloj: document.getElementById('reloj'),
    potencia: document.getElementById('txt-potencia'),
    aguaBarra: document.getElementById('barra-agua'),
    aguaTxt: document.getElementById('txt-agua'),
    temperatura: document.getElementById('txt-temperatura'),
    marcadorTemp: document.getElementById('marcador-temp'),
    presion: document.getElementById('txt-presion'),
    radiacion: document.getElementById('txt-radiacion'),
    zonaEstado: document.getElementById('txt-zona-estado'),
    tarjeta: document.getElementById('tarjeta-estado'),
    tarjetaTxt: document.getElementById('estado-texto'),
    tarjetaConsejo: document.getElementById('estado-consejo'),
    ledValvula2: document.getElementById('led-valvula2'),
    // Botones y contenedores
    btnTurbinaBajar: document.getElementById('btn-turbina-bajar'),
    btnTurbinaSubir: document.getElementById('btn-turbina-subir'),
    btnPaso2: document.getElementById('btn-paso2'),
    btnPaso4: document.getElementById('btn-paso4'),
    btnEvacuar: document.getElementById('btn-evacuar'),
    btnAgregar: document.getElementById('btn-agregar'),
    btnEmergencia: document.getElementById('btn-emergencia'),
    btnEntendido: document.getElementById('btn-entendido'),
    btnSeguir: document.getElementById('btn-seguir'),
    contPaso1: document.getElementById('cont-paso1'),
    contPaso2: document.getElementById('cont-paso2'),
    contPaso3: document.getElementById('cont-paso3'),
    contPaso4: document.getElementById('cont-paso4'),
    modalOverlay: document.getElementById('modal-overlay'),
    modalContenido: document.getElementById('modal-contenido'),
    modalTitulo: document.getElementById('modal-titulo'),
    modalMensaje: document.getElementById('modal-mensaje'),
    btnReiniciar: document.getElementById('btn-reiniciar'),
    metaNotificada: false
};

let cronometroInterval;
let bucleSimulacion;

// --- 1. CRONÓMETRO Y LÍMITE DE TIEMPO ---
function iniciarCronometro() {
    if (cronometroInterval) return;
    cronometroInterval = setInterval(() => {
        if (!variables.simulacionActiva || variables.reactorApagado) return;

        variables.tiempo++;
        let hrs = String(Math.floor(variables.tiempo / 3600)).padStart(2, '0');
        let mins = String(Math.floor((variables.tiempo % 3600) / 60)).padStart(2, '0');
        let secs = String(variables.tiempo % 60).padStart(2, '0');
        ui.reloj.textContent = `SIMULACIÓN · T+${hrs}:${mins}:${secs}`;

        if (variables.tiempo >= 30) {
            finalizarJuego('explosion', 'TIEMPO AGOTADO: La reacción se volvió incontrolable tras 30 segundos.');
        }
    }, 1000);
}

function detenerCronometro() {
    if (cronometroInterval) {
        clearInterval(cronometroInterval);
        cronometroInterval = null; // Permite que se pueda reiniciar después
    }
}


// --- 2. SISTEMA DE DIAGNÓSTICO DE TARJETA (UX) ---
function actualizarTarjeta(estado, titulo, consejo) {
    ui.tarjeta.className = '';
    if (estado === 'safe') ui.tarjeta.classList.add('estado-safe');
    if (estado === 'warn') ui.tarjeta.classList.add('estado-warn');
    if (estado === 'danger') ui.tarjeta.classList.add('estado-danger');

    ui.tarjetaTxt.textContent = titulo;
    ui.tarjetaConsejo.textContent = consejo;
}

// --- 3. ACTUALIZACIÓN VISUAL DE LOS INDICADORES ---
function renderUI() {
    ui.potencia.value = `${Math.round(variables.potencia)} MWe`;
    ui.aguaBarra.style.height = `${variables.agua}%`;
    ui.aguaTxt.innerHTML = `${Math.round(variables.agua)}%<span>Nivel actual</span>`;
    ui.temperatura.textContent = `${Math.round(variables.temperatura)} °C`;

    let tempPct = Math.min(Math.max((variables.temperatura / 500) * 100, 0), 100);
    ui.marcadorTemp.style.left = `${tempPct}%`;

    ui.presion.textContent = `${Math.round(variables.presion)} bar`;
    ui.radiacion.textContent = `${variables.radiacion.toFixed(2)} µSv/h`;

    if (!variables.simulacionActiva) return;

    // Peligros instantáneos
    if (variables.temperatura >= 450) return finalizarJuego('explosion', 'EXPLOSIÓN TÉRMICA: La temperatura superó los 450°C.');
    if (variables.presion >= 250) return finalizarJuego('explosion', 'SOBREPRESIÓN: Rompimiento catastrófico de la contención por vapor.');

    // Periodo de gracia para nivel de agua (5 segundos)
    if (variables.agua < 40) {
        variables.tiempoAguaBaja += 150;
        let tiempoRestante = 5000 - variables.tiempoAguaBaja;

        if (tiempoRestante <= 0) {
            return finalizarJuego('explosion', 'FUSIÓN DEL NÚCLEO: Nivel de refrigerante crítico por demasiado tiempo.');
        } else {
            let segs = Math.ceil(tiempoRestante / 1000);
            actualizarTarjeta('danger', '¡NÚCLEO EXPUESTO!', `Nivel crítico. Inyecte agua en ${segs}s o habrá fusión térmica.`);
            document.body.style.animation = "pulse-danger 0.2s infinite alternate";
        }
    } else {
        variables.tiempoAguaBaja = 0;
        // Alertas estándar
        if (variables.temperatura > 420 || variables.presion > 240) {
            actualizarTarjeta('danger', '¡CRÍTICO!', 'Parámetros fuera de límite. ¡Inestabilidad térmica detectada!');
            document.body.style.animation = "pulse-danger 0.4s infinite alternate";
            variables.metaNotificada = false;
        } else if (variables.temperatura > 350 || variables.presion > 190) {
            actualizarTarjeta('warn', 'ADVERTENCIA', 'Temperatura/Presión elevadas. Monitoree refrigerante.');
            document.body.style.animation = "pulse-warn 1s infinite alternate";
            variables.metaNotificada = false;
        } else {
            document.body.style.animation = "none";

            // NUEVO: DETECTOR AUTOMÁTICO DE LA META DEL PASO 3
            if (variables.pasoActual === 3 && variables.temperatura <= 150 && variables.agua >= 40 && variables.potencia <= 500) {
                if (!variables.metaNotificada) {
                    variables.metaNotificada = true;
                    actualizarTarjeta('safe', 'PARÁMETROS ÓPTIMOS', '¡Núcleo frío y estable (≤150°C)! Ya puede presionar "Apagar Reactor" (Paso 4).');
                    // Hacemos que el botón del Paso 4 brille para guiar al usuario
                    ui.btnPaso4.style.boxShadow = "0 0 15px var(--verde)";
                    ui.btnPaso4.style.borderColor = "var(--verde)";
                }
            } else {
                variables.metaNotificada = false;
                if (variables.pasoActual === 3) {
                    ui.btnPaso4.style.boxShadow = "none"; // Quitamos el brillo si la temperatura vuelve a subir
                }
            }
        }
    }
}

// --- 4. BUCLE DINÁMICO DE FÍSICA SIMULADA ---
function iniciarSimulacionFisica() {
    bucleSimulacion = setInterval(() => {
        if (!variables.simulacionActiva) return;

        // FÍSICA DEL CASTIGO DEL PASO 2: Turbinas descontroladas
        if (variables.turbinasDescontroladas) {
            variables.potencia += 15;
            variables.temperatura += 6;
            if (variables.potencia >= 1300) {
                finalizarJuego('explosion', 'DESINTEGRACIÓN MECÁNICA: Al forzar la ventilación a destiempo las turbinas se descontrolaron y volaron en pedazos.');
            }
        }

        if (variables.pasoActual >= 3) {
            let factorEnfriamientoPasivo = (variables.agua / 100) * 0.45;
            variables.temperatura += (0.35 - factorEnfriamientoPasivo);

            if (variables.temperatura > 220 && variables.agua > 0) {
                let tasaEbullicion = (variables.temperatura - 220) / 100;
                variables.agua -= (0.5 * tasaEbullicion);

                if (!variables.ventilacion) {
                    variables.presion += (3.5 * tasaEbullicion);
                } else {
                    variables.presion += (0.2 * tasaEbullicion);
                }
            }

            if (!variables.ventilacion) {
                variables.presion += 0.5;
            } else {
                if (variables.presion > 20) variables.presion -= 1.0;
            }

            variables.agua = Math.max(variables.agua, 0);
        }

        renderUI();
    }, 150);
}

// --- 5. ACCIONES DE LOS PASOS SECUENCIALES ---

// Paso 1: Freno y Aceleración Manual de Turbinas
ui.btnTurbinaBajar.addEventListener('click', () => {
    if (!variables.simulacionActiva) return;
    iniciarCronometro();

    variables.potencia = Math.max(variables.potencia - 150, 500);

    if (variables.potencia === 500 && variables.pasoActual === 1) {
        variables.pasoActual = 2;
        ui.contPaso1.classList.remove('paso-activo');
        ui.contPaso2.classList.add('paso-activo');
        ui.btnPaso2.removeAttribute('disabled');
        actualizarTarjeta('safe', 'MÍNIMO ALCANZADO', 'Turbinas en 500 MWe. Proceda a la Ventilación (Paso 2).');
    } else if (variables.potencia === 500) {
        actualizarTarjeta('warn', 'LÍMITE DE SEGURIDAD', 'Las turbinas están en su mínimo (500 MWe). No pueden bajar más manualmente.');
    } else {
        actualizarTarjeta('safe', 'FRENANDO', `Reduciendo RPM. Potencia actual: ${variables.potencia} MWe.`);
    }
    renderUI();
});

ui.btnTurbinaSubir.addEventListener('click', () => {
    if (!variables.simulacionActiva) return;
    iniciarCronometro();

    if (variables.potencia >= 1250) {

        lanzarAlertaProtocolo(
            '¡ACELERACIÓN RECHAZADA! Las turbinas estan al límite\n\nSubir la velocidad de las turbinas exedera el límite RPM\n¡Y LAS TURBINAS VOLARAN EN PEDAZOS!',
            () => { // CONSECUENCIA DE SEGUIR DE TODAS FORMAS
                finalizarJuego('explosion', 'DESINTEGRACIÓN MECÁNICA: Las turbinas excedieron el límite de RPM y volaron en pedazos por fuerza centrífuga.');
            }
        );
        return;
    }

    variables.potencia += 150;
    variables.temperatura += 5;

    if (variables.potencia >= 1300) {
        finalizarJuego('explosion', 'DESINTEGRACIÓN MECÁNICA: Las turbinas excedieron el límite de RPM y volaron en pedazos por fuerza centrífuga.');
    } else if (variables.potencia > 1000) {
        actualizarTarjeta('warn', '¡SOBRECARGA ELÉCTRICA!', 'Las turbinas están girando peligrosamente rápido. ¡Frene!');
    } else {
        actualizarTarjeta('warn', 'ACELERANDO', `Aumentando generación eléctrica. Potencia: ${variables.potencia} MWe.`);
    }
    renderUI();
});

// Paso 2: Ventilación Radiactiva
ui.btnPaso2.addEventListener('click', () => {
    if (!variables.simulacionActiva) return;

    // EL SALVADOR: Si las turbinas están locas y lo apaga, se salva
    if (variables.turbinasDescontroladas && variables.ventilacion) {
        variables.turbinasDescontroladas = false;
        variables.ventilacion = false;
        variables.radiacion = 0.15;
        ui.ledValvula2.className = 'led-item alerta';
        ui.btnPaso2.style.background = 'var(--bg-0)';
        ui.btnPaso2.style.borderColor = 'var(--line)';
        ui.zonaEstado.textContent = 'Peligro';
        ui.zonaEstado.style.color = 'var(--ambar)';
        actualizarTarjeta('safe', 'DESCONTROL DETENIDO', 'Cerró la ventilación a tiempo. Turbinas estabilizadas.');
        renderUI();
        return;
    }

    if (variables.pasoActual < 2) {
        lanzarAlertaProtocolo(
            '¡VENTILACIÓN RECHAZADA! Las turbinas giran muy rápido.\n\nPara prender la ventilación debe cumplir:\nTurbinas al mínimo (500 MWe).\nEncender la ventilación ahorita causaría un error catastrófico en las turbinas.',
            () => { // CONSECUENCIA DE SEGUIR DE TODAS FORMAS
                variables.turbinasDescontroladas = true;
                variables.ventilacion = true;
                variables.radiacion = 0.01;
                ui.ledValvula2.className = 'led-item activo';
                ui.btnPaso2.style.background = 'rgba(62, 207, 110, 0.15)';
                ui.btnPaso2.style.borderColor = 'var(--verde)';
                ui.zonaEstado.textContent = 'Normal';
                ui.zonaEstado.style.color = 'var(--verde)';
                actualizarTarjeta('danger', '¡DESCONTROL MECÁNICO!', 'Turbinas acelerando sin control. ¡APAGUE LA VENTILACIÓN RÁPIDO!');
            }
        );
        return;
    }

    if (variables.pasoActual === 2) {
        variables.pasoActual = 3;
        ui.contPaso2.classList.remove('paso-activo');
        ui.btnPaso2.style.opacity = '1';
        ui.contPaso3.classList.add('paso-activo');
        ui.btnEvacuar.removeAttribute('disabled');
        ui.btnAgregar.removeAttribute('disabled');
        ui.btnPaso4.removeAttribute('disabled');
    }

    variables.ventilacion = !variables.ventilacion;

    if (variables.ventilacion) {
        variables.radiacion = 0.01;
        ui.ledValvula2.className = 'led-item activo';
        ui.btnPaso2.style.background = 'rgba(62, 207, 110, 0.15)';
        ui.btnPaso2.style.borderColor = 'var(--verde)';
        ui.zonaEstado.textContent = 'Normal';
        ui.zonaEstado.style.color = 'var(--verde)';
        ui.zonaEstado.style.color = 'var(--verde)';
        actualizarTarjeta('safe', 'VENTILACIÓN ABIERTA', 'Presión liberándose. PASO 3: Inyecte agua para enfriar el núcleo a 150°C o menos.');
    } else {
        variables.radiacion = 0.15;
        ui.ledValvula2.className = 'led-item alerta';
        ui.btnPaso2.style.background = 'var(--bg-0)';
        ui.btnPaso2.style.borderColor = 'var(--line)';
        ui.zonaEstado.textContent = 'Peligro';
        ui.zonaEstado.style.color = 'var(--ambar)';
        actualizarTarjeta('warn', 'VENTILACIÓN CERRADA', '¡Atención! Válvula sellada. Presión atrapada.');
    }
    renderUI();
});

// Paso 3: Control del Agua
ui.btnAgregar.addEventListener('click', () => {
    if (!variables.simulacionActiva) return;

    if (variables.agua === 100) {
        lanzarAlertaProtocolo('¡INYECCIÓN RECHAZADA! El agua está en su punto máximo.\n\nNo es posible ingresar más agua\n¡EVACUE AGUA ANTES DE PODER INGRESAR MÁS!', null);
        return; // El null significa que el botón "Seguir" no aparecerá
    }

    variables.agua = Math.min(variables.agua + 8, 100);
    variables.temperatura = Math.max(variables.temperatura - 22, 50);
    variables.presion = Math.max(variables.presion - 5, 20);
    actualizarTarjeta('safe', 'INYECTANDO AGUA FRÍA', 'Enfriando. Meta: Bajar la temperatura a 150°C manteniendo el agua entre el 40% - 50%.');
    renderUI();
});

ui.btnEvacuar.addEventListener('click', () => {
    if (!variables.simulacionActiva) return;

    if (variables.presion >= 220 || variables.temperatura >= 400) {
        lanzarAlertaProtocolo(
            '¡EVACUACIÓN RECHAZADA! La presión y temperaturas están en su punto crítico\n\nEvacuar ahora causaría el fallo completo del sistema\n¡EVITE EVACUAR EL AGUA EN ESTE MOMENTO!',
            () => { // CONSECUENCIA DE SEGUIR DE TODAS FORMAS
                finalizarJuego('explosion', 'EXPLOSIÓN ESTRUCTURAL: Evacuó el refrigerante en el punto más crítico. La descompresión súbita destruyó el contenedor de la planta.');
            }
        );
        return;
    }

    variables.agua = Math.max(variables.agua - 8, 0);

    if (!variables.ventilacion) {
        variables.presion += 30;
        variables.temperatura += 12;
        actualizarTarjeta('danger', '¡PRESIÓN CRÍTICA!', 'Evacuando líquido sin escape de vapor. Riesgo estructural.');
    } else {
        variables.temperatura = Math.max(variables.temperatura - 10, 50);
        variables.presion = Math.max(variables.presion - 15, 20);
        actualizarTarjeta('warn', 'EVACUANDO AGUA', 'Vapor liberado. Meta: Bajar la temperatura a 150°C manteniendo el agua entre el 40% - 50%.');
    }
    renderUI();
});

// Paso 4: Preparación del Reactor
ui.btnPaso4.addEventListener('click', () => {
    if (!variables.simulacionActiva) return;

    if (variables.reactorApagado && variables.pasoActual === 4) {
        variables.reactorApagado = false;
        variables.potencia = 150;
        variables.temperatura += 40;
        variables.presion += 10;
        variables.tiempo = 0;
        variables.pasoActual = 3;

        ui.btnPaso4.textContent = 'Apagar Reactor';
        ui.btnPaso4.style.background = 'var(--bg-0)';
        ui.btnPaso4.style.borderColor = 'var(--line)';
        ui.btnPaso4.style.color = 'var(--texto)';

        ui.btnTurbinaBajar.removeAttribute('disabled');
        ui.btnTurbinaSubir.removeAttribute('disabled');

        actualizarTarjeta('warn', 'IGNICIÓN CONFIRMADA', 'Núcleo encendido. Gestione potencia, presión y agua.');
    }
    else if (!variables.reactorApagado) {

        if (variables.pasoActual < 3) {
            lanzarAlertaProtocolo(
                '¡SISTEMA BLOQUEADO! Complete los Pasos 1, 2 y estabilice el núcleo (Paso 3) antes de intentar preparar el reactor para el apagado.\n¡APAGAR EL REACTOR EN ESTE MOMENTO CAUSARÍA UN COLAPSO DEL REACTOR QUE NO TENDRÁ SOLUCIÓN!',
                () => { // CONSECUENCIA DE SEGUIR
                    finalizarJuego('explosion', 'COLAPSO SISTÉMICO: Forzó el apagado saltándose los protocolos. Las barras de control se atascaron, la presión subió de golpe y el núcleo explotó.');
                }
            );
            return;
        }

        if (variables.temperatura <= 150 && (variables.agua >= 40 && variables.agua <= 50) && variables.potencia <= 500) {
            variables.pasoActual = 5;
            ui.btnPaso4.style.background = 'rgba(62, 207, 110, 0.15)';
            ui.btnPaso4.style.borderColor = 'var(--verde)';
            ui.btnPaso4.style.color = 'var(--verde)';
            ui.btnPaso4.textContent = 'Reactor Preparado';

            actualizarTarjeta('safe', 'NÚCLEO ESTABILIZADO', 'Secuencia correcta. Presione el Botón de EMERGENCIA (Paso 5) para sellar la planta.');
            ui.btnEmergencia.style.animation = "pulse-danger 1s infinite alternate";
        } else {
            lanzarAlertaProtocolo(
                '¡APAGADO RECHAZADO! El reactor aún es inestable.\n\nPara preparar el apagado debe cumplir:\n1. Turbinas al mínimo (500 MWe).\n2. Temperatura en 150°C o menos.\n3. Nivel entre el 40% - 50%.',
                () => { // CONSECUENCIA DE SEGUIR
                    finalizarJuego('explosion', 'FUSIÓN DEL NÚCLEO: Intentó apagar un reactor inestable. La alta temperatura fundió el sistema de contención inmediatamente.');
                }
            );
        }
    }
    renderUI();
});

// --- 6. BOTÓN DE EMERGENCIA (SELLO Y REINICIO TOTAL) ---
let tiempoPresionado;
let conteoRegresivo;

ui.btnEmergencia.addEventListener('mousedown', () => {
    if (!variables.simulacionActiva) return;

    if (variables.pasoActual !== 5 && !variables.reactorApagado) {
        lanzarAlertaProtocolo(
            '¡ACCESO DENEGADO! El botón de EMERGENCIA (Paso 5) es el último recurso. Solo debe presionarlo cuando el sistema lo indique tras completar el Paso 4.\n\nPresionarlo ahora causaría un colapso catastrófico.',
            () => { // CONSECUENCIA DE SEGUIR
                finalizarJuego('explosion', 'SCRAM CATASTRÓFICO: Activar el protocolo de emergencia sin estabilizar la planta desencadenó una detonación incontrolable del reactor.');
            }
        );
        return;
    }

    let restante = 3;
    ui.btnEmergencia.querySelector('.instruccion-emergencia').textContent = `Sostener: ${restante}s`;

    conteoRegresivo = setInterval(() => {
        restante--;
        if (restante >= 0) {
            ui.btnEmergencia.querySelector('.instruccion-emergencia').textContent = `Sostener: ${restante}s`;
        }
    }, 1000);

    tiempoPresionado = setTimeout(() => {
        clearInterval(conteoRegresivo);
        ui.btnEmergencia.style.animation = "none";

        if (variables.reactorApagado) {
            // ==========================================
            // REINICIO TOTAL: VOLVER A PARÁMETROS INICIALES
            // ==========================================

            // 1. Restaurar Física
            variables.potencia = 950;
            variables.agua = 64;
            variables.temperatura = 312;
            variables.presion = 152;
            variables.radiacion = 0.08;
            variables.ventilacion = false;
            variables.pasoActual = 1;
            detenerCronometro();
            variables.tiempo = 0;
            variables.tiempoAguaBaja = 0;
            variables.reactorApagado = false;
            variables.turbinasDescontroladas = false;

            // 2. Restaurar Interfaz
            ui.btnEmergencia.style.background = "";
            ui.btnEmergencia.style.borderColor = "";
            ui.btnEmergencia.querySelector('.instruccion-emergencia').textContent = "Mantener 3s";

            ui.btnPaso4.textContent = 'Apagar Reactor';
            ui.btnPaso4.style.background = 'var(--bg-0)';
            ui.btnPaso4.style.borderColor = 'var(--line)';
            ui.btnPaso4.style.color = 'var(--texto)';

            ui.btnPaso2.style.background = 'var(--bg-0)';
            ui.btnPaso2.style.borderColor = 'var(--line)';
            ui.btnPaso2.style.opacity = ''; // Vuelve al estilo inactivo de CSS

            // 3. Reactivar Paso 1 visualmente
            ui.contPaso1.classList.add('paso-activo');
            ui.contPaso2.classList.remove('paso-activo');
            ui.contPaso3.classList.remove('paso-activo');

            // 4. Restaurar LEDs
            ui.ledValvula2.className = 'led-item alerta';
            ui.zonaEstado.textContent = 'Normal';
            ui.zonaEstado.style.color = 'var(--verde)';

            actualizarTarjeta('safe', 'PLANTA REINICIADA', 'El sistema ha vuelto a sus parámetros iniciales. Todo opera con normalidad.');
            renderUI();

        } else if (variables.pasoActual === 5) {
            // APAGADO EXITOSO Y MODO REPOSO
            variables.reactorApagado = true;
            variables.potencia = 0;
            variables.pasoActual = 6;

            ui.btnPaso4.textContent = 'Apagado';
            ui.btnPaso4.style.background = 'var(--bg-0)';
            ui.btnPaso4.style.borderColor = 'var(--line)';
            ui.btnPaso4.style.color = 'var(--texto)';

            ui.btnEmergencia.querySelector('.instruccion-emergencia').textContent = "Encender Planta";
            ui.btnEmergencia.style.background = "radial-gradient(circle at 35% 30%, #f2b544, var(--ambar) 60%, #a67c00 100%)";
            ui.btnEmergencia.style.borderColor = "#a67c00";

            actualizarTarjeta('safe', 'SISTEMA APAGADO', `Reactor en reposo. Para encender: Mantenga el botón amarillo 3s para reiniciar el sistema.`);
            renderUI();
        }
    }, 3000);
});

function cancelarPresion() {
    if (!variables.simulacionActiva) return;
    clearTimeout(tiempoPresionado);
    clearInterval(conteoRegresivo);

    // El texto vuelve a su estado dependiendo de si la planta está apagada o prendida
    let textoOriginal = variables.reactorApagado ? "Encender Planta (3s)" : "Mantener 3s";
    ui.btnEmergencia.querySelector('.instruccion-emergencia').textContent = textoOriginal;
}

ui.btnEmergencia.addEventListener('mouseup', cancelarPresion);
ui.btnEmergencia.addEventListener('mouseleave', cancelarPresion);

// --- FUNCIÓN INTELIGENTE PARA ALERTAS EMERGENTES ---
function lanzarAlertaProtocolo(mensaje, accionSeguir) {
    variables.simulacionActiva = false;

    ui.modalOverlay.classList.remove('oculto');
    ui.modalContenido.className = 'modal-peligro';
    ui.modalTitulo.textContent = '⚠️ VIOLACIÓN DE PROTOCOLO';
    ui.modalMensaje.textContent = mensaje;

    ui.btnReiniciar.style.display = 'none';
    ui.btnEntendido.style.display = 'inline-block';

    // Mostramos u ocultamos "SEGUIR DE TODAS FORMAS" dependiendo si enviamos castigo o no (ej: El agua al 100% no tiene castigo, solo bloquea)
    if (accionSeguir) {
        ui.btnSeguir.style.display = 'inline-block';

        // Le asignamos dinámicamente la función catastrófica a este clic
        ui.btnSeguir.onclick = () => {
            ui.modalOverlay.classList.add('oculto');
            ui.btnEntendido.style.display = 'none';
            ui.btnSeguir.style.display = 'none';
            ui.btnReiniciar.style.display = 'inline-block';
            variables.simulacionActiva = true;
            accionSeguir(); // <- AQUÍ EXPLOTA TODO SEGÚN EL BOTÓN
        };
    } else {
        ui.btnSeguir.style.display = 'none';
    }
}

// Botón ENTENDIDO cierra pacíficamente
ui.btnEntendido.addEventListener('click', () => {
    ui.modalOverlay.classList.add('oculto');
    ui.btnEntendido.style.display = 'none';
    ui.btnSeguir.style.display = 'none';
    ui.btnReiniciar.style.display = 'inline-block';

    variables.simulacionActiva = true;
    actualizarTarjeta('warn', 'REANUDANDO PROTOCOLO', 'Siga el orden estricto de los pasos indicados.');
});

// --- RESOLUCIÓN DE FIN DE JUEGO ---
function finalizarJuego(resultado, mensaje) {
    variables.simulacionActiva = false;
    clearInterval(cronometroInterval);
    clearInterval(bucleSimulacion);
    document.body.style.animation = "none";

    const botonesJuego = document.querySelectorAll('button');
    botonesJuego.forEach(btn => {
        if (btn.id !== 'btn-reiniciar' && btn.id !== 'btn-entendido' && btn.id !== 'btn-seguir') btn.disabled = true;
    });

    try {
        ui.modalOverlay.classList.remove('oculto');
        ui.modalMensaje.textContent = mensaje;
        ui.modalContenido.className = '';

        // Solo el botón de reiniciar es válido al morir o ganar
        ui.btnEntendido.style.display = 'none';
        ui.btnSeguir.style.display = 'none';
        ui.btnReiniciar.style.display = 'inline-block';

        if (resultado === 'explosion') {
            document.body.style.background = "#2a0808";
            actualizarTarjeta('danger', 'CRITICAL MELTDOWN', 'Conexión perdida con la planta...');
            ui.modalContenido.classList.add('modal-peligro');
            ui.modalTitulo.textContent = '💥 FALLO CATASTRÓFICO';
        } else if (resultado === 'exito') {
            document.body.style.background = "#092414";
            actualizarTarjeta('safe', 'MISIÓN CUMPLIDA', 'El reactor está asegurado.');
            ui.modalContenido.classList.add('modal-exito');
            ui.modalTitulo.textContent = '🎉 APAGADO SEGURO';
        }
    } catch (error) {
        alert(resultado.toUpperCase() + "\n\n" + mensaje);
    }
}

// Inicializar la interfaz estática
iniciarSimulacionFisica();