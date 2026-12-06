# CafeTech App

Aplicación Web Progresiva (PWA) para la cafetería CafeTech, desarrollada a partir de un caso de estudio:
los clientes consultan el menú, hacen su pedido desde el celular y lo recogen sin hacer fila.

## Requisitos cubiertos

| Requisito | Implementación |
|---|---|
| Pantallas de Splash y Home | Splash del sistema (manifiesto) y splash animado en `public/index.html` mientras se carga el menú; después se muestra la Home con saludo, promoción del día y accesos rápidos. |
| Vistas generadas en el cliente | Menú, carrito, pedidos y perfil se generan con JavaScript en `public/js/app.js`. |
| Vistas generadas en el servidor | `/producto/:id` (`api/producto.js`) y `/ticket/:token` con código QR (`api/ticket.js`). |
| Datos remotos | `GET /api/menu`, `POST /api/pedidos`, `GET /api/pedidos?token=` (funciones Node.js en Vercel). |
| Datos locales | `localStorage` (carrito, nombre, preferencias) e IndexedDB (`public/js/db.js`: menú, pedidos, cola y foto). |
| Datos offline | Service Worker (`public/sw.js`) con precarga y caché; cola de pedidos en IndexedDB con Background Sync. |
| Notificaciones | Notification API y Web Push con llaves VAPID (`lib/push.js`, evento `push` en el SW). |
| Elementos físicos del dispositivo | Cámara (`getUserMedia`), GPS (Geolocation API) y motor de vibración (Vibration API) en `public/js/dispositivo.js`. |

## Estructura

```
api/        Funciones del servidor (API y vistas SSR)
lib/        Catálogo, pedidos firmados, push, plantilla HTML
public/     Cliente: HTML, CSS, JS, Service Worker, manifiesto, imágenes
tools/      Servidor local, pruebas automatizadas, Lighthouse, llaves VAPID
docs/       Resultados de pruebas y capturas
vercel.json Rutas, encabezados y configuración de funciones
```

## Uso local

```
npm install
npm run llaves      # genera .env.local con las llaves VAPID (no se sube al repositorio)
npm start           # http://localhost:3000
npm test            # pruebas end-to-end con Chrome y Edge
```

## Variables de entorno (Vercel)

| Variable | Uso |
|---|---|
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Firma de las notificaciones push |
| `TICKET_SECRET` | Firma HMAC de los tickets de pedido |
| `PREP_SEG` | Segundos de preparación simulados (demo: 45) |

Las fotografías provienen de Wikimedia Commons; ver `public/creditos.html`.
