import { useEffect } from "react";

// Evita que la pantalla se apague mientras se toca
export default function useWakeLock() {
  useEffect(() => {
    let lock = null;
    let closed = false;
    const request = async () => {
      try {
        const next = await navigator.wakeLock?.request("screen");
        if (closed) next?.release();
        else lock = next;
      } catch {
        // El navegador puede negarlo (batería baja); la app sigue igual
      }
    };
    const onVisible = () => document.visibilityState === "visible" && request();
    request();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      closed = true;
      lock?.release();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
}
