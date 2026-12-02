/* ============================================================
   PAPELITO - lógica (etapa 4: sincronizado con Firebase)

   La app habla con un objeto "almacen" que tiene 4 operaciones:
     escuchar(cb)  -> avisa cada vez que la lista cambia
     agregar(item) -> suma un ítem
     cambiar(id, cambios) -> modifica un ítem
     borrar(id)    -> saca un ítem
   Desde la etapa 4 ese objeto viene de almacen-firebase.js (Firestore).
   Como el resto del código solo usa esas 4 operaciones, no hizo falta
   tocar nada de la lógica de la lista.
   ============================================================ */

/* ---------- Configuración ---------- */

// Nombres que se muestran en la lista y en el cartel de "¿Quién sos?".
const NOMBRES = { m: 'Sandra', yo: 'Emanuel' };

const TEXTO_URGENTE = '¡hoy!';
const SEGUNDOS_AVISO = 6;        // cuánto dura el cartel "Deshacer"
const UMBRAL_DESLIZAR = 90;      // píxeles hacia la izquierda para borrar
const MS_APRETAR = 700;          // tiempo de "mantener apretado" para borrar

/* ---------- Elementos de la página ---------- */

const formulario = document.querySelector('#formulario');
const entrada = document.querySelector('#entrada');
const listaPendientes = document.querySelector('#lista');
const listaComprados = document.querySelector('#comprados');
const textoVacio = document.querySelector('#vacio');
const sugerencias = document.querySelector('#sugerencias');
const btnLimpiar = document.querySelector('#btn-limpiar');
const btnCopiar = document.querySelector('#btn-copiar');
const aviso = document.querySelector('#aviso');
const avisoTexto = document.querySelector('#aviso-texto');
const avisoDeshacer = document.querySelector('#aviso-deshacer');
const dialogoQuien = document.querySelector('#quien');
const personas = document.querySelector('.personas');
const btnCompartir = document.querySelector('#btn-compartir');
const dialogoCasa = document.querySelector('#casa');
const btnCrearCasa = document.querySelector('#btn-crear-casa');
const formCodigo = document.querySelector('#form-codigo');
const entradaCodigo = document.querySelector('#entrada-codigo');
const errorCodigo = document.querySelector('#error-codigo');

/* ---------- Almacén (se crea cuando sabemos cuál es la casa) ---------- */

let almacen = null;

/* ---------- Código de casa ---------- */

// Alfabeto sin letras parecidas (sin 0/o, 1/l/i) para poder dictarlo por teléfono si hace falta
const ALFABETO = 'abcdefghjkmnpqrstuvwxyz23456789';

// 24 caracteres al azar con el generador seguro del navegador: ~119 bits.
// Imposible de adivinar. Este código ES la "llave" de la lista.
function generarCodigoCasa() {
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    return Array.from(bytes, (b) => ALFABETO[b % ALFABETO.length]).join('');
}

// Acepta un link completo (…?casa=XXXX) o el código pelado
function extraerCodigo(texto) {
    const t = texto.trim();
    const deLink = t.match(/[?&]casa=([a-z0-9]+)/i);
    const codigo = (deLink ? deLink[1] : t).toLowerCase();
    return /^[a-z0-9]{20,64}$/.test(codigo) ? codigo : null;
}

function linkDeLaCasa() {
    const url = new URL(location.href);
    url.search = '?casa=' + casa;
    url.hash = '';
    return url.toString();
}

/* ---------- Estado ---------- */

let items = [];               // copia de lo que hay en el almacén
let ultimosBorrados = [];     // para "Deshacer"
let temporizadorAviso = null;
let ignorarClick = false;     // para no tachar un ítem después de deslizarlo

// Quién soy: 'm' (mamá) o 'yo'. Se guarda en este celular.
let quienSoy = localStorage.getItem('papelito:quien');

// Código de la casa (de qué lista soy). Primero miramos el link (?casa=XXXX),
// si no hay, lo que guardamos la última vez en este celular.
let casa = extraerCodigo(new URLSearchParams(location.search).get('casa') || '') || localStorage.getItem('papelito:casa');

/* ---------- Utilidades ---------- */

function nuevoId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

// "Papel Higiénico " y "papel higienico" cuentan como el mismo ítem:
// pasamos a minúsculas, sacamos tildes y espacios de más.
function normalizar(texto) {
    return texto
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/\s+/g, ' ');
}

function capitalizar(texto) {
    return texto.charAt(0).toUpperCase() + texto.slice(1);
}

