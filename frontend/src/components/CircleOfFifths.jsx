import { useEffect, useRef, useState } from "react";
import { useMotionValueEvent, useSpring } from "framer-motion";
import { MAJORS, MINORS, DIATONIC, formatChord } from "../music/theory.js";

const SIZE = 460;
const C = SIZE / 2;
const OUTER = 210;
const INNER = 126;
const MINOR_INNER = 78;
const STEP = 360 / MAJORS.length;
const TOP = -90 - STEP / 2; // borde izquierdo del sector que queda arriba

function polar(r, deg) {
  const rad = (deg * Math.PI) / 180;
  return [C + r * Math.cos(rad), C + r * Math.sin(rad)];
}

function arcPath(startDeg, spanDeg, rInner, rOuter) {
  const end = startDeg + spanDeg;
  return [
    `M ${polar(rInner, startDeg).join(" ")}`,
    `L ${polar(rOuter, startDeg).join(" ")}`,
    `A ${rOuter} ${rOuter} 0 0 1 ${polar(rOuter, end).join(" ")}`,
    `L ${polar(rInner, end).join(" ")}`,
    `A ${rInner} ${rInner} 0 0 0 ${polar(rInner, startDeg).join(" ")}`,
    "Z",
  ].join(" ");
}

// Diferencia entre dos ángulos por el camino más corto (-180 a 180)
const shortest = (deg) => ((((deg % 360) + 540) % 360) - 180);

export default function CircleOfFifths({ index, onChange, notation }) {
  const svgRef = useRef(null);
  const spring = useSpring(-index * STEP, { stiffness: 80, damping: 15, mass: 0.6 });
  const [shown, setShown] = useState(-index * STEP); // ángulo que se está dibujando
  useMotionValueEvent(spring, "change", setShown);
  const [angle, setAngle] = useState(-index * STEP);
  const [dragging, setDragging] = useState(false);
  const last = useRef(0);
  const [prevIndex, setPrevIndex] = useState(index);

  // Al cambiar de tonalidad, girar por el camino más corto
  if (index !== prevIndex) {
    setPrevIndex(index);
    setAngle((a) => a + shortest(-index * STEP - a));
  }

  useEffect(() => {
    if (dragging) spring.jump(angle);
    else spring.set(angle);
    if (dragging) setShown(angle);
  }, [angle, dragging, spring]);

  const pointerAngle = (e) => {
    const r = svgRef.current.getBoundingClientRect();
    return (Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180) / Math.PI;
  };

  useEffect(() => {
    if (!dragging) return;
    const move = (e) => {
      const now = pointerAngle(e);
      const delta = shortest(now - last.current);
      last.current = now;
      setAngle((a) => a + delta);
    };
    const up = () => {
      setDragging(false);
      const steps = Math.round(angle / STEP);
      setAngle(steps * STEP);
      onChange(((-steps % 12) + 12) % 12);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [dragging, angle, onChange]);

  const chords = DIATONIC[MAJORS[index]];
  const show = (chord) => formatChord(chord, notation);

  const badges = (degrees, radius, r, fontSize, color) =>
    degrees.map(([label, chordIndex]) => {
      const slot = label === "IV" || label === "ii" ? 0 : label === "I" || label === "vi" ? 1 : 2;
      const [x, y] = polar(radius, TOP - STEP + STEP * (slot + 0.5));
      return (
        <g key={label}>
          <circle cx={x} cy={y} r={r} fill={label === "I" ? color : "#0b0d14"} stroke={color} strokeWidth="1.5" />
          <text x={x} y={y - 6} textAnchor="middle" fontSize="9" fontWeight="bold" fill={label === "I" ? "#0b0d14" : color}>{label}</text>
          <text x={x} y={y + 10} textAnchor="middle" fontSize={fontSize} fontWeight="bold" fill={label === "I" ? "#0b0d14" : "#eef0f6"}>{show(chords[chordIndex])}</text>
        </g>
      );
    });

  return (
    <svg
      ref={svgRef}
      viewBox={`10 -2 440 452`}
      className="w-full select-none touch-none cursor-grab active:cursor-grabbing"
      role="img"
      aria-label={`Círculo de quintas en ${show(MAJORS[index])} mayor`}
      onPointerDown={(e) => {
        last.current = pointerAngle(e);
        setDragging(true);
      }}
    >
      <circle cx={C} cy={C} r={OUTER} fill="#171b29" stroke="#2c3347" strokeWidth={2} />
      <circle cx={C} cy={C} r={INNER} fill="#10131d" stroke="#2c3347" strokeWidth={2} />
      <circle cx={C} cy={C} r={MINOR_INNER} fill="#0b0d14" stroke="#2c3347" strokeWidth={2} />

      {/* Se mueve la posición de cada nota, así el texto queda siempre derecho */}
      {MAJORS.map((note, i) => {
        const a = TOP + i * STEP + shown;
        const [x1, y1] = polar(INNER, a);
        const [x2, y2] = polar(OUTER, a);
        const [tx, ty] = polar((OUTER + INNER) / 2, a + STEP / 2);
        const [mx, my] = polar((INNER + MINOR_INNER) / 2, a + STEP / 2);
        return (
          <g key={note}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#262c3e" />
            <text x={tx} y={ty} textAnchor="middle" dominantBaseline="central" fontSize={20} fontWeight={700} fill="#eef0f6">
              {show(note)}
            </text>
            <text x={mx} y={my} textAnchor="middle" dominantBaseline="central" fontSize={13} fill="#8b93a9">
              {show(MINORS[i])}
            </text>
          </g>
        );
      })}

      {/* Visor fijo: IV - I - V arriba, ii - vi - iii abajo */}
      <path d={arcPath(TOP - STEP, STEP * 3, INNER, OUTER)} fill="#e9b45a22" stroke="#e9b45a" strokeWidth={2} />
      <path d={arcPath(TOP - STEP, STEP * 3, MINOR_INNER, INNER)} fill="#6fd3b81f" stroke="#6fd3b8" strokeWidth={2} />
      {badges([["IV", 3], ["I", 0], ["V", 4]], (OUTER + INNER) / 2, 27, 15, "#e9b45a")}
      {badges([["ii", 1], ["vi", 5], ["iii", 2]], (INNER + MINOR_INNER) / 2, 22, 12, "#6fd3b8")}

      <polygon points={`${C},${C - OUTER + 9} ${C - 10},${C - OUTER - 9} ${C + 10},${C - OUTER - 9}`} fill="#e9b45a" pointerEvents="none" />

      <g textAnchor="middle" pointerEvents="none">
        <text x={C} y={C - 6} fontSize="38" fill="#eef0f6" style={{ fontFamily: "var(--font-display)" }}>{show(MAJORS[index])}</text>
        <text x={C} y={C + 17} fontSize="11" letterSpacing="3" fill="#e9b45a">MAYOR</text>
        <text x={C} y={C + 37} fontSize="11" fill="#8b93a9">rel. {show(MINORS[index])}</text>
      </g>
    </svg>
  );
}
