# HoloForge — Aerospace Sculpt & Wind Tunnel Studio

**Live Studio:** [holo-forge.vercel.app](https://holo-forge.vercel.app)

HoloForge (`by-Arnavvv`) is a real-time browser-based 3D CAD sculpting studio and aerodynamic wind tunnel built with **React 19**, **Three.js**, **TypeScript**, **Motion**, **Tailwind CSS**, and **MediaPipe Tasks Vision** — featuring a **30-second monochrome cursor-swarm opening showcase** (`Enter` / `Esc` / click to skip) and a pitch-black **Rose Bronze & Bordeaux** studio cockpit. Sculpt parametric aerospace shells and ergonomic meshes directly with mouse or webcam hand tracking, inspect thermal stress and slicer layers live, run particle airflow simulations, and export ready-to-slice `.stl` models.

---

## Core Capabilities

- **30s Cursor-Swarm Opening (`CinematicIntro`, `CursorSwarmCanvas`, `PerimeterComputerHud`)**
  - `3,600` micro-cursors assemble **HOLOFORGE** and compact **`by-Arnavvv`**, trace wires launch `7` hollow wireframe telemetry modules (`18.3s–26.7s`), then unlock unified illumination (`26.7s`) before dispersing into the 3D stage. Press `Enter`, `Escape`, or click once anytime to skip immediately.
- **Live 3D Mesh Sculpting (`SculptMesh`)**
  - Four brush modes: **Pull**, **Carve**, **Inflate**, and **Smooth** (`src/constants.ts`).
  - Toggleable **Mirror Symmetry** across the bilateral axis, adjustable brush radius & strength, and a **20-step Undo/Redo** stack.
- **Aerodynamic Presets (`GeometryFactory`)**
  - `1` **Drone Airfoil Wing** (`MK-I AERO`) — Swept NACA-profile wing with dihedral and washout (`240 mm`)
  - `2` **F1 Front Wing** (`GP-02 DF`) — Multi-plane contoured aero wing with endplates (`260 mm`)
  - `3` **Stealth UAV Hull** (`BWB-09`) — Blended wing-body chevron fuselage (`280 mm`)
  - `4` **Ergonomic Wrist Splint** (`MED-04`) — Contoured anatomical brace shell (`210 mm`)
  - `5` **Holographic Clay Sphere** (`CORE-00`) — High-resolution welded sculpting primitive (`140 mm`)
- **Real-Time Wind Tunnel & Inspection Modes**
  - **Wind Tunnel (`WindTunnel`)**: `3,800` GPU airflow particles with configurable velocity (`km/h`), Angle of Attack (`deg`), and one-click **Auto-Streamline**.
  - **Surface Inspection**: Switch seamlessly between **Holo**, **Thermal** (aerodynamic stress heatmap), and **Slicer** cross-section preview.
- **Aerodynamic & 3D-Print Telemetry (`AeroMetrics`)**
  - Live drag coefficient (`Cd`), `L/D Ratio`, drag history sparkline (`DragSparkline`), frontal area (`cm²`), volume (`cm³`), estimated PLA mass (`1.24 g/cm³`), estimated print duration, bounding dimensions (`mm`), and triangle count.
- **Dual Input + Voice Co-Pilot**
  - **Mouse Studio**: `Left-drag` Sculpt · `Right-drag` Orbit · `Scroll` Zoom.
  - **Hand Tracking (`HandTracker`, `GestureController`, `OneEuroFilter`)**: Webcam MediaPipe Vision dual-hand tracking for pinch sculpting, orbit, and deadband depth zoom.
  - **Voice Co-Pilot (`VoiceCommander`)**: Web Speech API voice triggers (`wind`, `heatmap`, `symmetry`, `optimize`, `slice`, `export`, `undo`, `reset`) paired with synthesized Web Audio telemetry feedback (`AudioEngine`).
- **One-Click STL Export**: Downloads a binary `.stl` mesh scaled to real-world millimeter print dimensions (`src/utils/download.ts`).

---

## Tech Stack

| Layer | Libraries |
| --- | --- |
| UI & Motion | React 19, TypeScript 5.7, Tailwind CSS 3.4, Motion (`motion/react`), Lucide React |
| 3D & Shaders | Three.js `0.174`, custom GLSL shaders |
| Computer Vision | `@mediapipe/tasks-vision`, One-Euro signal filtering |
| Build Tooling | Vite 6 |

---

## Local Development

### Prerequisites

- **Node.js** 18+ and **npm**
- A modern WebGL-capable browser (camera access optional, required only for Hand Tracking mode)

### Commands

```bash
# Install dependencies
npm install

# Start Vite development server
npm run dev

# Type-check and create production build in dist/
npm run build

# Preview production bundle locally
npm run preview
```

---

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `Enter` / `Esc` | Skip 30s Opening Sequence |
| `1` – `5` | Load CAD Preset |
| `W` | Toggle Wind Tunnel |
| `H` | Toggle Thermal Heatmap |
| `S` | Toggle Mirror Symmetry |
| `L` | Toggle Slicer Mode |
| `Space` | Run Auto-Streamline |
| `Z` / `Y` | Undo / Redo |
| `R` | Reset Active Geometry |
| `F` | Toggle Fullscreen |
| `E` | Export `.STL` |

---

## Repository Layout

```text
├── index.html                 # App shell & typography imports
├── package.json               # Scripts & dependencies
├── tailwind.config.js         # Obsidian palette & font stacks
├── vite.config.ts             # Vite + chunking configuration
└── src/
    ├── App.tsx                # Viewport host & HUD composition
    ├── constants.ts           # Presets, brush tools, hotkeys & aero constants
    ├── index.css              # Pitch-black OKLCH rose-bronze/bordeaux tokens & animations
    ├── types.ts               # Core engine, UI & telemetry interfaces
    ├── audio/
    │   └── AudioEngine.ts     # Web Audio procedural sound effects
    ├── components/
    │   ├── ui/
    │   │   ├── CinematicIntro.tsx       # 30s monochrome opening showcase (Enter/Esc/Click skip)
    │   │   ├── CursorSwarmCanvas.tsx    # 3,600 micro-cursor trajectory canvas engine
    │   │   ├── LiveCodeEcho.tsx         # Live typed CAD command stream
    │   │   ├── PerimeterComputerHud.tsx # 7 wireframe-first engineering modules (fill at 26.7s)
    │   │   ├── StudioCursor.tsx         # Physics-spring reticle & click ripples
    │   │   └── StudioPrimitives.tsx     # Glass surfaces & motion controls
    │   ├── BiometricPip.tsx   # Vision PiP & hand link status
    │   ├── BottomBar.tsx      # Controls legend & keyboard shortcuts
    │   ├── ControlWing.tsx    # Sculpt tools, inspection & wind tunnel panel
    │   ├── DragSparkline.tsx  # Live Cd trend sparkline
    │   ├── HudOverlays.tsx    # Status toasts & mode banners
    │   ├── TelemetryWing.tsx  # Aero & print metrics panel
    │   └── TopBar.tsx         # Brand bar, preset nav & export actions
    ├── engine/
    │   ├── AeroMetrics.ts
    │   ├── GeometryFactory.ts
    │   ├── HoloEngine.ts
    │   ├── SculptMesh.ts
    │   ├── SpatialField.ts
    │   ├── WindTunnel.ts
    │   └── shaders.ts
    ├── hooks/
    │   └── useHoloForge.ts
    ├── utils/
    │   ├── download.ts
    │   ├── geometry.ts
    │   └── math.ts
    └── vision/
        ├── GestureController.ts
        ├── HandTracker.ts
        ├── OneEuroFilter.ts
        └── VoiceCommander.ts
```
