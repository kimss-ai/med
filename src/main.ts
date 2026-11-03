// src/main.ts
//
// Wiring only. Instantiates engines from config and subscribes the flow machine
// to the director / HUD. No scoring logic.
import { Application, Circle, Container, Graphics } from 'pixi.js';
import gsap from 'gsap';
import { createActor } from 'xstate';

import { resolveWorldFromUrl } from './worlds/index';
import { TelemetryEngine } from './core/TelemetryEngine';
import { MagneticAssemblyEngine } from './core/MagneticAssemblyEngine';
import { ContinuousWorldDirector } from './core/ContinuousWorldDirector';
import { HintScheduler } from './core/HintScheduler';
import { AudioDirector } from './core/AudioDirector';
import { worldFlowMachine } from './core/worldFlow.machine';
import { socketFromAnchor } from './core/anchors';
import { Hud } from './presentation/Hud';
import { loadWorldArt, DESIGN_W, DESIGN_H, GROUND_Y } from './presentation/assets';
import { buildScene } from './presentation/sceneBuilder';
import { CharacterSprite } from './presentation/CharacterSprite';
import { PartSprite } from './presentation/PartSprite';
import { buildAssemblyKit, type AssemblyKit } from './presentation/AssemblyKit';

const SHELL_SCALE = 0.42;

