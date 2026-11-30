import { bins } from "./transport-policy.mjs";
const bodyName = (c) => (c === "red" ? "cube" : c);
// Scenario-only physics inputs. Decisions receive camera, TCP and contact signals.
export function disturb(cell, t) {
  const { scenario, single } = cell.fixture,
    body = cell.id("BODY", bodyName(cell.color)),
    g = cell.id("GEOM", bodyName(cell.color) + "_geom");
  const testColor = single ? cell.fixture.color : "green";
  if (cell.color !== testColor) return;
  const profile=cell.fixture.profile;
  if(profile){
    const step=Math.round(t/profile.dt);
    const active=step>=profile.startStep && step<profile.startStep+profile.steps;
    cell.model.geom_friction[3*g]=profile.friction;
    cell.data.xfrc_applied.set(active ? profile.force : [0,0,0],6*body);
    if(active && profile.force.some(v=>v!==0))cell.fixture.forceSteps++;
    return;
  }
  if (scenario === "friction") cell.model.geom_friction[3 * g] = 0.015;
  cell.data.xfrc_applied[6 * body] =
    (scenario === "force" || scenario === "mixed" || scenario === "drop") &&
    t >= 0.22 &&
    t < 0.248
      ? scenario === "drop"
        ? 40
        : 3.4
      : 0;
}
// Injected test fixtures manipulate the simulated scene, never the observations.
export function beforeRefresh(cell, color) {
  if (color !== "red" || cell.fixture.shifted) return;
  const mode = cell.fixture.scenario;
  if (!["shift", "outside"].includes(mode)) return;
  cell.fixture.shifted = true;
  const adr = cell.model.jnt_qposadr[cell.id("JOINT", "cube_joint")];
  cell.data.qpos[adr] += mode === "shift" ? 0.038 : 0.3;
  cell.mj.mj_forward(cell.model, cell.data);
}
export function afterRelease(cell, color) {
  if (color !== "red") return;
  // A misplaced object or a newly occluded tray, for end-of-task validation.
  const mode = cell.fixture.scenario;
  if (mode === "wrong") {
    const adr = cell.model.jnt_qposadr[cell.id("JOINT", "cube_joint")];
    cell.data.qpos.set([...bins.green, 0.395], adr);
    cell.mj.mj_forward(cell.model, cell.data);
  } else if (mode === "unverified") {
    cell.model.body_pos.set([...bins.red, 0.372], 3 * cell.id("BODY", "cover"));
    cell.mj.mj_forward(cell.model, cell.data);
  }
}
export function evaluateDrop(cell) {
  const id = cell.id("BODY", bodyName(cell.color)),
    p = cell.data.xpos;
  if (Math.hypot(...cell.tcpPosition().map((v, k) => v - p[3 * id + k])) > 0.1)
    cell.drops[cell.color] = true;
}
