# Black Dragon TV

Aplicación web minimalista, privada y **100% libre de anuncios o rastreadores** para ver televisión abierta y canales públicos gratuitos por internet.

## Características Principales

- **Privacidad estricta:** Cero analytics, cero trackers y **cero peticiones de logos a terceros** (insignias locales deterministas).
- **Solo HTTPS:** Todos los streams (`iptv-org` y listas locales) son filtrados para permitir únicamente URLs `https://` y evitar bloqueos de Mixed Content.
- **Catálogo público `iptv-org`:** Cruce inteligente de `channels.json` + `streams.json` excluyendo contenido NSFW, con **caché local de 5 minutos** y paginación por lotes de 40 canales.
- **Zapping estilo TV / Consola:**
  - Colombia (`CO`) destacado por defecto, además de Latinoamérica, España, EE.UU., Internacional y selector completo de países.
  - Filtros por categoría, búsqueda instantánea, **Favoritos** y **Mis Listas M3U**.
  - Atajos de teclado: `↑` / `↓` (CH- / CH+), `Espacio` (Play/Pausa), `M` (Mutear), `F` (Pantalla completa).
  - Efecto de estática CRT breve al cambiar de canal.
- **Reproductor HLS avanzado (`hls.js`):**
  - Selector de calidad manual o automático (`1080p`, `720p`, `480p`, etc.).
  - Modo **Picture-in-Picture (PiP)** en ventana flotante.
  - **Temporizador de apagado (Sleep Timer):** 15, 30 o 60 minutos.
  - Manejo resiliente de errores CORS / geobloqueo con salto rápido al siguiente canal activo y opción de ocultar canales caídos durante la sesión.
- **Importación M3U 100% cliente:** Agrega enlaces `.m3u8` HTTPS o importa archivos `.m3u` locales mediante `FileReader` sin subir nada a ningún servidor.

## Desarrollo Local

```bash
npm install
npm run dev
```

## Compilación para Producción

```bash
npm run build
npm run preview
```

> **Nota para Windows 11:** El proyecto incluye `@rollup/wasm-node` configurado en `package.json` para evitar errores con binarios nativos de Rollup en Windows.

## Despliegue en Vercel

El repositorio incluye `vercel.json` preconfigurado con routing SPA y cabeceras de seguridad (`Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` y `Permissions-Policy`).
