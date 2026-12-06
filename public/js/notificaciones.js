/* Notificaciones: permiso, suscripción Web Push y notificaciones locales */
(function (global) {
  "use strict";
  const CLAVE = "cafetech.push";

  function base64ABytes(b64) {
    const pad = "=".repeat((4 - (b64.length % 4)) % 4);
    const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(raw, (c) => c.charCodeAt(0));
  }

  const Notificaciones = {
    soportadas: () => "Notification" in window && "serviceWorker" in navigator,
    permiso: () => ("Notification" in window ? Notification.permission : "unsupported"),

    // Pide permiso y se suscribe al servicio push del navegador con la llave VAPID del servidor
    async activar() {
      if (!this.soportadas()) throw new Error("Este navegador no soporta notificaciones.");
      const permiso = await Notification.requestPermission();
      if (permiso !== "granted") throw new Error("No se dio permiso para mostrar notificaciones.");
      let push = "no disponible";
      try {
        const { publicKey, habilitado } = await (await fetch("/api/vapid")).json();
        if (habilitado && "PushManager" in window) {
          const reg = await navigator.serviceWorker.ready;
          const sub = (await reg.pushManager.getSubscription()) ||
            (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64ABytes(publicKey) }));
          localStorage.setItem(CLAVE, JSON.stringify(sub));
          push = "activo";
        }
      } catch (e) {
        console.warn("Push no disponible:", e.message);
      }
      return { permiso, push };
    },

    suscripcion() {
      try { return JSON.parse(localStorage.getItem(CLAVE)); } catch { return null; }
    },

    // Notificación local mostrada por el Service Worker (funciona aunque no haya push)
    async local(titulo, cuerpo, url = "/#pedidos", tag) {
      if (this.permiso() !== "granted") return false;
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification(titulo, {
        body: cuerpo, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png",
        tag, vibrate: [200, 100, 200], data: { url }
      });
      return true;
    }
  };
  global.Notificaciones = Notificaciones;
})(window);
