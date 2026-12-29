import { useEffect, useRef } from "react";

const EVERY = 50; // milisegundos entre puntos de la estela
const DROP = 2.6; // píxeles que baja la estela en cada punto

// Posición (-1 a 1) según los cents: cerca del centro se mueve más, para ver las diferencias pequeñas
const offset = (cents) => Math.sign(cents) * (Math.min(50, Math.abs(cents)) / 50) ** 0.65;
const color = (active, inTune) => (!active ? "var(--color-mute)" : inTune ? "var(--color-mint)" : "var(--color-gold)");

// Globo que se mueve entre ♭ y ♯ y deja una estela con lo que ha ido sonando
export default function TunerGraph({ cents, active, inTune }) {
  const canvas = useRef(null);
  const state = useRef({});

  useEffect(() => {
    state.current = { cents, active, inTune };
  });

  useEffect(() => {
    const trail = [];
    const element = canvas.current;
    const timer = setInterval(() => {
      const { cents: off, active: on, inTune: fine } = state.current;
      trail.unshift(on ? { x: offset(off), fine } : null);
      const { clientWidth: width, clientHeight: height } = element;
      trail.length = Math.min(trail.length, Math.ceil(height / DROP));
      const ratio = window.devicePixelRatio || 1;
      if (element.width !== Math.round(width * ratio)) {
        element.width = Math.round(width * ratio);
        element.height = Math.round(height * ratio);
      }
      const draw = element.getContext("2d");
      const style = getComputedStyle(element);
      const [mint, gold] = [style.getPropertyValue("--color-mint"), style.getPropertyValue("--color-gold")];
      draw.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw.clearRect(0, 0, width, height);
      draw.lineWidth = 4;
      draw.lineCap = "round";
      for (let i = 1; i < trail.length; i++) {
        const from = trail[i - 1];
        const to = trail[i];
        if (!from || !to) continue;
        draw.globalAlpha = 1 - i / trail.length;
        draw.strokeStyle = to.fine ? mint : gold;
        draw.beginPath();
        draw.moveTo(width * (0.5 + from.x * 0.42), (i - 1) * DROP);
        draw.lineTo(width * (0.5 + to.x * 0.42), i * DROP);
        draw.stroke();
      }
    }, EVERY);
    return () => clearInterval(timer);
  }, []);

  const position = active ? offset(cents) : 0;
  const shown = Math.round(cents);
  return (
    <div className="tuner-grid relative h-40 overflow-hidden rounded-2xl">
      <div className="absolute inset-y-0 left-1/2 w-px bg-mute/50" />
      <span className="absolute left-3 top-3 text-2xl text-mute" aria-hidden="true">♭</span>
      <span className="absolute right-3 top-3 text-2xl text-mute" aria-hidden="true">♯</span>
      <canvas ref={canvas} className="absolute inset-x-0 bottom-0 h-[calc(100%-4.5rem)] w-full" aria-hidden="true" />
      <div data-bubble className="absolute top-2 -translate-x-1/2 transition-[left] duration-150 ease-linear" style={{ left: `${50 + position * 42}%`, color: color(active, inTune) }}>
        <div className={`flex h-14 w-14 items-center justify-center rounded-full border-[3px] border-current text-lg font-bold tabular-nums ${inTune ? "bg-mint/20" : "bg-night"}`}>
          {!active ? "" : inTune ? "✓" : Math.abs(shown) > 99 ? (shown > 0 ? "♯♯" : "♭♭") : `${shown > 0 ? "+" : ""}${shown}`}
        </div>
        <div className="mx-auto h-0 w-0 border-x-[7px] border-t-8 border-x-transparent border-t-current" />
      </div>
    </div>
  );
}