async function bootstrap(): Promise<void> {
  const cfg = resolveWorldFromUrl();
  const narrative = cfg.narrative;
  const mount = document.getElementById('app');
  if (!mount) throw new Error('#app mount missing');

  // Loading hint while art downloads
  const loading = document.createElement('div');
  loading.textContent = narrative.loadingText;
  loading.style.cssText =
    'color:#fff;font:600 18px system-ui;position:absolute;inset:0;display:flex;align-items:center;justify-content:center;';
  mount.appendChild(loading);

  const art = await loadWorldArt(cfg.art);
  loading.remove();

  const app = new Application();
  await app.init({
    width: DESIGN_W,
    height: DESIGN_H,
    background: 0x87ceeb,
    antialias: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    autoDensity: true,
  });
  mount.appendChild(app.canvas);
  fitCanvas(app, mount);
  window.addEventListener('resize', () => fitCanvas(app, mount));

  // ---- Scene ----------------------------------------------------------------
  const scene = buildScene(cfg, art);
  const worldContainer = new Container();
  worldContainer.sortableChildren = true;
  const characterLayer = new Container();
  const sceneRoot = new Container();
  sceneRoot.addChild(worldContainer);
  sceneRoot.addChild(characterLayer);

  // Parallax layers live as siblings under stage (screen-space scroll by factor)
  // but we parent them under a dedicated layer so ambient filter can tint them.
  const parallaxRoot = new Container();
  for (const layer of scene.parallaxLayers) {
    parallaxRoot.addChild(layer.container);
  }

  app.stage.addChild(scene.daySky);
  app.stage.addChild(scene.nightSky);
  app.stage.addChild(parallaxRoot);
  app.stage.addChild(sceneRoot);

  worldContainer.addChild(scene.worldDecor);

  // Flashlight rig on workbench — AssemblyKit replaces the static shell sprite
  const flashlightRig = new Container();
  flashlightRig.sortableChildren = true;
  flashlightRig.x = cfg.stage1_assembly.rigBasePosition.x;
  flashlightRig.y = cfg.stage1_assembly.rigBasePosition.y;
  flashlightRig.addChild(scene.beamCone);
  worldContainer.addChild(flashlightRig);

  const sourceKey = cfg.stage1_assembly.sourceAsset ?? 'flashlightShell';
  const sourceTex = art.textures[sourceKey] ?? art.textures.flashlightShell!;
  const sourceAnchors = cfg.art.flashlightShell.anchors ?? [];
  const kit: AssemblyKit = await buildAssemblyKit(
    app.renderer,
    sourceTex,
    sourceAnchors,
    SHELL_SCALE
  );
  // Kit shell already includes the scaled source sprite + recesses
  kit.shell.zIndex = -1;
  flashlightRig.addChildAt(kit.shell, 0);
  // Hide legacy shell if scene still created one
  scene.flashlightShell.visible = false;

  // Character
  const character = new CharacterSprite(
    art.strips.charIdle ?? [art.textures.charIdle!],
    art.strips.charWalk ?? [art.textures.charIdle!],
    art.strips.charLook ?? [art.textures.charIdle!],
    art.textures.shadow!
  );
  character.fitHeight(160);
  character.x = cfg.characterStartX;
  character.y = GROUND_Y;
  characterLayer.addChild(character.rig);

  const hud = new Hud(
    narrative,
    art.textures.uiPanel!,
    art.textures.uiButtonBlue!,
    art.textures.uiButtonGreen!
  );
  app.stage.addChild(hud.root);

  // ---- Engines --------------------------------------------------------------
  const telemetry = new TelemetryEngine();
  const taskId = cfg.stage1_assembly.taskId;
  telemetry.startStage(taskId);

  const audio = new AudioDirector(cfg.audio);

  const director = new ContinuousWorldDirector(
    taskId,
    worldContainer,
    characterLayer,
    scene.daySky,
    scene.nightSky,
    character.rig,
    scene.beamCone,
    cfg.transition_dayToNight,
    telemetry,
    (p) => audio.setNightProgress(p)
  );
  sceneRoot.filters = [director.getAmbientFilter()];
  parallaxRoot.filters = [director.getAmbientFilter()];

  for (const layer of scene.parallaxLayers) {
    director.registerParallaxLayer(layer.container, layer.factor);
  }

  director.setWalkHooks(
    () => character.setState('walk'),
    () => character.setState('idle')
  );

  const partSprites = new Map<string, PartSprite>();
  let assemblyEngine: MagneticAssemblyEngine | null = null;
  let hints: HintScheduler | null = null;

  const flow = createActor(worldFlowMachine);
  flow.start();

  const onAllPartsAssembled = (): void => {
    hints?.stop();
    hud.setStatus(narrative.assembledStatus);

    // Carry pose: slightly in front of the torso so the shell doesn't bury the kid
    const handLocal = { x: 48, y: -70 };
    const handGlobal = character.rig.toGlobal({ x: handLocal.x, y: handLocal.y } as never);
    const targetInWorld = worldContainer.toLocal(handGlobal);

    telemetry.pauseTimerForAnimation();
    gsap.to(flashlightRig, {
      x: targetInWorld.x,
      y: targetInWorld.y,
      scale: 0.55,
      duration: 0.55,
      ease: 'power2.inOut',
      onComplete: () => {
        const local = character.rig.toLocal(flashlightRig.getGlobalPosition());
        character.rig.addChild(flashlightRig);
        flashlightRig.position.set(local.x, local.y);
        flashlightRig.scale.set(0.55);
        telemetry.resumeTimerAfterAnimation();
        flow.send({ type: 'ALL_PARTS_ASSEMBLED' });
      },
    });
  };

  const resolvedSockets = cfg.stage1_assembly.sockets.map((sock) =>
    socketFromAnchor(
      sock,
      sourceAnchors,
      sourceTex.width,
      sourceTex.height,
      { x: 0.5, y: 0.5 },
      SHELL_SCALE
    )
  );

  assemblyEngine = new MagneticAssemblyEngine(
    taskId,
    flashlightRig,
    telemetry,
    onAllPartsAssembled,
    (partId, vx) => partSprites.get(partId)?.setTiltFromVelocity(vx),
    (_socketId) => {
      // Keep recesses visible so locked parts read as seated in the cavities.
      // (Hiding them revealed the tiny icons baked into flashlight_complete.png.)
    }
  );

  for (const socket of resolvedSockets) {
    assemblyEngine.registerSocket(socket);
  }

  const WORLD_PART_SIZE = 64;

  for (const part of cfg.stage1_assembly.parts) {
    const socketCfg = cfg.stage1_assembly.sockets.find((s) => s.id === part.targetSocketId);
    const anchorId = socketCfg?.anchorId ?? part.targetSocketId;
    const anchor = sourceAnchors.find((a) => a.id === anchorId);
    const resolved = resolvedSockets.find((s) => s.id === part.targetSocketId);

    // Recess radius in rig-local px (matches AssemblyKit recess Graphics).
    const recessR =
      anchor?.shape?.kind === 'circle'
        ? anchor.shape.r * SHELL_SCALE
        : (resolved?.magneticRadiusPx ?? 24) / 1.1;

    // Dedicated part art (not kit cuts): complete-shell art paints tiny icons in
    // large holes, so cuts can never fill the socket. Scale part sprites so their
    // longest side matches the recess diameter when locked.
    const frames = art.strips[part.id] ?? [art.textures[part.id]!];
    const partSprite = new PartSprite(frames, {
      displaySize: WORLD_PART_SIZE,
      hitArea: new Circle(0, 0, WORLD_PART_SIZE * 0.55),
    });
    partSprites.set(part.id, partSprite);

    // Blend max-side fit (inscribes in circle) and min-side fit (fills circle):
    // tall strip art otherwise looks like thin sticks, pure min-fit overflows.
    const tex = frames[0]!;
    const maxDim = Math.max(tex.width, tex.height) || 1;
    const minDim = Math.min(tex.width, tex.height) || 1;
    const fillDiameter = recessR * 2 * 0.92;
    const maxSideFit = fillDiameter / WORLD_PART_SIZE;
    const minSideFit = maxSideFit * (maxDim / minDim);
    const lockedScale = maxSideFit * 0.35 + minSideFit * 0.65;

    const spot = part.hidingSpot;
    const homeX = spot.worldX + spot.peekOffset.x;
    const homeY = spot.worldY + spot.peekOffset.y;

    const z =
      spot.prop === 'rock' || spot.prop === 'hollow_tree'
        ? 25
        : spot.prop === 'branch'
          ? 22
          : 28;
    partSprite.root.zIndex = z;
    partSprite.root.rotation = part.initialRotation;
    worldContainer.addChild(partSprite.root);

    if (spot.prop === 'branch') {
      gsap.to(partSprite.root, {
        rotation: part.initialRotation + 0.08,
        duration: 1.4,
        yoyo: true,
        repeat: -1,
        ease: 'sine.inOut',
      });
    }

    assemblyEngine.registerPart({
      id: part.id,
      targetSocketId: part.targetSocketId,
      sprite: partSprite.root,
      homeX,
      homeY,
      initialRotation: part.initialRotation,
      isLocked: false,
      baseZIndex: z,
      lockedScale,
      homeScale: partSprite.root.scale.x,
    });
  }

  // Dev overlay: ?debugAnchors=1
  if (new URLSearchParams(window.location.search).has('debugAnchors')) {
    const overlay = new Graphics();
    overlay.zIndex = 50;
    overlay.eventMode = 'none';
    for (const pose of kit.localPoses.values()) {
      overlay.circle(pose.x, pose.y, 6).stroke({ width: 2, color: 0xff00aa });
      overlay.moveTo(pose.x, pose.y);
      overlay.lineTo(
        pose.x + Math.cos(pose.rotation) * 24,
        pose.y + Math.sin(pose.rotation) * 24
      );
      overlay.stroke({ width: 2, color: 0x00ffcc });
    }
    flashlightRig.addChild(overlay);
  }

  hints = new HintScheduler(cfg.stage1_assembly.hintTimersSeconds, telemetry, (tier) => {
    assemblyEngine?.triggerProgressiveHint(tier);
    if (tier === 1) hud.setStatus(narrative.hints.tier1);
    if (tier === 2) hud.setStatus(narrative.hints.tier2);
    if (tier === 3) hud.setStatus(narrative.hints.tier3);
  });

  app.stage.eventMode = 'static';
  app.stage.once('pointerdown', () => audio.ensurePlaying());

  // ---- Flow -----------------------------------------------------------------
  let previousValue = flow.getSnapshot().value;

  flow.subscribe((snapshot) => {
    if (snapshot.value === previousValue) return;
    previousValue = snapshot.value;

    if (snapshot.value === 'walkingToFork') {
      director.walkCharacterTo(
        cfg.stoppingPoint_fork.forkWorldX,
        cfg.decor.walkToForkDurationSec,
        () => {
          telemetry.markPathForkReached(taskId);
          character.setState('wait');
          flow.send({ type: 'ARRIVED_AT_FORK' });
        }
      );
    }

    if (snapshot.value === 'atFork') {
      character.setState('wait');
      hud.setStatus(narrative.forkArrivalStatus);
      hud.showForkPanel(
        cfg.stoppingPoint_fork.branches,
        (pathId) => {
          const branch = cfg.stoppingPoint_fork.branches.find((b) => b.id === pathId);
          if (!branch) return;
          flow.send({ type: 'PEEK_PATH', pathId });
          director.previewPathBranch(pathId, branch.previewCameraX);
          hud.setStatus(hud.formatPeekingStatus(branch.label));
        },
        (pathId) => {
          flow.send({ type: 'COMMIT_PATH', pathId });
        }
      );
    }

    if (snapshot.value === 'walkingToNight') {
      const pathId = snapshot.context.selectedPathId!;
      hud.hideForkPanel();
      hud.setStatus(narrative.walkingToNightStatus);
      director.commitToPath(pathId, cfg.nightDestinationX, () => {
        flow.send({ type: 'ARRIVED_NIGHT' });
      });
    }

    if (snapshot.value === 'complete') {
      const score = telemetry.evaluateWorld1(
        taskId,
        cfg.stoppingPoint_fork.branches.length,
        cfg.scoring
      );
      console.log('[World1 MedicalScore]', JSON.stringify(score, null, 2));
      console.log('[World1 Pickups]', telemetry.getStage(taskId)?.partPickupTimesMs);
      hud.setStatus(narrative.completeStatus);
      hud.showResults(score, snapshot.context.selectedPathId);
    }
  });

  app.ticker.add((ticker) => {
    director.tick(ticker.deltaTime);
    hints?.tick(ticker.deltaMS);
  });

  // ---- Dev harness ----------------------------------------------------------
  window.__world1 = {
    getState: () => ({
      flow: flow.getSnapshot().value,
      context: flow.getSnapshot().context,
      stage: telemetry.getStage(taskId),
      scoreReady: flow.getSnapshot().value === 'complete',
      partPositions: Object.fromEntries(
        [...partSprites.entries()].map(([id, p]) => {
          const g = p.root.getGlobalPosition();
          return [id, { x: g.x, y: g.y, z: p.root.zIndex }];
        })
      ),
    }),
    /** Dev helper: raise part and drag using live coords */
    dragPart: async (partId: string, toSocket: boolean) => {
      const partCfg = cfg.stage1_assembly.parts.find((p) => p.id === partId);
      const partSpr = partSprites.get(partId);
      if (!partCfg || !assemblyEngine || !partSpr) throw new Error(`Unknown part ${partId}`);
      const socket = resolvedSockets.find((s) => s.id === partCfg.targetSocketId)!;
      // Bring to front before synthetic pointer so hit-tests succeed
      partSpr.root.zIndex = 2000;
      const global = partSpr.root.getGlobalPosition();
      const fromX = global.x;
      const fromY = global.y;
      const toX = toSocket
        ? cfg.stage1_assembly.rigBasePosition.x + socket.localX
        : fromX + 40;
      const toY = toSocket
        ? cfg.stage1_assembly.rigBasePosition.y + socket.localY
        : fromY - 40;
      await simulateCanvasDrag(app.canvas, fromX, fromY, toX, toY);
    },
    forceAssemble: async () => {
      assemblyEngine?.forceAssembleAll();
      // Allow lock tweens + hand-carry + walk to fork to settle
      await new Promise((r) => setTimeout(r, 900));
    },
    peek: (pathId: string) => {
      const branch = cfg.stoppingPoint_fork.branches.find((b) => b.id === pathId);
      if (!branch) return;
      flow.send({ type: 'PEEK_PATH', pathId });
      director.previewPathBranch(pathId, branch.previewCameraX);
    },
    commit: (pathId: string) => {
      flow.send({ type: 'COMMIT_PATH', pathId });
    },
    /** Dev: inspect locked part scales vs recess sizes */
    debugParts: () => {
      const out: Record<string, unknown> = {};
      for (const [id, spr] of partSprites) {
        const partCfg = cfg.stage1_assembly.parts.find((p) => p.id === id);
        const sock = resolvedSockets.find((s) => s.id === partCfg?.targetSocketId);
        const anchorId =
          cfg.stage1_assembly.sockets.find((s) => s.id === partCfg?.targetSocketId)?.anchorId ??
          partCfg?.targetSocketId;
        const anchor = sourceAnchors.find((a) => a.id === anchorId);
        const recessR =
          anchor?.shape?.kind === 'circle' ? anchor.shape.r * SHELL_SCALE : undefined;
        const child = spr.root.children[0] as { scale?: { x: number }; texture?: { width: number; height: number } } | undefined;
        out[id] = {
          rootScale: spr.root.scale.x,
          childScale: child?.scale?.x,
          tex: child?.texture ? `${child.texture.width}x${child.texture.height}` : null,
          recessR,
          socketLocal: sock ? { x: sock.localX, y: sock.localY, mag: sock.magneticRadiusPx } : null,
          world: spr.root.getGlobalPosition(),
        };
      }
      return out;
    },
  };
}

