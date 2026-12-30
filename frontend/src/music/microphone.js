import { audioContext } from "./audio.js";

// Abre el micrófono y entrega las últimas "size" muestras cada "every" milisegundos.
// Devuelve la función que lo suelta
export async function openMicrophone(size, every, onSamples) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("Este navegador no permite usar el micrófono aquí (se necesita https).");
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const ctx = audioContext();
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = size;
  source.connect(analyser);
  const buffer = new Float32Array(size);
  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(buffer);
    onSamples(buffer, ctx.sampleRate);
  }, every);
  return () => {
    clearInterval(timer);
    source.disconnect();
    stream.getTracks().forEach((track) => track.stop());
  };
}

export const microphoneError = (e) => (e.name === "NotAllowedError" ? "Hay que permitir el micrófono." : e.name === "NotFoundError" ? "No se encontró un micrófono." : e.message);
