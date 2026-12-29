// Lo que cambia cuando la app corre dentro de la versión de Android o iPhone
import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

export const isNative = Capacitor.isNativePlatform();

const base64 = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(",") + 1));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

// Sin carpeta de descargas: el archivo se entrega con el menú de compartir del teléfono
export async function shareFile(blob, name) {
  const { uri } = await Filesystem.writeFile({ path: name.replace(/[\\/:*?"<>|]/g, "-"), data: await base64(blob), directory: Directory.Cache });
  await Share.share({ files: [uri] });
}

export function setupNative() {
  if (!isNative) return;
  document.documentElement.classList.add("native");
  // El botón atrás de Android cierra lo que esté abierto, como la tecla Escape
  App.addListener("backButton", ({ canGoBack }) => {
    if (document.querySelector("[data-closable]")) document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    else if (canGoBack) window.history.back();
    else App.minimizeApp();
  });
}