// Muestra "Yo" si lo anoté yo, o el nombre de la otra persona
function nombreAutor(autor) {
    if (autor === quienSoy) return 'Yo';
    return NOMBRES[autor] || '';
}

/* ---------- Dibujar la lista ---------- */

function crearItem(item) {
    const li = document.createElement('li');
    li.className = 'item';
    li.dataset.id = item.id;
    if (item.urgente && !item.comprado) li.classList.add('item--urgente');
    if (item.comprado) li.classList.add('item--comprado');

    const check = document.createElement('span');
    check.className = 'check' + (item.comprado ? ' check--ok' : '');
    check.setAttribute('aria-hidden', 'true');

    const texto = document.createElement('span');
    texto.className = 'item__texto';
    texto.textContent = item.texto; // textContent: seguro, no interpreta HTML

    li.append(check, texto);

    if (item.urgente && !item.comprado) {
        const hoy = document.createElement('span');
        hoy.className = 'item__hoy';
        hoy.textContent = TEXTO_URGENTE;
        li.append(hoy);
    }

    const autor = document.createElement('span');
    autor.className = 'item__autor';
    autor.textContent = nombreAutor(item.autor);
    li.append(autor);

    // Botón "!" para marcar urgente (solo en los pendientes)
    if (!item.comprado) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-urgente' + (item.urgente ? ' btn-urgente--on' : '');
        btn.textContent = '!';
        btn.setAttribute('aria-label', item.urgente ? 'Quitar urgente' : 'Marcar urgente');
        btn.addEventListener('click', (e) => {
            e.stopPropagation(); // que no tache el ítem
            almacen.cambiar(item.id, { urgente: !item.urgente });
        });
        li.append(btn);
    }

    activarGestos(li, item);
    li.addEventListener('click', () => {
        if (ignorarClick) return;
        // Tocar = tachar / destachar
        almacen.cambiar(item.id, { comprado: !item.comprado });
    });

    return li;
}

function dibujar() {
    // Pendientes: urgentes primero; dentro de cada grupo, el más viejo primero
    const pendientes = items
        .filter((i) => !i.comprado)
        .sort((a, b) => Number(!!b.urgente) - Number(!!a.urgente) || a.creado - b.creado);
    // Comprados: abajo, en el orden en que se anotaron
    const comprados = items.filter((i) => i.comprado).sort((a, b) => a.creado - b.creado);

    listaPendientes.replaceChildren(...pendientes.map(crearItem));
    listaComprados.replaceChildren(...comprados.map(crearItem));

    textoVacio.hidden = pendientes.length > 0 || comprados.length > 0;
    btnLimpiar.hidden = comprados.length === 0;
    btnCopiar.hidden = pendientes.length === 0;

    // Círculos de arriba: marco el mío
    document.querySelector('.persona--m').classList.toggle('persona--soy', quienSoy === 'm');
    document.querySelector('.persona--yo').classList.toggle('persona--soy', quienSoy === 'yo');
}

/* ---------- Agregar ---------- */

function agregarTexto(textoCrudo) {
    const limpio = textoCrudo.trim().replace(/\s+/g, ' ');
    if (!limpio) return false; // no agregamos vacíos
    if (!almacen) return false; // todavía no hay casa elegida

    // ¿Ya está? Si sí, no duplicamos: lo resaltamos
    const clave = normalizar(limpio);
    const existente = items.find((i) => normalizar(i.texto) === clave);
    if (existente) {
        if (existente.comprado) {
            // Estaba tachado: lo vuelvo a la lista de pendientes
            almacen.cambiar(existente.id, { comprado: false });
        }
        resaltar(existente.id);
        mostrarAviso('Ya estaba: ' + existente.texto);
        return false;
    }

    almacen.agregar({
        id: nuevoId(),
        texto: capitalizar(limpio),
        comprado: false,
        urgente: false,
        autor: quienSoy,
        creado: Date.now(),
    });
    return true;
}

// Hace "parpadear" un ítem. Espera un instante porque dibujar() recrea el <li>.
function resaltar(id) {
    setTimeout(() => {
        const li = document.querySelector('[data-id="' + id + '"]');
        if (!li) return;
        li.scrollIntoView({ block: 'center', behavior: 'smooth' });
        li.classList.remove('item--resaltado');
        void li.offsetWidth; // truco para reiniciar la animación
        li.classList.add('item--resaltado');
    }, 30);
}

