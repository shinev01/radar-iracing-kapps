# Radar for Kapps

Native iRacing proximity radar for Kapps Custom Overlays.

<p align="center">
  <img src="docs/radar-demo.gif" alt="Radar for Kapps demo" width="300">
</p>

The overlay runs directly through Kapps: there is no separate telemetry server,
Electron process, SimHub instance, or terminal window. Kapps serves the static
files and supplies live iRacing telemetry through its own WebSocket.

## Features

- Transparent 300×400 overlay that scales to the available Kapps layer.
- Moving left/right warnings based on each opponent's longitudinal position.
- Support for car-left, car-right, three-wide, two-left, and two-right states.
- Front and rear proximity glow.
- Pit-lane filtering: track cars do not trigger warnings for a player in pit
  lane and pit-lane cars do not trigger warnings for a player on track.
- Radar remains available while the player is off track.
- 12% opacity while no proximity warning is active.
- Works when opened after iRacing is already running.

## Install

1. Run `Install-Kapps-App.cmd`.
2. Start Kapps **as administrator** once.
3. In `App → Settings → App Folder`, select
   `Documents\iRacing\CustomApps` and click `Save`.
4. In `Racing Overlay`, choose `Add Custom Overlay` and use:

   ```text
   Name: Radar
   URL:  http://127.0.0.1:8182/Radar/?v=8
   ```

After Kapps creates its folder link, it can be started normally.

## Test without iRacing

Open this URL while Kapps is running:

```text
http://127.0.0.1:8182/Radar/?demo=1&debug=1&v=8
```

The demo cycles through clear, car-left, three-wide, and car-right states.

Optional URL parameters:

- `debug=1` — connection, distance, and spotter diagnostics.
- `dark=1` — black grid and player car for light backgrounds.
- `range=20` — front/rear detection range in metres (5–40; default 15).
- `length=5.0` — player-car length in metres (2–10; default 4.6).

The unused part of a wider or taller layer remains transparent. Kapps shades a
selected layer while `Edit UI` is open; that temporary editing rectangle is not
drawn by Radar.

## Side detection

Kapps exposes iRacing's `CarLeftRight` spotter state and
`CarIdxLapDistPct` for every car. The overlay uses the spotter state for
left/right occupancy and recalculates the nearest opponent's longitudinal
position on every telemetry frame. Pit-lane state is matched between the player
and opponent before a warning is displayed.

## Development

```powershell
npm test
```

Node.js is required only for tests, not to run the overlay.
