---
name: magnetic-assembly
description: Rules and recipe for creating a multi-part magnetic assembly task (e.g. assemble a flashlight, compass, lantern) using MagneticAssemblyEngine + AssemblyKit. Use whenever a stage asks the player to drag N parts into sockets.
---

# Magnetic Assembly Tasks

An assembly task is a `parentRig` container with N sockets and N draggable parts.
`MagneticAssemblyEngine` owns pointer handling, magnetic pull, lock-in springs,
invalid-drop bounces, and progressive hints. `AssemblyKit` derives part textures,
exact hit areas, and procedural recesses from **one complete-object image** plus
authored anchors — so fit/size/direction are correct by construction.

## 1. Author ONE complete image

Generate (or composite) a single PNG of the fully assembled object with every
part visibly seated in its port. Chroma-key → `public/assets/world1/<name>.png`.

Point `art.flashlightShell.url` (or another art key) at that image.

## 2. Place anchors in the backoffice

Open `/backoffice.html` → **Anchors** tab → select the art key:

- Click to add a circle anchor on each port.
- Set `id` to match the socket id (`battery`, `bulb`, …).
- Drag to fine-tune; edit radius / rotation.
- For sign planks, author `plank_upper` / `plank_lower` on `forkSign` with rotation.

Save. Anchors are stored on `art.<key>.anchors` in source-image pixels.

## 3. Wire the world JSON (data only)

```json
"stage1_assembly": {
  "sourceAsset": "flashlightShell",
  "sockets": [
    { "id": "battery", "anchorId": "battery" },
    { "id": "bulb", "anchorId": "bulb", "requiredPredecessorId": "battery" }
  ],
  "parts": [ /* hiding spots only — no per-part art required */ ]
}
```

Rules:
- Prefer `anchorId` over typed `localX/localY/magneticRadiusPx`.
- Every `part.targetSocketId` must reference an existing socket.
- Branch labels use `signAnchorId` pointing at `art.forkSign.anchors`.
- Soft magnetic pull begins at `magneticRadiusPx * 1.4` (derived from anchor shape).

## 4. Runtime (already wired in `main.ts`)

```ts
const kit = await buildAssemblyKit(renderer, texture, anchors, SHELL_SCALE);
const resolved = sockets.map((s) => socketFromAnchor(s, anchors, w, h, {x:0.5,y:0.5}, SHELL_SCALE));
// register resolved sockets; PartSprite from kit.parts; onPartLocked → kit.hideRecess
```

## 5. Non-negotiable engine behaviors

| Behavior | Implementation |
| --- | --- |
| Lift on grab | scale * 1.12, `back.out(2)`, 0.18s; rotation -> 0 |
| Soft pull while dragging | 35% blend toward socket inside `radius * 1.4` |
| Lock-in | `duration: 0.24, ease: 'back.out(2.2)'`, then rig scale pulse |
| Invalid drop | `elastic.out(1, 0.6)` home return; restore `homeScale` |
| Telemetry ordering | `markTaskCompleted()` BEFORE lock-in tween |
| Reparenting | On lock, sprite reparents into `parentRig` |

## 6. Checklist

- [ ] No guessing socket numbers — use Anchors tab.
- [ ] No `pointermove` handlers outside `MagneticAssemblyEngine`.
- [ ] Config validates via `src/config/worldConfig.schema.ts`.
- [ ] `npm test` passes (telemetry + anchors helpers).
- [ ] Optional: `?debugAnchors=1` overlay in the game preview.
