import assert from "node:assert/strict";
import test from "node:test";
import { diaMes, expiraEm } from "./previa.ts";

test("expira no fim do 7º dia depois de criada", () => {
  const fim = expiraEm("2026-12-14", 7);
  assert.equal(diaMes(fim), "21/12");
  assert.equal(diaMes(fim + 1), "22/12");
});

test("data errada quebra o build em vez de publicar prévia eterna", () => {
  assert.throws(() => expiraEm("14/12/2026", 7));
});
