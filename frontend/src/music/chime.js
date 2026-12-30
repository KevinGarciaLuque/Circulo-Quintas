import { audioContext } from "./audio.js";

// Dos campanadas cortas para avisar que algo salió bien. Son más agudas que
// cualquier cuerda, así que no se confunden con una
export function playChime() {
  const ctx = audioContext();
  [1318.5, 1975.5].forEach((hz, i) => {
    const at = ctx.currentTime + i * 0.11;
    const oscillator = new OscillatorNode(ctx, { frequency: hz });
    const gain = new GainNode(ctx, { gain: 0 });
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.35, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.4);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(at);
    oscillator.stop(at + 0.4);
  });
}
