# AI_MEMORY.md — Black Dragon TV (Memoria Técnica Persistente)

> **Propósito:** Este archivo es la memoria técnica persistente para agentes de IA (Antigravity / Gemini) que trabajen en **Black Dragon TV**. Debe actualizarse automáticamente tras cada cambio arquitectónico, nueva funcionalidad o corrección de bug relevante.

---

## 1. Stack Tecnológico, Versiones y Entorno (Windows 11)

- **Runtime local verificado:** Node.js `v24.19.0`, npm `11.17.0` en Windows 11.
- **Framework:** React `^18.3.1` + React DOM `^18.3.1` + TypeScript `^5.6.3`.
- **Bundler:** Vite `^6.0.7` con `@vitejs/plugin-react-swc ^3.8.0` (evita dependencias rotas de Babel y acelera la compilación).
- **Estilos e Iconos:** Tailwind CSS `^3.4.17` (`postcss`, `autoprefixer`) + `lucide-react ^0.468.0`. Sin librerías de UI pesadas.
- **Motor de Video:** `hls.js ^1.5.18` conectado a una etiqueta `<video>` nativa HTML5 (con soporte nativo fallback para Safari/iOS `application/vnd.apple.mpegurl`).
- **Solución al bloqueo de Rollup en Windows 11:**
  - En Windows 11, los binarios nativos de Rollup (`@rollup/rollup-win32-x64-msvc`) suelen fallar al instalarse o ejecutarse.
  - Solución aplicada en `package.json`:
    - `@rollup/wasm-node ^4.69.3` incluido explícitamente en `devDependencies`.
    - `overrides`: `{ "rollup": "npm:@rollup/wasm-node@^4.69.3" }` para forzar a Vite/Rollup a usar el motor WebAssembly portátil en Windows sin depender de binarios nativos.
- **Despliegue:** 100% estático en cliente para **Vercel** (`vercel.json` con cabeceras de seguridad y rewrite SPA).
- **Repositorio remoto:** `https://github.com/Eccy405/tv.git`.

---

## 2. Reglas Inquebrantables de Seguridad y Privacidad

1. **Solo HTTPS (`https://`):**
   - Toda URL de stream (tanto de `iptv-org` como de listas M3U locales o entradas manuales) DEBE validarse con `new URL(url)` y `protocol === 'https:'`.
   - Cualquier URL `http://` o protocolo distinto se descarta silenciosamente para evitar errores de Mixed Content.
2. **Cero Peticiones a Terceros (No External Logos / No Trackers):**
   - **NUNCA** renderizar `<img src={channel.logo}>` ni cargar fuentes, imágenes, scripts o analytics de terceros.
   - Los avatares de los canales se generan localmente de forma determinista con iniciales del canal, icono de categoría de `lucide-react` y degradados oscuros con acentos púrpura (`src/components/ChannelBadge.tsx` / `ChannelGuide.tsx`).
3. **Procesamiento M3U 100% Cliente:**
   - La importación de archivos `.m3u` / `.m3u8` usa `FileReader` en el navegador y la importación por URL remota usa `fetch` directo en cliente (solo HTTPS, rechazando HTTP y filtrando entradas NSFW). Nada se sube a servidores externos.
4. **Filtro NSFW Estricto:**
   - Se excluye cualquier canal de `iptv-org` con `is_nsfw: true`.
5. **Cabeceras de Seguridad en `vercel.json`:**
   - `Content-Security-Policy`: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' https: blob:; connect-src 'self' https:; worker-src 'self' blob:; font-src 'self' data:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`
   - `X-Frame-Options: DENY`
   - `X-Content-Type-Options: nosniff`
   - `Referrer-Policy: no-referrer`
   - `Permissions-Policy: camera=(), microphone=(), geolocation=()`

---

## 3. Identidad Visual ("Black Dragon" Dark Theme)

- **Fondo principal:** Negro obsidiana `#09090b` / `#0d0d12`.
- **Tarjetas / Paneles:** Gris carbón oscuro `#12121a` con bordes `#1f1f2e`.
- **Tipografía:** Blanco humo `#f4f4f5`, texto secundario `#a1a1aa`, fuente del sistema + monospace para indicadores de señal/canal.
- **Acentos:** Púrpura neón `#9333ea` (`purple-600`) y violeta brillante `#a855f7` (`purple-500`), con resplandores sutiles `shadow-purple-500/20`.
- **Logo:** `src/components/DragonLogo.tsx` — SVG inline minimalista de dragón negro estilizado con ojos y detalles brillantes en púrpura. Mismo diseño replicado en `public/favicon.svg`.
- **Responsive (Mobile-First):**
  - **Escritorio (`lg:`):** Reproductor 16:9 panorámico a la izquierda/centro + barra de controles estilo TV/consola, y sidebar de Zapping fijo a la derecha.
  - **Móvil:** Reproductor sticky arriba y guía de canales navegable debajo.

---

## 4. Arquitectura de Componentes y Servicios

