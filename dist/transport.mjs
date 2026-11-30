import {profileFor} from "./pair-conditions.mjs";
import {
  disturb,
  beforeRefresh,
  afterRelease,
  evaluateDrop,
} from "./transport-fixtures.mjs";
import * as THREE from "three";
import { Workbench } from "./studio-engine.mjs";
import { HOME } from "./studio-core.mjs";
import {
  bins,
  reachable,
  classifyBin,
  GripMonitor,
} from "./transport-policy.mjs";

const rest = [0.44, 0.065, 0.435],
  xyDist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const bodyName = (c) => (c === "red" ? "cube" : c);
const yieldUI = () => new Promise((resolve) => setTimeout(resolve, 0));

export class TransportCell extends Workbench {
  constructor(container, display) {
    super(
      container,
      () => {},
      () => {},
    );
    this.display = display;
    this.modelURL = "./assets/sorting.mjb.gz";
    this.renderer.shadowMap.enabled = false;
  }
  buildGeometry() {
    super.buildGeometry();
    for (const [name, [x, y]] of Object.entries(bins)) {
      const tag = new THREE.Mesh(
        new THREE.BoxGeometry(0.108, 0.009, 0.012),
        new THREE.MeshBasicMaterial({
          color: { red: 0xf14a3d, green: 0x34ad58, blue: 0x387ed4 }[name],
        }),
      );
      tag.position.set(x, y + 0.061, 0.38);
      tag.layers.set(1);
      this.scene.add(tag);
    }
  }
  animate() {
    /* Rendering is driven by live physics steps. */
  }
  reset() {}
  paint() {
    this.sync();
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
  log(event, details = {}) {
    const item = {
      t: +this.data.time.toFixed(3),
      color: this.color,
      event,
      ...details,
    };
    this.logbook.push(item);
    this.display(item);
  }
  setup(seed, scenario, single, color="red") {
    if(!Object.hasOwn(bins,color)) throw Error("Unknown cube color");
    const m = this.model,
      d = this.data;
    this.mj.mj_resetData(m, d);
    this.logbook = [];
    this.samples = [];
    this.drops = {};
    this.color = "red";
    this.marker.visible = false;
    this.fixture = { scenario, single, color, profile:profileFor(scenario), forceSteps:0 };
    d.qpos.set(HOME);
    d.qpos[7] = d.qpos[8] = 0.04;
    d.ctrl.set(HOME);
    d.ctrl[7] = 255;
    let state = seed >>> 0;
    const jitter = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return (state / 4294967296 - 0.5) * 0.025;
    };
    for (const [c, x] of Object.entries({
      red: 0.49,
      green: 0.36,
      blue: 0.62,
    })) {
      const name = bodyName(c),
        adr = m.jnt_qposadr[this.id("JOINT", name + "_joint")];
      d.qpos.set([x + jitter(), -0.12 + jitter(), 0.383, 1, 0, 0, 0], adr);
      const geom = this.id("GEOM", name + "_geom");
      m.geom_priority[geom] = 1;
      m.geom_friction[3 * geom] = 1.2;
    }
    m.body_pos.set(
      [
        scenario === "hidden" ? 0.49 : 0.62,
        -0.12,
        ["mixed", "hidden"].includes(scenario) ? 0.36 : -0.8,
      ],
      3 * this.id("BODY", "cover"),
    );
    m.body_pos.set([0.48, -0.2, -0.5], 3 * this.occluder);
    this.mj.mj_forward(m, d);
    for (let i = 0; i < 250; i++) this.mj.mj_step(m, d);
    if(this.fixture.profile){
      const id=this.id("BODY",bodyName(color));
      this.fixture.initial=Array.from(d.xpos.slice(3*id,3*id+3));
    }
    this.observations = 0;
    this.events = [];
    this.paint();
  }
  measure(color, view) {
    this.targetColor = color;
    const est = this.sense(view);
    if (!est) return null;
    return [est.position[0], est.position[1], est.surfaceZ];
  }
  observe() {
    return (
      this.measure(this.color, "front") || this.measure(this.color, "back")
    );
  }
  fingers() {
    const m = this.model,
      g = this.id("GEOM", bodyName(this.color) + "_geom"),
      ids = ["left_finger", "right_finger"].map((n) => this.id("BODY", n)),
      seen = new Set();
    const contacts = this.data.contact;
    for (let i = 0; i < contacts.size(); i++) {
      const c = contacts.get(i),
        other = c.geom1 === g ? c.geom2 : c.geom2 === g ? c.geom1 : -1;
      if (other >= 0 && ids.includes(m.geom_bodyid[other]))
        seen.add(m.geom_bodyid[other]);
      c.delete();
    }
    contacts.delete();
    return seen.size;
  }
  tcpPosition() {
    return Array.from(
      this.data.site_xpos.slice(3 * this.tcp, 3 * this.tcp + 3),
    );
  }
  async move(p, grip, seconds, hook = null, inject = false) {
    const d = this.data,
      a = Array.from(d.ctrl.slice(0, 7)),
      b = p ? this.ik(p) : a;
    d.ctrl[7] = grip;
    const n = Math.round(seconds / 0.002);
    try {
      for (let i = 1; i <= n; i++) {
        const u = Math.min(1, i / (n * 0.87)),
          s = u * u * (3 - 2 * u);
        for (let j = 0; j < 7; j++) d.ctrl[j] = a[j] + (b[j] - a[j]) * s;
        if (inject && !this.fixture.started) this.fixture.started = d.time;
        if (this.fixture.started) disturb(this, d.time - this.fixture.started);
        this.mj.mj_step(this.model, d);
        if (hook || this.evaluatingCarry) evaluateDrop(this);
        if (i % 20 === 0 && hook) {
          const stop = hook();
          if (stop) {
            d.ctrl.set(d.qpos.slice(0, 7));
            return stop;
          }
        }
        if (!this.fast && i % (this.displayStride || 20) === 0) {
          this.paint();
          await new Promise(requestAnimationFrame);
        }
      }
    } finally {
      d.xfrc_applied.fill(0);
    }
    this.paint();
    await yieldUI();
    return null;
  }
  canReachRest() {
    // Validate the fixed support pose using Panda forward kinematics after IK.
    const d = this.ikdata;
    d.qpos.set(this.ik(rest));
    this.mj.mj_forward(this.model, d);
    return (
      Math.hypot(...rest.map((v, i) => v - d.site_xpos[3 * this.tcp + i])) <
      0.012
    );
  }
  async grasp(xy, height) {
    await this.move([xy[0], xy[1], height], 255, 1.1);
    await this.move(null, 0, 0.8);
    await this.move([xy[0], xy[1], 0.62], 0, 1.3);
    return this.data.qpos[7] + this.data.qpos[8] > 0.018 && this.fingers() > 0;
  }
  async task(color, monitor) {
    this.color = color;
    this.fixture.started = null;
    this.log("observe");
    let p = this.observe();
    if (!reachable(p)) return p ? "outside_workspace" : "hidden";
    await this.move([p[0], p[1], 0.65], 255, 1.4);
    beforeRefresh(this, color);
    const fresh = this.observe();
    if (!reachable(fresh)) return fresh ? "outside_workspace" : "hidden";
    this.log("refresh", {
      previous: p,
      observed: fresh,
      shift_mm: 1000 * xyDist(p, fresh),
    });
    if (!(await this.grasp(fresh, 0.382))) return "empty_grasp";
    this.log("lift");
    const guard = new GripMonitor();
    const sample = () => {
      const tcp = this.tcpPosition(),
        position = this.measure(this.color, "observer"),
        fingers = this.fingers();
      const reading = guard.sample(position, tcp, fingers);
      this.samples.push({
        color,
        t: this.data.time,
        tcp,
        position,
        fingers,
        ...reading,
      });
      this.onReading?.(reading, fingers);
      if (this.previous !== reading.state) {
        this.log(reading.state);
        this.previous = reading.state;
      }
      if (
        monitor &&
        (reading.state === "lost" ||
          reading.state === "slip_suspected" ||
          guard.blind >= 8)
      )
        return reading.state;
    };
    this.previous = null;
    sample();
    let retried = false;
    while (true) {
      const dest = bins[color];
      const stop = await this.move([...dest, 0.62], 0, 1.6, sample, !retried);
      if (!stop) break;
      this.log("stop", { reason: stop });
      if (
        stop === "lost" ||
        stop === "unobservable" ||
        retried ||
        this.fingers() < 1
      ) {
        this.evaluatingCarry = true;
        let confirmed = stop === "lost";
        await this.move(null, 0, 0.4, () => {
          const state = sample();
          if (state === "lost") confirmed = true;
        });
        this.evaluatingCarry = false;
        return confirmed ? "lost" : "unrecoverable";
      }
      const at = this.tcpPosition();
      if (xyDist(at, rest) > 0.3 || !this.canReachRest())
        return "rest_unreachable";
      retried = true;
      this.log("rest");
      const aborted = await this.move([rest[0], rest[1], 0.6], 0, 1.35, () => {
        const state = sample();
        if (state === "lost" || state === "unobservable") return state;
      });
      if (aborted) return aborted === "lost" ? "lost" : "unrecoverable";
      await this.move(rest, 0, 1);
      await this.move(null, 255, 0.5);
      await this.move([rest[0], rest[1], 0.62], 255, 0.9);
      p = this.observe();
      if (!p || xyDist(p, rest) > 0.065 || p[2] < 0.433 || p[2] > 0.475)
        return "rest_unverified";
      this.log("regrasp");
      if (!(await this.grasp(p, rest[2]))) return "regrasp_failed";
      if(this.fixture.profile)this.log("regrasp_verified");
      Object.assign(guard, new GripMonitor());
      sample();
    }
    await this.move([...bins[color], 0.418], 0, 1.1);
    await this.move(null, 255, 0.6);
    await this.move([...bins[color], 0.68], 255, 1.1);
    afterRelease(this, color);
    const observed = this.observe();
    this.log("inspect_tray", { observed });
    return classifyBin(color, observed);
  }
  async run(
    seed,
    scenario,
    { single = false, monitor = true, fast = false, color = "red" } = {},
  ) {
    this.fast = fast;
    this.setup(seed, scenario, single,color);
    const start = this.data.time;
    const results = {},
      pending = [];
    for (const c of single ? [color] : Object.keys(bins)) {
      results[c] = await this.task(c, monitor);
      this.log(results[c]);
      if (["hidden", "outside_workspace"].includes(results[c])) pending.push(c);
    }
    for (const c of pending) {
      this.color = c;
      this.log("revisit");
      results[c] = await this.task(c, monitor);
      this.log(results[c]);
    }
    // Only evaluation reads actual object pose; never forwarded to control.
    const truth = {};
    for (const c of Object.keys(results)) {
      const id = this.id("BODY", bodyName(c));
      truth[c] = Array.from(this.data.xpos.slice(3 * id, 3 * id + 3));
    }
    return {
      seed,
      ...(this.fixture.profile ? {input:{...this.fixture.profile,initial:this.fixture.initial,target:bins[color],forceSteps:this.fixture.forceSteps}} : {}),
      scenario,
      monitor,
      results,
      truth,
      drops: this.drops,
      duration_s: this.data.time - start,
      events: this.logbook,
      samples: this.samples,
    };
  }
}
