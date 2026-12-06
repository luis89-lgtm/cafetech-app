/* Elementos físicos del dispositivo: cámara, GPS y motor de vibración */
(function (global) {
  "use strict";
  let flujo = null;

  const Dispositivo = {
    // Motor de vibración (Vibration API). Se respeta la preferencia del usuario.
    vibrar(patron) {
      if (localStorage.getItem("cafetech.vibrar") === "no") return false;
      return "vibrate" in navigator ? navigator.vibrate(patron) : false;
    },

    // GPS (Geolocation API): posición actual del usuario
    ubicacion() {
      return new Promise((ok, error) => {
        if (!("geolocation" in navigator)) return error(new Error("Este dispositivo no tiene GPS disponible."));
        navigator.geolocation.getCurrentPosition(
          (p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude, precision: p.coords.accuracy }),
          (e) => error(new Error(e.code === 1 ? "Permiso de ubicación denegado." : "No se pudo obtener la ubicación.")),
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
        );
      });
    },

    // Distancia en metros entre dos coordenadas (fórmula de Haversine)
    distancia(a, b) {
      const R = 6371000, rad = (g) => (g * Math.PI) / 180;
      const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
      const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
      return 2 * R * Math.asin(Math.sqrt(h));
    },

    // Cámara (MediaDevices.getUserMedia): abre la cámara frontal
    async abrirCamara(video) {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("La cámara no está disponible en este navegador.");
      flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 } }, audio: false });
      video.srcObject = flujo;
      await video.play();
    },

    // Toma la foto del video y la devuelve recortada (cuadrada, 256 px) como JPEG
    capturar(video) {
      const lado = Math.min(video.videoWidth, video.videoHeight);
      const c = document.createElement("canvas");
      c.width = c.height = 256;
      c.getContext("2d").drawImage(video, (video.videoWidth - lado) / 2, (video.videoHeight - lado) / 2, lado, lado, 0, 0, 256, 256);
      return c.toDataURL("image/jpeg", 0.8);
    },

    cerrarCamara() {
      if (flujo) flujo.getTracks().forEach((t) => t.stop());
      flujo = null;
    },

    // Alternativa: imagen desde archivo o desde la cámara nativa (input capture)
    leerImagen(archivo) {
      return new Promise((ok, error) => {
        const img = new Image();
        img.onload = () => {
          const lado = Math.min(img.width, img.height);
          const c = document.createElement("canvas");
          c.width = c.height = 256;
          c.getContext("2d").drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, 256, 256);
          URL.revokeObjectURL(img.src);
          ok(c.toDataURL("image/jpeg", 0.8));
        };
        img.onerror = () => error(new Error("No se pudo leer la imagen."));
        img.src = URL.createObjectURL(archivo);
      });
    }
  };
  global.Dispositivo = Dispositivo;
})(window);
