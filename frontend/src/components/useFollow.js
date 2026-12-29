import { useEffect, useRef, useState } from "react";
import { followSong } from "../music/audio.js";
import { chordBeats, tapsToBeats } from "../music/follow.js";
import { findRhythm } from "../music/drums.js";

// Acompañamiento de la canción en el escenario: tocarla o marcar a mano sus cambios
export default function useFollow({ chords, timing, bars, bpm, rhythm, instrument, drums, onTiming, onError }) {
  const [mode, setMode] = useState(null); // null, "play" o "mark"
  const [cursor, setCursor] = useState(0);
  const [jump, setJump] = useState(0); // obliga a reiniciar desde otro acorde
  const from = useRef(0);
  const taps = useRef([]);
  const [tapped, setTapped] = useState(0);
  const count = chords.length;
  const key = chords.join(" ");
  const marks = timing?.join(",") ?? "";

  const moveTo = (i) => {
    from.current = i;
    setCursor(i);
  };

  useEffect(() => {
    if (mode !== "play") return;
    const list = key.split(" ");
    const { pulses } = findRhythm(rhythm);
    return followSong({
      chords: list,
      beats: chordBeats(list.length, marks ? marks.split(",").map(Number) : null, pulses, bars),
      bpm, instrument, rhythm, drums,
      from: from.current,
      onChord: moveTo,
      onEnd: () => {
        setMode(null);
        moveTo(0);
      },
      onError: (error) => {
        setMode(null);
        onError(error.message);
      },
    });
  }, [mode, jump, key, marks, bars, bpm, rhythm, instrument, drums, onError]);

  const stopMarking = (save) => {
    if (save && taps.current.length > 1) onTiming(tapsToBeats(taps.current, bpm));
    taps.current = [];
    setTapped(0);
    setMode(null);
    moveTo(0);
  };

  return {
    mode, cursor, tapped,
    play: () => count > 0 && setMode("play"),
    stop: () => setMode(null),
    pick: (i) => {
      if (mode === "mark") return;
      moveTo(i);
      setJump((n) => n + 1);
    },
    reset: () => {
      taps.current = [];
      setTapped(0);
      setMode(null);
      moveTo(0);
    },
    mark: () => {
      taps.current = [];
      setTapped(0);
      moveTo(0);
      setMode("mark");
    },
    // Cada toque es el comienzo de un acorde; el último cierra la canción
    tap: () => {
      taps.current.push(performance.now() / 1000);
      setTapped(taps.current.length);
      if (taps.current.length > count) stopMarking(true);
      else setCursor(taps.current.length - 1);
    },
    finish: () => stopMarking(true),
    cancel: () => stopMarking(false),
  };
}
