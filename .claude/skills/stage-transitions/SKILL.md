---
name: stage-transitions
description: Rules for continuous camera, character, lighting and audio transitions between stages inside one world using ContinuousWorldDirector. Use whenever adding a stage, a stopping point / fork, or an environmental change (day->night, weather, biome).
---

# Continuous Stage Transitions

A world is ONE continuous coordinate space. Stages are regions of `worldContainer` laid out
side-by-side along X. The character walks; the camera follows; the environment blends as a
function of where the character is. Nothing is unmounted and nothing is driven by a timer.

## 1. Layer stack (do not reorder)

```
app.stage
  daySkyLayer        screen-fixed, alpha 1 -> 0
  nightSkyLayer      screen-fixed, alpha 0 -> 1
  sceneRoot          ColorMatrixFilter lives here
    worldContainer   all stage art, x = -cameraX
    characterLayer   persistent character rig, x = -cameraX
  hud                screen-fixed buttons/panels
```

`characterRig.x` is a WORLD coordinate. The director scrolls `characterLayer` by the same
camera offset as `worldContainer`, so the character stays a persistent overlay (never
re-created, walk-cycle never reset) while living in world space.

## 2. Add a stage

1. Pick a world X range for the stage (e.g. 1400..2600) and draw its art into `worldContainer`
   at those coordinates in `src/presentation/`.
2. Add the destination X to the world config (e.g. `nightDestinationX`).
3. Move the character with `director.walkCharacterTo(x, durationSec, onArrived)`.
   The director pauses telemetry for the whole walk and uses `sine.inOut` so there is no
   abrupt start or stop.

## 3. Add an environmental transition

Describe it as a zone in the config:

```ts
transition_dayToNight: { startX: 1350, endX: 2350 }
```

Inside `ContinuousWorldDirector.updateEnvironmentByPosition(charX)`:

```ts
const p = clamp((charX - startX) / (endX - startX), 0, 1);
```

Everything downstream MUST be a pure function of `p`:
- sky alpha crossfade (`1 - p`, `p`)
- `ColorMatrixFilter` tint (warm day -> cool moonlight)
- flashlight beam cone alpha (fades in after `p > 0.5`)
- `onUpdateAudioCrossfade(p)` -> Howler volumes

Never use `gsap.to(sky, { alpha: 0, duration: 3 })` for an environment shift. If it is not
a function of `p`, it is wrong.

## 4. Stopping points (forks)

A fork is a world X where the character stops and the HUD offers Peek / Go per branch.

- `director.previewPathBranch(pathId, previewCameraX)` records the inspection in telemetry
  and pans the camera to the branch for 1.8s, then back. The character does not move.
- `director.commitToPath(pathId, destinationX)` records the commit timestamp FIRST, then
  walks the character.

Telemetry events (`markPathForkReached`, `recordPathPreview`, `recordPathCommitted`) are
recorded on the pointer event, before any tween.

## 5. Camera

`tick(deltaTime)` applies a frame-rate independent damped lerp toward `targetCameraX`.
Never set `worldContainer.x` directly. To look somewhere, change `targetCameraX`.

## 6. Checklist

- [ ] No stage container is ever removed from `worldContainer`.
- [ ] Character sprite instance is the same object before and after the transition.
- [ ] `telemetry.pauseTimerForAnimation()` is active during every automated walk/pan.
- [ ] Environmental values depend only on `p`.
