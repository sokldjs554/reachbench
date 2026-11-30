// Compare actual inputs, including all transport observations through the first divergence.
export function auditPair(off, on) {
  const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const stop = on.events.find((e) => e.event === "stop");
  const prefix = (run) =>
    run.samples.filter((s) => !stop || s.t <= stop.t + 0.00001);
  const refresh = (run) => run.events.find((e) => e.event === "refresh");
  const expected = off.input.force.some((v) => v !== 0) ? off.input.steps : 0;
  return {
    settings:
      off.monitor === false &&
      on.monitor === true &&
      off.seed === on.seed &&
      off.scenario === on.scenario &&
      equal(off.input, on.input),
    exposure:
      off.input.forceSteps === expected && on.input.forceSteps === expected,
    observations:
      !!refresh(off) &&
      prefix(off).length > 0 &&
      equal(refresh(off), refresh(on)) &&
      equal(prefix(off), prefix(on)),
    count: prefix(off).length,
  };
}
