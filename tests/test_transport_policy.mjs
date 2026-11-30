import assert from "node:assert/strict";
import test from "node:test";
import {
  GripMonitor,
  classifyBin,
  reachable,
} from "../dist/transport-policy.mjs";

test("brief occlusion never supplies slip evidence and interrupts persistence", () => {
  const monitor = new GripMonitor(),
    tcp = [0.45, 0.05, 0.62];
  monitor.sample(tcp, tcp, 2);
  const shifted = [0.47, 0.05, 0.62];
  assert.equal(monitor.sample(shifted, tcp, 2).state, "tracking");
  assert.equal(monitor.sample(null, tcp, 0).state, "unobservable");
  assert.equal(monitor.sample(shifted, tcp, 2).state, "tracking");
  assert.equal(monitor.sample(shifted, tcp, 2).state, "slip_suspected");
});
test("joint motion alone is not slip; separated visible cube without contacts is lost", () => {
  const m = new GripMonitor();
  m.sample([0.4, 0, 0.64], [0.4, 0, 0.62], 2);
  assert.equal(m.sample([0.5, 0.1, 0.64], [0.5, 0.1, 0.62], 2).displacement, 0);
  m.sample([0.4, 0.1, 0.4], [0.5, 0.1, 0.62], 0);
  assert.equal(m.sample([0.4, 0.1, 0.4], [0.5, 0.1, 0.62], 0).state, "lost");
});
test("camera must localize the cube on the assigned tray", () => {
  assert.equal(classifyBin("red", null), "unverified");
  assert.equal(classifyBin("red", [0.33, 0.24, 0.412]), "wrong_tray");
  assert.equal(classifyBin("red", [0.48, 0.24, 0.62]), "outside_tray");
  assert.equal(classifyBin("red", [0.48, 0.24, 0.411]), "placed");
  assert.equal(reachable([0.8, 0, 0.4]), false);
});
