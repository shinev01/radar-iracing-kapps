import { SPOTTER } from "./engine.js?v=5";

export class DemoSource extends EventTarget {
  constructor() {
    super();
    this.timer = null;
  }

  connect() {
    const trackLengthM = 5000;
    const started = performance.now();
    this.dispatchEvent(new CustomEvent("socket", { detail: { connected: true } }));
    this.timer = setInterval(() => {
      const elapsed = (performance.now() - started) / 1000;
      const phase = elapsed % 12;
      const playerPct = (0.2 + elapsed * 0.004) % 1;
      let leftRight = SPOTTER.CLEAR;
      let sideDeltaM = 8;

      if (phase >= 2 && phase < 6) {
        leftRight = SPOTTER.LEFT;
        sideDeltaM = 3.8 - (phase - 2) * 1.7;
      } else if (phase >= 6 && phase < 9) {
        leftRight = SPOTTER.BOTH;
        sideDeltaM = -1.5 + (phase - 6) * 0.7;
      } else if (phase >= 9) {
        leftRight = SPOTTER.RIGHT;
        sideDeltaM = 1.2 + (phase - 9) * 1.8;
      }

      const pct = (meters) => (playerPct + meters / trackLengthM + 1) % 1;
      const data = {
        IsOnTrack: true,
        IsInGarage: false,
        CarLeftRight: leftRight,
        DriverInfo: { DriverCarIdx: 0 },
        WeekendInfo: { TrackLength: "5.0 km" },
        CarIdxLapDistPct: [playerPct, pct(sideDeltaM), pct(11 - Math.sin(elapsed) * 5), pct(-13 + Math.cos(elapsed) * 4)],
        CarIdxTrackSurface: [3, 3, 3, 3],
        CarIdxOnPitRoad: [false, false, false, false],
      };
      this.dispatchEvent(new CustomEvent("telemetry", {
        detail: { connected: true, data },
      }));
    }, 1000 / 30);
  }
}
