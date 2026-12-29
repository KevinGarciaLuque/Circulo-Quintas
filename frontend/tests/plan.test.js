import { test } from "node:test";
import assert from "node:assert/strict";
import { addMonths, extend, fits, isActive, today } from "../src/music/plan.js";

test("el último día pagado todavía cuenta", () => {
  assert.equal(isActive("2027-01-10", "2027-01-10"), true);
  assert.equal(isActive("2027-01-10", "2027-01-11"), false);
  assert.equal(isActive(null, "2027-01-10"), false);
  assert.equal(today(Date.parse("2027-01-11T05:00:00Z")), "2027-01-10");
});

test("los meses no se pasan al mes siguiente", () => {
  assert.equal(addMonths("2027-01-31", 1), "2027-02-28");
  assert.equal(addMonths("2028-01-31", 1), "2028-02-29");
  assert.equal(addMonths("2026-12-15", 1), "2027-01-15");
  assert.equal(addMonths("2026-12-29", 12), "2027-12-29");
});

test("pagar antes suma; pagar atrasado cuenta desde hoy", () => {
  assert.equal(extend("2027-03-01", 1, "2027-02-10"), "2027-04-01");
  assert.equal(extend("2027-01-01", 1, "2027-02-10"), "2027-03-10");
  assert.equal(extend(null, 3, "2027-02-10"), "2027-05-10");
});

test("sin plan no se pasa del límite, pero lo que ya había se conserva", () => {
  assert.equal(fits(3, [1, 2], [1, 2, 3]), true);
  assert.equal(fits(3, [1, 2, 3], [1, 2, 3, 4]), false);
  assert.equal(fits(3, [1, 2, 3, 4, 5], [1, 2, 3, 4, 5]), true); // editar tras vencer
  assert.equal(fits(3, [1, 2, 3, 4, 5], [1, 2]), true);
  assert.equal(fits(3, [1, 2, 3, 4, 5], [1, 2, 3, 6]), false);
});
