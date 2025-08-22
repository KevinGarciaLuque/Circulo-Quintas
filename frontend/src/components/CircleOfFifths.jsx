import React, { useMemo, useRef, useState, useEffect } from "react";
import { color, motion } from "framer-motion";

const MAJORS = ["C","G","D","A","E","B","F#","C#","G#","D#","A#","F"];
const RELATIVE_MINORS = ["Am","Em","Bm","F#m","C#m","G#m","D#m","A#m","Fm","Cm","Gm","Dm"];
const DIATONIC_TRIADS = ["I","ii","iii","IV","V","vi","vii°"];

const DIATONIC_CHORDS_MAJOR = {
  C: ["C", "Dm", "Em", "F", "G", "Am", "B°"],
  G: ["G", "Am", "Bm", "C", "D", "Em", "F#°"],
  D: ["D", "Em", "F#m", "G", "A", "Bm", "C#°"],
  A: ["A", "Bm", "C#m", "D", "E", "F#m", "G#°"],
  E: ["E", "F#m", "G#m", "A", "B", "C#m", "D#°"],
  B: ["B", "C#m", "D#m", "E", "F#", "G#m", "A#°"],
  "F#": ["F#", "G#m", "A#m", "B", "C#", "D#m", "E#°"],
  "C#": ["C#", "D#m", "E#m", "F#", "G#", "A#m", "B#°"],
  "G#": ["G#", "A#m", "Cm", "C#", "D#", "Fm", "G°"],
  "D#": ["D#", "Fm", "Gm", "G#", "A#", "Cm", "D°"],
  "A#": ["A#", "Cm", "Dm", "D#", "F", "Gm", "A°"],
  F: ["F", "Gm", "Am", "A#", "C", "Dm", "E°"],
};

function polar(cx, cy, r, deg) {
  const rad = (deg * Math.PI) / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

function useDragRotate(onRotateEnd) {
  const ref = useRef(null);
  const [angle, setAngle] = useState(0);
  const dragging = useRef(false);
  const startAngle = useRef(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const center = () => {
      const rect = el.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    };

    const onDown = (e) => {
      dragging.current = true;
      const c = center();
      const pt = e.touches ? e.touches[0] : e;
      const x = pt.clientX - c.x;
      const y = pt.clientY - c.y;
      startAngle.current = Math.atan2(y, x);
    };

    const onMove = (e) => {
      if (!dragging.current) return;
      const c = center();
      const pt = e.touches ? e.touches[0] : e;
      const x = pt.clientX - c.x;
      const y = pt.clientY - c.y;
      const a = Math.atan2(y, x);
      const diff = a - startAngle.current;
      setAngle((prev) => prev + (diff * 180) / Math.PI);
      startAngle.current = a;
    };

    const onUp = () => {
      if (dragging.current && onRotateEnd) onRotateEnd(angle);
      dragging.current = false;
    };

    el.addEventListener("mousedown", onDown);
    el.addEventListener("touchstart", onDown, { passive: true });
    window.addEventListener("mousemove", onMove);
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("mouseup", onUp);
    window.addEventListener("touchend", onUp);

    return () => {
      el.removeEventListener("mousedown", onDown);
      el.removeEventListener("touchstart", onDown);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("mouseup", onUp);
      window.removeEventListener("touchend", onUp);
    };
  }, [angle, onRotateEnd]);

  return { ref, angle, setAngle };
}

