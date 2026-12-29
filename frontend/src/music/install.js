// Instalar la web como aplicación. El navegador avisa una sola vez y muy pronto,
// así que el aviso se guarda aquí antes de que exista el menú
let prompt = null;
const listeners = new Set();
const notify = () => listeners.forEach((listener) => listener());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    prompt = event;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    prompt = null;
    notify();
  });
}

export const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const canPrompt = () => prompt !== null;

// iPhone y iPad no ofrecen botón: hay que explicar los pasos
export const needsSteps = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.matchMedia("(display-mode: standalone)").matches && !navigator.standalone;

export async function install() {
  const current = prompt;
  prompt = null;
  notify();
  await current?.prompt();
}
