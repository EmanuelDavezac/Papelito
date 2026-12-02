# Papelito 🧲

Lista del súper compartida, como un papelito en la heladera. Uno anota, el otro lo ve al instante.

HTML + CSS + JavaScript puro. Firebase (Firestore + auth anónima) para sincronizar. Vercel para publicarla.

## Archivos

| Archivo | Para qué sirve |
|---|---|
| `index.html` | Estructura de la página y meta tags de iPhone |
| `style.css` | Diseño (claro y oscuro) |
| `app.js` | Lógica: agregar, tachar, borrar, deshacer, compartir… |
| `almacen-firebase.js` | Habla con Firestore (guardar, leer en vivo) |
| `firebase-config.js` | Los datos de tu proyecto Firebase |
| `firestore.rules` | Reglas de seguridad (se pegan en la consola de Firebase) |
| `manifest.json`, `icons/` | Para "Agregar a pantalla de inicio" |
| `sw.js` | Hace que abra aunque no haya señal |

---

## 1. Probar en tu compu

Los módulos de JavaScript no funcionan abriendo el archivo con doble clic. Hace falta un servidor local:

```bash
cd papelito
python -m http.server 8000
```

Abrí <http://localhost:8000>. (Si ves una versión vieja, recargá forzado: `Ctrl+Shift+R`.)

---

## 2. Crear el proyecto en Firebase

> Si ya lo hiciste, saltá al paso 2.4: lo único obligatorio que falta son las **reglas**.

### 2.1 Proyecto
1. Entrá a <https://console.firebase.google.com> con tu cuenta de Google.
2. **Crear un proyecto** → ponele nombre (ej. `papelito`) → Google Analytics lo podés desactivar → **Crear proyecto**.

### 2.2 App web
1. En la página del proyecto, tocá el ícono **`</>` (Web)**.
2. Apodo: `papelito` → **Registrar app**. (No hace falta "Firebase Hosting".)
3. Te muestra un bloque `const firebaseConfig = { ... }`. **Copialo.**

### 2.3 Dónde pegar la config
Abrí `firebase-config.js` y reemplazá los valores dentro de `firebaseConfig` por los tuyos. Mantené el `export const` del principio.

> Esos datos **no son secretos**: Firebase está hecho para que vayan en el navegador. Lo que protege tus datos son las reglas (paso 2.5) y el código de casa largo.

### 2.4 Firestore (la base de datos)
1. Menú izquierdo → **Compilación (Build) → Firestore Database** → **Crear base de datos**.
2. Ubicación: elegí una cercana (ej. `southamerica-east1`, São Paulo). **No se puede cambiar después.**
3. Modo: **Producción** (bloqueado por defecto; lo abrimos con nuestras reglas).

### 2.5 Reglas de seguridad ⚠️ (obligatorio)
1. En Firestore → pestaña **Reglas**.
2. Borrá todo lo que haya y pegá el contenido de `firestore.rules`.
3. Tocá **Publicar**.

Qué hacen: solo usuarios autenticados (los anónimos cuentan) pueden leer y escribir, y solo en `casas/{código}/items`, con el código de casa de 20+ caracteres. Cualquier otra ruta queda bloqueada, así nadie puede listar todas las casas. Además validan que cada ítem tenga la forma esperada.

> **Límite a saber:** quien tenga el código de casa puede leer y escribir esa lista. Por eso el código es largo y aleatorio: no lo publiques en redes. Para una lista del súper, es suficiente.

### 2.6 Autenticación anónima
1. Menú izquierdo → **Compilación → Authentication** → **Comenzar**.
2. Pestaña **Sign-in method** → **Anónimo** → activar → **Guardar**.

### 2.7 Dominios autorizados (después del deploy)
Authentication → **Settings** → **Dominios autorizados** → **Agregar dominio** → pegá el de Vercel (ej. `papelito.vercel.app`). `localhost` ya viene.

---

## 3. Deploy en Vercel

Es un sitio estático: no necesita build.

### Opción A: con GitHub (recomendada)
1. Subí la carpeta `papelito` a un repositorio de GitHub.
2. Entrá a <https://vercel.com> → **Add New → Project** → importá el repositorio.
3. **Framework Preset:** `Other`. Dejá **Build Command** y **Output Directory** vacíos.
4. **Deploy**. Te da una URL tipo `https://papelito-xxxx.vercel.app`.
5. Cada vez que hagas `git push`, se actualiza sola.

### Opción B: con la terminal
```bash
npm i -g vercel
cd papelito
vercel          # primera vez: respondé las preguntas (framework: Other)
vercel --prod   # publicar en producción
```

Después del deploy, hacé el **paso 2.7** (dominio autorizado).

---

## 4. Usarla (tú y tu mamá)

1. **Vos**, desde el iPhone, abrí la URL de Vercel en **Safari** → **Crear nuestra lista**.
2. Se abre la hoja de compartir: mandale el link a Sandra por WhatsApp. (Tiene la forma `https://…/?casa=XXXXXXXX…`. Ese código es la llave de la lista.)
3. **Tu mamá** abre el link en **Safari** → elige "Soy Sandra".
4. **Muy importante, los dos:** *con el link abierto*, tocar **Compartir (⬆️) → Agregar a pantalla de inicio**.
   En iPhone la app instalada tiene su propio almacenamiento, separado de Safari. Si se instala desde el link con `?casa=…`, ya trae el código de casa. Si la instalaran desde la página sin código, les pedirá crear una lista o pegar el link.
5. Desde ahí se abre como app, a pantalla completa.

**Si alguien perdió el acceso:** abrí la app → "Compartir" te da de nuevo el link. Si abre la pantalla de bienvenida, pegá el link o solo el código.

---

## 5. Cómo usarla

- **Anotar:** escribí y tocá **Anotar** (o Enter). Los imanes de colores agregan con un toque.
- **Tachar:** tocá el ítem. Los comprados bajan.
- **Urgente:** tocá el **!** de la derecha: sube y muestra "¡hoy!".
- **Borrar:** deslizá el ítem hacia la izquierda, o mantenelo apretado. Tenés unos segundos para **Deshacer**.
- **Limpiar comprados / Copiar lista / Compartir:** los links debajo del papelito.
- **Cambiar de persona:** tocá los círculos **M / Yo** de arriba.

Los nombres que se muestran (Sandra y Emanuel) están en `NOMBRES`, al principio de `app.js`.

---

## 6. Problemas comunes

| Síntoma | Causa probable |
|---|---|
| "Missing or insufficient permissions" | No publicaste las reglas (2.5) o no activaste el login anónimo (2.6) |
| `auth/operation-not-allowed` | Falta activar **Anónimo** (2.6) |
| `auth/unauthorized-domain` | Falta agregar el dominio de Vercel (2.7) |
| Veo una versión vieja de la app | Recarga forzada; o cerrar la app y abrirla de nuevo (el service worker se actualiza al abrir con internet) |
| Cambié `sw.js` o la lista de archivos y no se nota | Subí el número de `CACHE` en `sw.js` (`papelito-v2` → `v3`) |
| No se ve lo que anota la otra persona | ¿Tienen **el mismo** código de casa? Comparen el `?casa=` del link de "Compartir" |
| En el súper sin señal | Se ve la lista guardada; lo que anotes se sube solo cuando vuelva internet |
