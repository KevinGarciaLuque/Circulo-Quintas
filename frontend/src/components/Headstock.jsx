// Clavijero con un botón por cuerda. Las medidas son porcentajes sobre cada imagen:
// "peg" es el poste de la clavija y "nut" el punto de la cejuela por donde pasa la cuerda
const HEADS = {
  6: {
    image: "/afinador/guitarra.webp",
    height: 993,
    nutY: 81.8,
    strings: [
      { peg: [32.3, 58.4], nut: 34.5 },
      { peg: [32.3, 39.8], nut: 40.8 },
      { peg: [30.7, 21.3], nut: 47.1 },
      { peg: [70, 21.3], nut: 53.4 },
      { peg: [68.4, 39.8], nut: 59.7 },
      { peg: [68.2, 58.4], nut: 66 },
    ],
  },
  4: {
    image: "/afinador/ukelele.webp",
    height: 937,
    nutY: 80.7,
    strings: [
      { peg: [32.8, 51.6], nut: 37 },
      { peg: [31.9, 26.1], nut: 45.7 },
      { peg: [68.5, 26.1], nut: 54.3 },
      { peg: [67.8, 51.6], nut: 63 },
    ],
  },
};

export default function Headstock({ strings, active, done, inTune, chosen, onString }) {
  const head = HEADS[strings.length];
  const scale = head.height / 560; // el dibujo mide 100 de ancho
  const stroke = (i) => (i === active ? (inTune ? "var(--color-mint)" : "var(--color-gold)") : "#d6d3cc");

  const column = (side) =>
    head.strings.map(({ peg }, i) => {
      if ((peg[0] < 50 ? "left" : "right") !== side) return null;
      const string = strings[i];
      const ready = done.includes(i);
      const look = i === active ? (inTune ? "border-mint bg-mint text-night" : "border-gold bg-gold text-night") : ready ? "border-mint bg-mint/15 text-ink" : "border-line bg-night text-ink";
      return (
        <button key={string.id} className={`absolute left-0 flex h-12 w-12 -translate-y-1/2 cursor-pointer flex-col items-center justify-center rounded-full border-2 font-bold leading-none transition ${look}`} style={{ top: `${peg[1]}%` }} aria-pressed={chosen === i} aria-label={`Cuerda ${string.label}${string.octave}${ready ? ", afinada" : ""}`} onClick={() => onString(i)}>
          <span className="text-sm">{string.label}</span>
          <span className="mt-0.5 text-[10px] opacity-70">{ready ? "✓" : string.octave}</span>
        </button>
      );
    });

  return (
    <div className="mx-auto flex max-w-xs items-stretch justify-center gap-2">
      <div className="relative w-12 shrink-0">{column("left")}</div>
      <div className="relative w-full max-w-44 min-w-0 self-center [mask-image:linear-gradient(black_88%,transparent)]">
        <img src={head.image} alt="" width="560" height={head.height} className="block h-auto w-full" />
        <svg viewBox={`0 0 100 ${100 * scale}`} className="absolute inset-0 h-full w-full" aria-hidden="true">
          {head.strings.map(({ peg, nut }, i) => (
            <polyline key={i} points={`${peg[0]},${peg[1] * scale} ${nut},${head.nutY * scale} ${nut},${100 * scale}`} fill="none" stroke={stroke(i)} strokeWidth={i === active ? 1.3 : 0.75} strokeLinejoin="round" />
          ))}
        </svg>
      </div>
      <div className="relative w-12 shrink-0">{column("right")}</div>
    </div>
  );
}
