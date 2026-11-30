import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { auditPair } from "../dist/pair-audit.mjs";
const load = (flag) =>
  JSON.parse(
    readFileSync(
      new URL(
        "../docs/transport-pairs/dev/single-41-pair-x38-" + flag + ".json",
        import.meta.url,
      ),
    ),
  );
test("paired sensors match until intervention; recovery then takes a different trajectory", () => {
  const off = load(0),
    on = load(1),
    proof = auditPair(off, on);
  assert.deepEqual(
    [proof.settings, proof.exposure, proof.observations],
    [true, true, true],
  );
  assert.ok(proof.count > 0 && proof.count < on.samples.length);
  on.samples.at(-1).position = null;
  assert.ok(auditPair(off, on).observations);
  on.samples[0].position = null;
  assert.equal(auditPair(off, on).observations, false);
});
test("mismatched layout and truncated pulse are rejected independently", () => {
  const off = load(0),
    on = load(1);
  on.input.initial[0] += 0.01;
  assert.equal(auditPair(off, on).settings, false);
  off.input.forceSteps = on.input.forceSteps = 1;
  assert.equal(auditPair(off, on).exposure, false);
});
