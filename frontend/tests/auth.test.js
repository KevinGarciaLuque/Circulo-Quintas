import test from "node:test";
import assert from "node:assert/strict";
import { checkPassword, cleanUser, hashPassword, readCookie } from "../server/auth.js";

test("la contraseña se guarda cifrada y se comprueba", async () => {
  const stored = await hashPassword("una-clave-larga");
  assert.ok(!stored.includes("una-clave-larga"));
  assert.ok(await checkPassword("una-clave-larga", stored));
  assert.ok(!(await checkPassword("otra-clave", stored)));
});

test("solo se aceptan usuarios válidos y campos conocidos", () => {
  const user = cleanUser({ name: " Ana ", email: "ANA@correo.com", role: "director", id: 1, password: "x" });
  assert.deepEqual(user, { name: "Ana", email: "ana@correo.com", role: "director" });
  assert.throws(() => cleanUser({ name: "Ana", email: "mal", role: "director" }));
  assert.throws(() => cleanUser({ role: "dueño" }, true));
  assert.equal(readCookie("a=1; cq_session=abc", "cq_session"), "abc");
});