formulario.addEventListener('submit', (evento) => {
    evento.preventDefault();
    if (agregarTexto(entrada.value)) entrada.value = '';
    else if (!entrada.value.trim()) entrada.value = '';
    entrada.focus();
});

// Imanes de sugerencias: un toque agrega
sugerencias.addEventListener('click', (e) => {
    const chip = e.target.closest('.iman-chip');
    if (chip) agregarTexto(chip.textContent);
});

/* ---------- Borrar (deslizar / mantener apretado) + Deshacer ---------- */

function borrarConAviso(listaDeItems, mensaje) {
    ultimosBorrados = listaDeItems;
    listaDeItems.forEach((i) => almacen.borrar(i.id));
    mostrarAviso(mensaje, true);
}

function activarGestos(li, item) {
    let x0 = null;
    let y0 = 0;
    let dx = 0;
    let deslizando = false;
    let temporizador = null;

    function reiniciar() {
        clearTimeout(temporizador);
        x0 = null;
        deslizando = false;
        li.style.transition = 'transform .2s, opacity .2s';
        li.style.transform = '';
        li.style.opacity = '';
    }

    li.addEventListener('pointerdown', (e) => {
        if (e.target.closest('.btn-urgente')) return;
        x0 = e.clientX;
        y0 = e.clientY;
        dx = 0;
        li.style.transition = 'none';
        // Mantener apretado: borra
        temporizador = setTimeout(() => {
            ignorarClick = true;
            setTimeout(() => (ignorarClick = false), 400);
            borrarConAviso([item], 'Borraste "' + item.texto + '"');
        }, MS_APRETAR);
    });

    li.addEventListener('pointermove', (e) => {
        if (x0 === null) return;
        dx = e.clientX - x0;
        const dy = e.clientY - y0;
        // Si se mueve, ya no es "mantener apretado"
        if (Math.abs(dx) > 8 || Math.abs(dy) > 8) clearTimeout(temporizador);
        if (!deslizando && dx < -10 && Math.abs(dx) > Math.abs(dy)) {
            deslizando = true;
            li.setPointerCapture(e.pointerId);
        }
        if (deslizando) {
            const x = Math.min(0, dx);
            li.style.transform = 'translateX(' + x + 'px)';
            li.style.opacity = String(Math.max(0.25, 1 - Math.abs(x) / 220));
        }
    });

    li.addEventListener('pointerup', () => {
        if (x0 === null) return;
        const borrar = deslizando && dx < -UMBRAL_DESLIZAR;
        if (deslizando) {
            ignorarClick = true;
            setTimeout(() => (ignorarClick = false), 400);
        }
        if (borrar) {
            clearTimeout(temporizador);
            borrarConAviso([item], 'Borraste "' + item.texto + '"');
        } else {
            reiniciar();
        }
    });

    li.addEventListener('pointercancel', reiniciar);
    li.addEventListener('pointerleave', () => {
        if (!deslizando) reiniciar();
    });
}

/* ---------- Cartel con "Deshacer" ---------- */

function mostrarAviso(mensaje, conDeshacer) {
    clearTimeout(temporizadorAviso);
    avisoTexto.textContent = mensaje;
    avisoDeshacer.hidden = !conDeshacer;
    aviso.hidden = false;
    temporizadorAviso = setTimeout(() => {
        aviso.hidden = true;
        ultimosBorrados = [];
    }, SEGUNDOS_AVISO * 1000);
}

avisoDeshacer.addEventListener('click', () => {
    // Volvemos a agregar lo que se borró (con sus mismos datos)
    ultimosBorrados.forEach((i) => almacen.agregar(i));
    ultimosBorrados = [];
    clearTimeout(temporizadorAviso);
    aviso.hidden = true;
});

/* ---------- Limpiar comprados ---------- */

btnLimpiar.addEventListener('click', () => {
    const comprados = items.filter((i) => i.comprado);
    if (comprados.length === 0) return;
    borrarConAviso(comprados, comprados.length === 1 ? 'Limpiaste 1 comprado' : 'Limpiaste ' + comprados.length + ' comprados');
});

/* ---------- Copiar lista (para WhatsApp) ---------- */

function textoParaCopiar() {
    const pendientes = items
        .filter((i) => !i.comprado)
        .sort((a, b) => Number(!!b.urgente) - Number(!!a.urgente) || a.creado - b.creado);
    const lineas = pendientes.map((i) => '• ' + i.texto + (i.urgente ? ' (¡hoy!)' : ''));
    return '🛒 Falta comprar:\n' + lineas.join('\n');
}