async function simulateCanvasDrag(
  canvas: HTMLCanvasElement,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  steps = 16
): Promise<void> {
  const toClient = (dx: number, dy: number) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: r.left + dx * (r.width / DESIGN_W),
      y: r.top + dy * (r.height / DESIGN_H),
    };
  };

  const fire = (type: string, dx: number, dy: number, buttons: number) => {
    const { x, y } = toClient(dx, dy);
    const init: PointerEventInit = {
      bubbles: true,
      cancelable: true,
      composed: true,
      clientX: x,
      clientY: y,
      pointerId: 1,
      pointerType: 'mouse',
      isPrimary: true,
      buttons,
      button: buttons ? 0 : type === 'pointerup' ? 0 : -1,
      view: window,
    };
    canvas.dispatchEvent(new PointerEvent(type, init));
    if (type === 'pointermove') {
      window.dispatchEvent(new PointerEvent(type, init));
    }
  };

  fire('pointerdown', fromX, fromY, 1);
  await new Promise((r) => setTimeout(r, 30));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    fire('pointermove', fromX + (toX - fromX) * t, fromY + (toY - fromY) * t, 1);
    await new Promise((r) => setTimeout(r, 16));
  }
  fire('pointerup', toX, toY, 0);
  await new Promise((r) => setTimeout(r, 400));
}

function fitCanvas(app: Application, mount: HTMLElement): void {
  const scale = Math.min(mount.clientWidth / DESIGN_W, mount.clientHeight / DESIGN_H);
  const w = Math.floor(DESIGN_W * scale);
  const h = Math.floor(DESIGN_H * scale);
  app.canvas.style.width = `${w}px`;
  app.canvas.style.height = `${h}px`;
}

declare global {
  interface Window {
    __world1?: {
      getState: () => unknown;
      dragPart: (partId: string, toSocket: boolean) => Promise<void>;
      forceAssemble: () => Promise<void>;
      peek: (pathId: string) => void;
      commit: (pathId: string) => void;
      debugParts: () => unknown;
    };
  }
}

bootstrap().catch((err) => {
  console.error('Failed to bootstrap world', err);
  const mount = document.getElementById('app');
  if (mount) {
    const t = document.createElement('pre');
    t.style.color = '#fff';
    t.textContent = String(err);
    mount.appendChild(t);
  }
});
