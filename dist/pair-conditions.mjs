// Fixed simulation inputs. Forces are in world coordinates, newtons.
export const conditions = {
  clean: [1.2, [0, 0, 0]],
  slick: [0.015, [0, 0, 0]],
  moderate: [0.24, [0, 0, 0]],
  x34: [1.2, [3.4, 0, 0]],
  x38: [1.2, [3.8, 0, 0]],
  x40: [1.2, [4.0, 0, 0]],
  x42: [1.2, [4.2, 0, 0]],
  reverse: [1.2, [-3.8, 0, 0]],
  lateral: [1.2, [0, 4.2, 0]],
  downward: [1.2, [0, 0, -4.2]],
  combined: [0.24, [3.4, 0, 0]],
};
export const heldOut = [9321,23117,46049,80369,108433,210731];
export const pulse = {startStep:110, steps:14, dt:0.002};
export function profileFor(scenario) {
  if (!scenario.startsWith('pair-')) return null;
  const key=scenario.slice(5);
  if (!Object.hasOwn(conditions,key)) throw Error('Unknown comparison condition: '+key);
  const [friction,force]=conditions[key];
  return {key,friction,force, ...pulse};
}
