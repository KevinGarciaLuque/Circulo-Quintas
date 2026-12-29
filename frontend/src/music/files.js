import { isNative, shareFile } from "./native.js";

export function download(data, name, type) {
  const blob = new Blob([data], { type });
  // Cerrar el menú de compartir sin elegir nada no es un error
  if (isNative) return void shareFile(blob, name).catch((error) => console.warn(error.message));
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// WAV de 16 bits, mono. Ajusta el volumen para que el pico quede en -1 dB
export function encodeWav(samples, sampleRate) {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const write = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  write(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, samples.length * 2, true);
  const peak = samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const gain = peak ? 0.89 / peak : 1;
  samples.forEach((v, i) => view.setInt16(44 + i * 2, Math.round(v * gain * 32767), true));
  return view.buffer;
}