export default function CircleOfFifthsRoulette({ className = "" }) {
  const [index, setIndex] = useState(0);
  const stepDeg = 360 / MAJORS.length;
  const { ref, angle, setAngle } = useDragRotate((finalAngle) => {
    const snapped = Math.round(finalAngle / stepDeg) * stepDeg;
    const normalized = ((snapped % 360) + 360) % 360;
    setAngle(normalized);
    const newIndex = (12 - Math.round(normalized / stepDeg)) % 12;
    setIndex(newIndex);
  });

  const ringRotation = useMemo(() => (360 + -index * stepDeg) % 360, [index, stepDeg]);
  useEffect(() => { setAngle(ringRotation); }, [ringRotation, setAngle]);

  const key = MAJORS[index];
  const relMinor = RELATIVE_MINORS[index];
  const chords = DIATONIC_CHORDS_MAJOR[key] ?? [];
  const [I, ii, iii, IV, V, vi] = chords;

  const size = 460;
  const cx = size / 2, cy = size / 2;
  const outerR = 210;
  const innerR = 126;
  const labelR = (outerR + innerR) / 2;
  const minorInnerR = 86;

  const ArrowBtn = ({ dir = 1 }) => (
    <button
      onClick={() => setIndex((i) => (i + dir + 12) % 12)}
      className="px-3 py-2 rounded-2xl shadow hover:shadow-md active:scale-95 transition text-sm bg-white/90 backdrop-blur border border-zinc-200"
    >
      {dir > 0 ? "+5♯ / derecha" : "-5♭ / izquierda"}
    </button>
  );

  const ringWindowPath = (startDeg, spanDeg, rInner, rOuter) => {
    const p = (a, r) => polar(cx, cy, r, a);
    const a0 = startDeg, a1 = startDeg + spanDeg;
    return [
      `M ${p(a0, rInner).join(" ")}`,
      `L ${p(a0, rOuter).join(" ")}`,
      `A ${rOuter} ${rOuter} 0 0 1 ${p(a1, rOuter).join(" ")}`,
      `L ${p(a1, rInner).join(" ")}`,
      `A ${rInner} ${rInner} 0 0 0 ${p(a0, rInner).join(" ")}`,
      "Z",
    ].join(" ");
  };

  return (
    <div className={`w-full ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between gap-3 mb-4">
        <ArrowBtn dir={-1} />
        <div className="text-center">
          <div className="text-xs uppercase tracking-[0.2em] text-zinc-500">Tonalidad</div>
          <div className="text-3xl font-bold">{key} mayor</div>
          <div className="text-sm text-zinc-500">Relativa: {relMinor}</div>
        </div>
        <ArrowBtn dir={1} />
      </div>

      


      <div className="relative select-none">
        <div className="absolute left-1/2 -translate-x-1/2 -top-6 z-10">
          <div className="bg-white/95 border border-zinc-200 rounded-2xl shadow px-4 py-2 flex items-center gap-4">
            <div className="text-center">
              <div className="text-[10px] text-zinc-500">I</div>
              <div className="text-xl font-semibold">{I}</div>
            </div>
            <div className="text-center">
              <div className="text-[10px] text-zinc-500">IV</div>
              <div className="text-xl font-semibold">{IV}</div>
            </div>
            <div className="text-center">
              <div className="text-[10px] text-zinc-500">V</div>
              <div className="text-xl font-semibold">{V}</div>
            </div>
            <div className="w-px h-8 bg-zinc-200" />
            <div className="text-center">
              <div className="text-[10px] text-zinc-500">Rel. menor</div>
              <div className="text-xl font-semibold">{relMinor}</div>
            </div>
          </div>
        </div>

        <svg ref={ref} viewBox={`0 0 ${size} ${size}`} className="w-full drop-shadow-sm touch-none">
  <defs>
    <radialGradient id="bg">
      <stop offset="0%" stopColor="#ffffff" />
      <stop offset="100%" stopColor="#f7f7fb" />
    </radialGradient>
  </defs>

  <circle cx={cx} cy={cy} r={outerR + 8} fill="url(#bg)" />

  <motion.g
    animate={{ rotate: angle }}
    transition={{ type: "spring", stiffness: 80, damping: 15, mass: 0.6 }}
  >
    {/* Anillos */}
    <circle cx={cx} cy={cy} r={outerR} fill="#ffffff" stroke="#e5e7eb" strokeWidth={2} />
    <circle cx={cx} cy={cy} r={innerR} fill="#ffffff" stroke="#e5e7eb" strokeWidth={2} />
    <circle cx={cx} cy={cy} r={minorInnerR} fill="#ffffff" stroke="#e5e7eb" strokeWidth={2} />

    {MAJORS.map((note, i) => {
      const a = i * stepDeg - 60;
      const [x1, y1] = polar(cx, cy, innerR, a);
      const [x2, y2] = polar(cx, cy, outerR, a);
      const [ax1, ay1] = polar(cx, cy, outerR, a + stepDeg);
      const [ai1, ai2] = polar(cx, cy, innerR, a + stepDeg);
      const [tx, ty] = polar(cx, cy, labelR, a + stepDeg / 2);

      const path = [
        `M ${x1} ${y1}`,
        `L ${x2} ${y2}`,
        `A ${outerR} ${outerR} 0 0 1 ${ax1} ${ay1}`,
        `L ${ai1} ${ai2}`,
        `A ${innerR} ${innerR} 0 0 0 ${x1} ${y1}`,
        "Z",
      ].join(" ");

      return (
        <g key={note}>
          <path d={path} fill="#fbfbfe" />
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#eef0f3" strokeWidth={1} />
          <text x={tx} y={ty} textAnchor="middle" dominantBaseline="middle" fontSize={20} fontWeight={700} fill="#0f172a">
            {note}
          </text>
        </g>
      );
    })}

    {RELATIVE_MINORS.map((note, i) => {
      const a = i * stepDeg - 60;
      const [tx, ty] = polar(cx, cy, (innerR + minorInnerR) / 2, a + stepDeg / 2);
      return (
        <text key={note} x={tx} y={ty} textAnchor="middle" dominantBaseline="middle" fontSize={14} fill="#374151">
          {note}
        </text>
      );
    })}
  </motion.g>

  {/* Triángulo fijo apuntando al acorde I */}
  <polygon
    points={`${cx},${cy - outerR - 25} ${cx - 12},${cy - outerR - 5} ${cx + 12},${cy - outerR - 5}`}
    fill="green"
    stroke="black"
    strokeWidth={1}
    style={{ pointerEvents: 'none' }}
  />


          

          {/* Visor IV–I–V */}
          {(() => {
            const SPAN = stepDeg * 3;
            const dTop = ringWindowPath(-90, SPAN, innerR - 2, outerR + 2);
            const majors = [
              { label: "IV", chord: chords[3] },
              { label: "I", chord: chords[0] },
              { label: "V", chord: chords[4] },
            ];
            const positions = majors.map((item, i) => {
              const angle = -90 + stepDeg * (i + 0.5);
              const rad = (angle * Math.PI) / 180;
              const x = Math.cos(rad) * ((innerR + outerR) / 2);
              const y = Math.sin(rad) * ((innerR + outerR) / 2);
              return { ...item, x, y };
            });

            return (
              <>
                <path d={dTop} fill="none" stroke="#c7cbd4" strokeWidth={3} />
                <path d={dTop} fill="#8b5cf61a" />
                {positions.map((p, i) => (
                  <g key={i}>
                    <circle cx={p.x} cy={p.y} r="18" fill="white" stroke="black" strokeWidth="1.5" />
                    <text x={p.x} y={p.y - 5} textAnchor="middle" fontSize="10" fontWeight="bold" fill="red">{p.label}</text>
                    <text x={p.x} y={p.y + 7} textAnchor="middle" fontSize="12" fontWeight="bold" fill="black">{p.chord}</text>
                  </g>
                ))}
              </>
            );
          })()}

          {/* Visor ii–vi–iii */}
          {(() => {
            const SPAN = stepDeg * 4;
            const dMinor = ringWindowPath(-90, SPAN, minorInnerR - 2, innerR + 2);
            const minors = [
              { label: "ii", chord: chords[1] },
              { label: "vi", chord: chords[5] },
              { label: "iii", chord: chords[2] },
            ];
            const positions = minors.map((item, i) => {
              const angle = -90 + stepDeg * (i + 0.5);
              const rad = (angle * Math.PI) / 180;
              const x = Math.cos(rad) * ((minorInnerR + innerR) / 2);
              const y = Math.sin(rad) * ((minorInnerR + innerR) / 2);
              return { ...item, x, y };
            });

            return (
              <>
                <path d={dMinor} fill="none" stroke="#c7cbd4" strokeWidth={3} />
                <path d={dMinor} fill="#60a5fa1a" />
                {positions.map((p, i) => (
                  <g key={i}>
                    <circle cx={p.x} cy={p.y} r="16" fill="white" stroke="black" strokeWidth="1.5" />
                    <text x={p.x} y={p.y - 5} textAnchor="middle" fontSize="10" fontWeight="bold" fill="red">{p.label}</text>
                    <text x={p.x} y={p.y + 7} textAnchor="middle" fontSize="11" fontWeight="bold" fill="black">{p.chord}</text>
                  </g>
                ))}
              </>
            );
          })()}
        </svg>
      </div>

      {/* Fila de acordes */}
      <div className="mt-6 grid grid-cols-7 gap-2 text-center">
        {DIATONIC_TRIADS.map((deg, i) => (
          <div
            key={deg}
            className={[
              "rounded-2xl border p-2 shadow-sm",
              i === 0 || i === 3 || i === 4
                ? "border-violet-200 bg-violet-50/60 text-violet-900"
                : i === 1 || i === 2 || i === 5
                ? "border-sky-200 bg-sky-50/60 text-sky-900"
                : "border-zinc-200 bg-zinc-50 text-zinc-900",
            ].join(" ")}
          >
            <div className="text-[11px] uppercase tracking-wide opacity-70 mb-1">{deg}</div>
            <div className="text-lg font-semibold">{chords[i]}</div>
          </div>
        ))}
      </div>

      <p className="mt-4 text-sm text-zinc-500">
        Consejo: rota el aro arrastrando con el mouse o el dedo. También puedes usar los botones para moverte en quintas (±30°).
      </p>
    </div>
  );
}
