# CLAUDE.md — Architectural Laws for Behavioral Assessment Quest Game

## 1. Core Architecture Separation (STRICT)
- NEVER mix behavioral telemetry timing with visual rendering or animation durations.
- All user interaction timestamps MUST be recorded via `TelemetryEngine` using `performance.now()` on the exact pointer event (`pointerup` / `pointerdown`) BEFORE any GSAP tween, camera pan, or character walk begins.
- Whenever the camera pans automatically or the character walks between stages, `telemetry.pauseTimerForAnimation()` MUST be active.

## 2. Task Assembly Rules (Issue #1 Prevention)
- NEVER implement task assembly using raw DOM drag-and-drop, React state re-renders on pointermove, or instant coordinate assignment (`part.x = socket.x`).
- Every assembly task MUST instantiate `MagneticAssemblyEngine` using a `WorldConfig` socket tree.
- Every part MUST:
  1. Exhibit soft magnetic attraction within `magneticRadiusPx * 1.4`.
  2. Reparent into `parentRig` upon lock so the assembled object moves as a single unit.
  3. Animate into its socket using `gsap.to(..., { duration: 0.24, ease: 'back.out(2.2)' })` followed by a parent rig scale pulse.
  4. Return to `(homeX, homeY)` via `elastic.out(1, 0.6)` on an invalid drop while incrementing `invalidDropCount`.

## 3. Stage Transition & Character Rules (Issue #2 Prevention)
- NEVER unmount Stage N and mount Stage N+1 as separate screens within the same world.
- All stages within a world MUST exist in a continuous coordinate space managed by `ContinuousWorldDirector`.
- The character rig MUST remain in a persistent overlay layer. Never reset walk-cycle frames during stage transitions.
- Environmental shifts (Day-to-Night sky alpha, `ColorMatrixFilter` ambient tint, and Howler audio fade) MUST be computed as a pure function of normalized character position `p = clamp((charX - startX) / (endX - startX), 0, 1)`—never on a hard timer.

## 4. Layer Boundaries (where code is allowed to live)
- `src/schemas/` — TypeScript interfaces only. No logic, no imports from `pixi.js`, `gsap`, `howler`, or `xstate`.
- `src/worlds/` — Authoritative world content as `*.world.json` (validated by `src/config/`). Adding a new world means adding a new JSON file here, not touching `src/core/`. Registry: `src/worlds/index.ts`.
- `src/config/` — Zod schemas + `DEFAULT_WORLD1_SCORING`. Pure validation; MUST NOT import `pixi.js` or `gsap`. Shared by the game boot path and the Vite backoffice plugin.
- `src/core/TelemetryEngine.ts`, `src/core/worldFlow.machine.ts`, `src/core/HintScheduler.ts` — Pure behavior. MUST NOT import `pixi.js` or `gsap`. These modules must run under Vitest in a Node environment. Scoring weights live in world JSON but `DEFAULT_WORLD1_SCORING` + tests remain the guarded reference.
- `src/core/MagneticAssemblyEngine.ts`, `src/core/ContinuousWorldDirector.ts`, `src/presentation/` — Presentation. May import `pixi.js` and `gsap`. May call `TelemetryEngine` but must never compute scores.
- `src/backoffice/`, `tools/`, `backoffice.html` — Dev-only control center. May not import `pixi.js` or `gsap`. Writes world JSON via the Vite plugin API; never ships in production builds.
- `src/main.ts` — Wiring only. Instantiates engines from config and subscribes the flow machine to the director/HUD.

## 5. Scoring Determinism
- `TelemetryEngine.evaluateWorld1` is a pure function of recorded stage data. Identical inputs MUST yield identical outputs. No `Math.random`, no `Date.now()`, no reading from the scene graph.
- Any change to scoring weights or thresholds MUST be accompanied by an updated test in `src/core/TelemetryEngine.test.ts`.

## 6. Skills
- Creating a new multi-part assembly task: read `.claude/skills/magnetic-assembly/SKILL.md`.
- Adding a stage or environmental transition: read `.claude/skills/stage-transitions/SKILL.md`.
