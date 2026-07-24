export const REQUEST_PARAMS = [
  "CarIdxLapDistPct",
  "CarIdxOnPitRoad",
  "CarIdxTrackSurface",
  "CarLeftRight",
  "DriverInfo",
  "IsInGarage",
  "IsOnTrack",
  "Speed",
  "WeekendInfo",
];

export function hasTelemetryData(data) {
  return Boolean(data && typeof data === "object" && Object.keys(data).length);
}

export class KappsClient extends EventTarget {
  constructor({ host = "127.0.0.1:8182", fps = 30, reconnectMs = 1500 } = {}) {
    super();
    this.host = host;
    this.fps = fps;
    this.reconnectMs = reconnectMs;
    this.data = {};
    this.socket = null;
    this.closed = false;
    this.iracingConnected = false;
  }

  connect() {
    this.closed = false;
    this.socket = new WebSocket(`ws://${this.host}/ws`);
    this.socket.addEventListener("open", () => {
      this.data = {};
      this.socket.send(JSON.stringify({
        fps: this.fps,
        readIbt: false,
        requestParams: REQUEST_PARAMS,
        requestParamsOnce: [],
      }));
      this.dispatchEvent(new CustomEvent("socket", { detail: { connected: true } }));
    });
    this.socket.addEventListener("message", (event) => this.#message(event));
    this.socket.addEventListener("close", () => {
      this.iracingConnected = false;
      this.dispatchEvent(new CustomEvent("socket", { detail: { connected: false } }));
      if (!this.closed) setTimeout(() => this.connect(), this.reconnectMs);
    });
    this.socket.addEventListener("error", () => this.socket?.close());
  }

  close() {
    this.closed = true;
    this.socket?.close();
  }

  #message(event) {
    let message;
    try {
      message = JSON.parse(event.data);
    } catch {
      return;
    }
    if (message.connected) {
      this.data = {};
      this.iracingConnected = true;
    }
    if (message.data) {
      Object.assign(this.data, message.data);
      // Kapps only emits its `connected` edge to clients that were already
      // listening. A custom overlay opened after iRacing can receive live data
      // immediately without ever receiving that edge.
      if (hasTelemetryData(message.data)) this.iracingConnected = true;
    }
    if (message.disconnected) this.iracingConnected = false;
    this.dispatchEvent(new CustomEvent("telemetry", {
      detail: { data: this.data, connected: this.iracingConnected },
    }));
  }
}