btnCopiar.addEventListener('click', async () => {
    const texto = textoParaCopiar();
    try {
        await navigator.clipboard.writeText(texto);
    } catch (e) {
        // Plan B para navegadores que no dejan usar el portapapeles directo
        const area = document.createElement('textarea');
        area.value = texto;
        document.body.append(area);
        area.select();
        document.execCommand('copy');
        area.remove();
    }
    mostrarAviso('Lista copiada. ¡Pegala en WhatsApp!');
});

/* ---------- ¿Quién sos? ---------- */

function elegirQuien(valor) {
    quienSoy = valor;
    localStorage.setItem('papelito:quien', valor);
    dialogoQuien.hidden = true;
    dibujar();
}

function preguntarQuien() {
    dialogoQuien.querySelector('[data-quien="m"]').textContent = 'Soy ' + NOMBRES.m;
    dialogoQuien.querySelector('[data-quien="yo"]').textContent = 'Soy ' + NOMBRES.yo;
    dialogoQuien.hidden = false;
}

dialogoQuien.addEventListener('click', (e) => {
    const boton = e.target.closest('[data-quien]');
    if (boton) elegirQuien(boton.dataset.quien);
});

// Tocar los círculos de arriba permite cambiar de persona
personas.addEventListener('click', preguntarQuien);

/* ---------- Compartir la lista ---------- */

async function compartir() {
    const link = linkDeLaCasa();
    const mensaje = 'Anotá lo que falta del súper en nuestro Papelito:';
    // En iPhone abre la hoja de compartir (WhatsApp, Mensajes…)
    if (navigator.share) {
        try {
            await navigator.share({ title: 'Papelito', text: mensaje, url: link });
            return;
        } catch (e) {
            if (e.name === 'AbortError') return; // cerró la hoja, no pasa nada
        }
    }
    try {
        await navigator.clipboard.writeText(link);
        mostrarAviso('Link copiado. ¡Mandalo por WhatsApp!');
    } catch (e) {
        window.prompt('Copiá este link y mandalo:', link);
    }
}

btnCompartir.addEventListener('click', compartir);

/* ---------- Elegir / crear la casa ---------- */

btnCrearCasa.addEventListener('click', () => {
    const nueva = generarCodigoCasa();

    // Si ya habías anotado cosas en este celu (etapas anteriores), las llevo a la lista nueva
    let viejos = [];
    try {
        viejos = JSON.parse(localStorage.getItem('papelito:items')) || [];
    } catch (e) {}

    const listo = entrarACasa(nueva);

    // Se llama acá, dentro del toque, porque iPhone solo deja compartir en respuesta a un toque
    compartir();

    // Cuando la conexión está lista, subo lo que había anotado antes
    listo.then(() => {
        if (!almacen) return;
        viejos.forEach((i) => almacen.agregar(i));
        localStorage.removeItem('papelito:items');
    });
});

formCodigo.addEventListener('submit', (e) => {
    e.preventDefault();
    const codigo = extraerCodigo(entradaCodigo.value);
    if (!codigo) {
        errorCodigo.hidden = false;
        return;
    }
    entrarACasa(codigo);
});

// Deja todo listo para trabajar con una casa
function entrarACasa(codigo) {
    casa = codigo;
    localStorage.setItem('papelito:casa', casa);

    // Dejo el código en la barra de direcciones: así, si "Agregan a inicio"
    // desde Safari, la app instalada ya trae el código de la casa.
    history.replaceState(null, '', linkDeLaCasa());

    dialogoCasa.hidden = true;
    if (!quienSoy) preguntarQuien();
    return conectar();
}

// Carga el código de Firebase solo cuando hace falta y empieza a escuchar
async function conectar() {
    try {
        const { crearAlmacenFirebase } = await import('./almacen-firebase.js');
        almacen = crearAlmacenFirebase(casa);
        almacen.escuchar(
            (lista) => {
                items = lista;
                dibujar();
            },
            (error) => {
                console.error(error);
                mostrarAviso('No se pudo leer la lista. Revisá la conexión.');
            }
        );
    } catch (e) {
        console.error(e);
        mostrarAviso('No se pudo conectar. Probá con internet.');
    }
}

/* ---------- Arranque ---------- */

dibujar();
if (casa) {
    // Ya tengo casa (por el link o porque la guardé antes): me conecto directo
    localStorage.setItem('papelito:casa', casa);
    conectar();
    if (!quienSoy) preguntarQuien();
} else {
    // Primera vez: elegir entre crear lista o entrar con un código
    dialogoCasa.hidden = false;
}
