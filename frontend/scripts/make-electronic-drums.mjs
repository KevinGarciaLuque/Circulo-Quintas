// Genera los sonidos electrónicos de la batería. Uso: node scripts/make-electronic-drums.mjs (requiere ffmpeg)
import fs from "node:fs";
import { spawnSync } from "node:child_process";

const RATE = 44100;
let seed = 7; // ruido repetible: el resultado es siempre el mismo
const noise = () => ((seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1);
const decay = (t, seconds) => Math.exp((-t * 6.9) / seconds);

function render(seconds, fn) {
  return Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => fn(i / RATE, i));
}

// Filtro pasa altos / pasa bajos sencillo de un polo
function highpass(data, hz) {
  const a = 1 / (1 + (2 * Math.PI * hz) / RATE);
  let y = 0, x = 0;
  return data.map((v) => ((y = a * (y + v - x)), (x = v), y));
}
function lowpass(data, hz) {
  const a = 1 - Math.exp((-2 * Math.PI * hz) / RATE);
  let y = 0;
  return data.map((v) => (y += a * (v - y)));
}

let phase = 0;
const sweep = (from, to, time) => (t, i) => {
  if (i === 0) phase = 0;
  phase += (2 * Math.PI * (to + (from - to) * Math.exp(-t / time))) / RATE;
  return Math.sin(phase);
};

const sub = sweep(160, 48, 0.035);
const kick808 = render(1.1, (t, i) => Math.tanh(1.8 * sub(t, i)) * decay(t, 1.3) * Math.min(1, t / 0.002));

const punch = sweep(190, 55, 0.025);
const kickUrban = render(0.45, (t, i) => Math.tanh(2.2 * punch(t, i)) * decay(t, 0.45) + (t < 0.004 ? noise() * 0.4 : 0));

// El clap son varias palmadas muy seguidas y una cola corta
const bursts = [0, 0.011, 0.022, 0.031];
const clapNoise = render(0.4, (t) => {
  const early = bursts.reduce((sum, b) => sum + (t >= b && t < b + 0.01 ? decay(t - b, 0.02) : 0), 0);
  return noise() * (early + (t >= 0.031 ? decay(t - 0.031, 0.32) * 0.7 : 0));
});
const clap = lowpass(highpass(highpass(clapNoise, 900), 900), 5500);

const snareNoise = highpass(render(0.28, (t) => noise() * decay(t, 0.22)), 1800);
const snareUrban = render(0.28, (t, i) => snareNoise[i] * 0.8 + Math.sin(2 * Math.PI * 205 * t) * decay(t, 0.12) * 0.7);

const metal = (seconds, tail) => highpass(highpass(highpass(render(seconds, (t) => noise() * decay(t, tail)), 8000), 8000), 8000);

const pieces = { kick808, kickUrban, clap, snareUrban, hatUrban: metal(0.09, 0.06), hatOpen: metal(0.35, 0.3) };

fs.mkdirSync("public/samples/drums", { recursive: true });
for (const [name, data] of Object.entries(pieces)) {
  const peak = data.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const pcm = Float32Array.from(data, (v) => (v / peak) * 0.84); // -1.5 dB
  const out = spawnSync("ffmpeg", ["-hide_banner", "-y", "-f", "f32le", "-ar", String(RATE), "-ac", "1", "-i", "pipe:0", "-b:a", "160k", `public/samples/drums/${name}.mp3`], { input: Buffer.from(pcm.buffer) });
  if (out.status) throw new Error(String(out.stderr).slice(-500));
  console.log(name, Math.round(fs.statSync(`public/samples/drums/${name}.mp3`).size / 1024), "KB");
}
