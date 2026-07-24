import { DemoSource } from "./demo-source.js?v=5";
import { computeRadarState } from "./engine.js?v=8";
import { KappsClient } from "./kapps-client.js?v=5";

const query = new URLSearchParams(location.search);
const isDemo = query.has("demo");
const debugEnabled = query.has("debug");
const darkMode = query.has("dark");
const rangeM = Math.max(5, Math.min(40, Number(query.get("range")) || 15));
const carLengthM = Math.max(2, Math.min(10, Number(query.get("length")) || 4.6));
const source = isDemo ? new DemoSource() : new KappsClient();

const elements = {
  radar: document.querySelector("#radar"),
  stage: document.querySelector("#stage"),
  front: document.querySelector("#front-sensor"),
  rear: document.querySelector("#rear-sensor"),
  left: document.querySelector("#left-cars"),
  right: document.querySelector("#right-cars"),
  status: document.querySelector("#status"),
  debug: document.querySelector("#debug"),
  debugConnection: document.querySelector("#debug-connection"),
  debugProximity: document.querySelector("#debug-proximity"),
  debugSpotter: document.querySelector("#debug-spotter"),
};

let telemetry = {};
let socketConnected = false;
let iracingConnected = false;

elements.debug.hidden = !debugEnabled;
elements.radar.classList.toggle("dark", darkMode);
document.documentElement.classList.toggle("debug-enabled", debugEnabled);

function updateScale() {
  const scale = Math.max(0.01, Math.min(innerWidth / 300, innerHeight / 400));
  document.documentElement.style.setProperty("--radar-scale", String(scale));
}

function renderSideCars(container, cars) {
  while (container.children.length < cars.length) {
    const car = document.createElement("i");
    car.className = "side-car";
    container.append(car);
  }
  while (container.children.length > cars.length) container.lastElementChild.remove();
  cars.forEach((car, index) => {
    container.children[index].style.top = `${car.top}px`;
  });
}

function formatDistance(value) {
  return Number.isFinite(value) ? `${value.toFixed(1)}m` : "—";
}

function render() {
  const state = computeRadarState(telemetry, { rangeM, carLengthM });
  const hasTelemetry = Object.keys(telemetry).length > 0;
  const visible = iracingConnected || hasTelemetry || isDemo;
  elements.radar.classList.toggle("inactive", !visible || !state.active);
  elements.front.style.clipPath = `inset(0 0 ${state.frontInset.toFixed(2)}% 0)`;
  elements.rear.style.clipPath = `inset(${state.rearInset.toFixed(2)}% 0 0 0)`;
  renderSideCars(elements.left, visible ? state.left : []);
  renderSideCars(elements.right, visible ? state.right : []);

  elements.status.textContent = isDemo
    ? "DEMO"
    : !socketConnected
      ? "WAITING FOR KAPPS"
      : !visible
        ? "WAITING FOR IRACING"
        : telemetry.IsInGarage
          ? "IN GARAGE"
          : "";

  if (debugEnabled) {
    elements.debugConnection.textContent = isDemo ? "DEMO" : iracingConnected ? "IRACING" : socketConnected ? "KAPPS" : "OFFLINE";
    elements.debugProximity.textContent = `F ${formatDistance(state.frontDistanceM)} · R ${formatDistance(state.rearDistanceM)}`;
    elements.debugSpotter.textContent = state.spotterLabel;
  }
}

source.addEventListener("socket", (event) => {
  socketConnected = event.detail.connected;
  if (!socketConnected) {
    telemetry = {};
    iracingConnected = false;
  }
  render();
});
source.addEventListener("telemetry", (event) => {
  telemetry = event.detail.data || telemetry;
  iracingConnected = event.detail.connected || Object.keys(telemetry).length > 0;
  render();
});

source.connect();
new ResizeObserver(updateScale).observe(document.documentElement);
updateScale();
render();
