import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PIECES, RHYTHMS, barHits, barSeconds } from "../src/music/drums.js";

test("hay nueve ritmos y cada pista llena justo un compás", () => {
  assert.equal(RHYTHMS.length, 9);
  for (const r of RHYTHMS) {
    for (const [piece, pattern] of Object.entries(r.tracks)) {
      assert.ok(PIECES.includes(piece), piece);
      assert.equal(pattern.length, r.pulses * r.steps, `${r.name} ${piece}`);
    }
    assert.ok(barHits(r, 90).every((h) => h.time >= 0 && h.time < barSeconds(r, 90)));
  }
});

test("cada pieza tiene su grabación y se guarda para usar sin internet", () => {
  const worker = fs.readFileSync("public/sw.js", "utf8");
  for (const piece of PIECES) {
    assert.ok(fs.existsSync(`public/samples/drums/${piece}.mp3`), piece);
    assert.ok(worker.includes(`"${piece}"`), `${piece} no está en sw.js`);
  }
});
