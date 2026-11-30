// World-frame offsets are compared only during upright, fixed-orientation transport.
export class GripMonitor {
  constructor() {
    this.reference = null;
    this.suspect = 0;
    this.separated = 0;
    this.blind = 0;
  }
  sample(position, tcp, fingers) {
    if (!position) {
      this.blind++;
      this.suspect = this.separated = 0;
      return { state: "unobservable" };
    }
    this.blind = 0;
    const offset = position.map((v, i) => v - tcp[i]);
    const displacement = this.reference
      ? Math.hypot(...offset.map((v, i) => v - this.reference[i]))
      : 0;
    if (!this.reference && fingers === 2) this.reference = offset;
    const far = Math.hypot(...offset) > 0.08;
    this.separated = far && fingers === 0 ? this.separated + 1 : 0;
    const warning = !!this.reference && displacement > 0.008;
    this.suspect = warning ? this.suspect + 1 : 0;
    return {
      state:
        this.separated >= 2
          ? "lost"
          : this.suspect >= 2
            ? "slip_suspected"
            : "tracking",
      displacement,
      fingers,
    };
  }
}
export const bins = {
  red: [0.48, 0.24],
  green: [0.33, 0.24],
  blue: [0.62, 0.24],
};
export function reachable(p) {
  return p && p[0] >= 0.27 && p[0] <= 0.68 && Math.abs(p[1]) <= 0.34;
}
export function classifyBin(color, p) {
  if (!p) return "unverified";
  for (const [key, xy] of Object.entries(bins)) {
    if (
      Math.abs(p[0] - xy[0]) < 0.041 &&
      Math.abs(p[1] - xy[1]) < 0.042 &&
      p[2] > 0.377 &&
      p[2] < 0.433
    )
      return key === color ? "placed" : "wrong_tray";
  }
  return "outside_tray";
}