```text
c:\Tv\
├── AI_MEMORY.md                  # Esta memoria técnica persistente
├── README.md                     # Documentación pública del repositorio
├── index.html                    # Entrada HTML5 + metadatos PWA + favicon SVG
├── package.json                  # Dependencias + override @rollup/wasm-node
├── tsconfig.json                 # Configuración TypeScript estricta
├── vite.config.ts                # Configuración Vite
├── tailwind.config.js            # Paleta Black Dragon personalizada
├── postcss.config.js             # PostCSS + Autoprefixer
├── vercel.json                   # Cabeceras CSP/seguridad y routing SPA
├── public/
│   ├── favicon.svg               # Favicon SVG dragón Black Dragon
│   └── manifest.webmanifest      # Manifiesto PWA básico
└── src/
    ├── main.tsx                  # Bootstrap React
    ├── index.css                 # Tailwind + utilidades CRT / scrollbars
    ├── App.tsx                   # Estado global, zapping, atajos, sleep timer y layout
    ├── types/
    │   └── tv.ts                 # Interfaces de canales, streams, filtros, caché y estado
    ├── services/
    │   └── iptvService.ts        # Fetch iptv-org, cruce HTTPS/NSFW, caché 5 min, parser M3U
    └── components/
        ├── DragonLogo.tsx        # Logo SVG inline negro/púrpura
        ├── VideoPlayer.tsx       # Motor hls.js, estática CRT en canvas, PiP, calidades, errores CORS
        ├── ChannelGuide.tsx      # Filtros país (CO por defecto)/categoría, búsqueda, pestañas, paginación 40
        └── CustomStreamModal.tsx # Modal para agregar URL .m3u8 HTTPS o subir archivo .m3u local
```

---

## 5. Estructura de Almacenamiento (`localStorage` y `sessionStorage`)

| Clave | Almacenamiento | Descripción |
| :--- | :--- | :--- |
| `bdtv_catalog_cache_v1` | `localStorage` | Catálogo procesado y compacto (`timestamp`, `channels`, `countries`, `categories`). **TTL: 5 minutos** (`300000 ms`). Protegido con `try/catch` contra `QuotaExceededError`. |
| `bdtv_favorites_v1` | `localStorage` | Array `string[]` con IDs de canales favoritos. |
| `bdtv_custom_channels_v1` | `localStorage` | Array `TVChannel[]` con canales agregados manualmente o desde archivos `.m3u` locales. |
| `bdtv_last_channel_v1` | `localStorage` | Último `TVChannel` sintonizado. Al abrir la app se restaura en **estado pausado** (`autoPlay = false`) para respetar al usuario y evitar reproducción inesperada. |
| `bdtv_hidden_session_v1` | `sessionStorage` | Array `string[]` de IDs de canales caídos ocultados durante la sesión actual. |

---

## 6. Decisiones Técnicas Relevantes

- **Cruce de `channels.json` y `streams.json`:** Se agrupan todos los streams HTTPS válidos por `channel` ID en un `Map<string, StreamOption[]>`. Cada canal conserva **todos** sus streams HTTPS disponibles (sin recorte) para fallback automático y alternancia manual (`Señal 1/N` en `VideoPlayer.tsx`).
- **Extracción ampliada de Japón (`JP`):** Además de `country === 'JP'`, `iptvService.ts` detecta canales con `subdivision` `JP-*`, canales pertenecientes a redes japonesas (`network` presente en canales `JP`) y canales cuyo `broadcast_area` incluya `JP` / `c/JP` / `s/JP-*`, marcándolos con `isJapan: true` (campo compacto `j: 1` en caché). `ChannelGuide.tsx` expone el acceso directo `🇯🇵 Japón (N)` con el contador exacto de canales disponibles.
- **Importación de listas `.m3u` por URL HTTPS en cliente:** `fetchAndParseM3UUrl` en `iptvService.ts` y la pestaña `Lista .m3u URL` en `CustomStreamModal.tsx` permiten descargar listas públicas HTTPS directamente en el navegador, filtrando enlaces HTTP y entradas NSFW antes de guardarlas en `bdtv_custom_channels_v1`.
- **Compresión ligera de caché:** Para evitar superar los ~5 MB de `localStorage`, el caché almacena solo los campos esenciales (`id`, `name`, `country`, `categories`, `streams`) en formato compacto y reconstruye `TVChannel` al leer.
- **Estática CRT al cambiar de canal:** Un `<canvas>` superpuesto dibuja ruido monocromático con tinte violeta y líneas de escaneo durante **180ms** al cambiar de canal, creando una transición estilo televisor retro sin dependencias externas.
- **Manejo resiliente de errores HLS:** Captura `Hls.Events.ERROR`. Ante `mediaError` intenta `hls.recoverMediaError()` una vez; ante error fatal de red/CORS intenta siguiente stream alternativo del mismo canal si existe; si falla definitivamente, muestra pantalla limpia de "Señal no disponible" con acciones: **Siguiente canal activo**, **Reintentar** y **Ocultar en esta sesión**.
- **Atajos de teclado:** `ArrowUp` / `ArrowDown` (CH- / CH+), `M` (Mute), `F` (Fullscreen), `Space` (Play/Pause) — desactivados automáticamente cuando el foco está en un `<input>`, `<textarea>` o `<select>`.

---

## 7. Registro de Cambios (Changelog para Agentes)

- **2026-12-02 — Creación inicial (v1.0.0):** Estructura base completa de Black Dragon TV, configuración `@rollup/wasm-node`, servicio `iptv-org` con caché de 5 min y filtro HTTPS/NSFW, motor `hls.js` con estática CRT, selector de calidad, PiP, sleep timer, importador M3U local, PWA y cabeceras `vercel.json`.
- **2026-12-02 — Soporte ampliado Japón (`JP`) e importación M3U por URL HTTPS (v1.1.0):** Cruce ampliado de `country`/`network`/`subdivision`/`broadcast_area` para Japón, conservación completa de todos los streams HTTPS por canal con alternancia manual (`Señal X/Y`) y fallback automático, botón rápido `🇯🇵 Japón (N)` en `ChannelGuide.tsx` y pestaña `Lista .m3u URL` 100% cliente con filtro HTTPS/NSFW.
- **2026-12-02 — Optimización de despliegue en Vercel (v1.1.1):** Configuración explícita de `framework: vite`, `installCommand`, `buildCommand`, `outputDirectory`, HSTS (`Strict-Transport-Security`), caché inmutable para `/assets/*` y tipo MIME/caché para `manifest.webmanifest` en `vercel.json`.
