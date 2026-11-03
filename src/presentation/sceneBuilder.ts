// src/presentation/sceneBuilder.ts
//
// Builds sky, parallax, props, workbench, flashlight shell, fork, night clearing from config.
import {
  Container,
  Sprite,
  TilingSprite,
  Text,
  Graphics,
  Texture,
} from 'pixi.js';
import gsap from 'gsap';
import type { WorldConfig, PropKind } from '../schemas/WorldSchema';
import type { LoadedArt } from './assets';
import { DESIGN_W, DESIGN_H, GROUND_Y } from './assets';


export interface ParallaxEntry {
  container: Container;
  factor: number;
}

export interface BuiltScene {
  daySky: Sprite;
  nightSky: Sprite;
  parallaxLayers: ParallaxEntry[];
  worldDecor: Container;
  workbench: Sprite;
  flashlightShell: Sprite;
  beamCone: Sprite;
  propSprites: Map<string, Sprite>;
}

function propTextureKey(prop: PropKind): string | null {
  switch (prop) {
    case 'rock':
      return 'rock';
    case 'hollow_tree':
      return 'hollowTree';
    case 'branch':
      return 'branch';
    case 'bush':
      return 'bush';
    case 'path':
      return null;
  }
}

/**
 * Stacked Text layers that read as letters carved into wood.
 * Caller rotates the container to match each plank's tilt.
 */
function makeCarvedWoodLabel(text: string, fontSize = 15): Container {
  const root = new Container();
  root.eventMode = 'none';

  const styleBase = {
    fontSize,
    fontFamily: 'Georgia, "Times New Roman", serif',
    fontWeight: '700' as const,
  };

  const groove = new Text({
    text,
    style: { ...styleBase, fill: 0x0d0704 },
  });
  groove.anchor.set(0.5);
  groove.position.set(1.5, 1.5);
  groove.alpha = 0.9;
  root.addChild(groove);

  const mid = new Text({
    text,
    style: { ...styleBase, fill: 0x2a160c },
  });
  mid.anchor.set(0.5);
  mid.position.set(0.7, 0.7);
  root.addChild(mid);

  const lip = new Text({
    text,
    style: { ...styleBase, fill: 0xd7b48a },
  });
  lip.anchor.set(0.5);
  lip.position.set(-1.2, -1.2);
  lip.alpha = 0.8;
  root.addChild(lip);

  const fill = new Text({
    text,
    style: { ...styleBase, fill: 0x4a2c14 },
  });
  fill.anchor.set(0.5);
  root.addChild(fill);

  return root;
}

/**
 * Grounded support tree. The leafy limb sprouts from mid-trunk BELOW the canopy
 * so the wood-to-wood joint is visible against open sky (not lost inside leaves).
 */
function makeSupportTreeWithBranch(
  groundX: number,
  groundY: number,
  branchTex: Texture,
  canopyTex?: Texture
): { tree: Container; branch: Sprite } {
  const tree = new Container();
  tree.x = groundX;
  tree.y = groundY;
  tree.eventMode = 'none';
  tree.zIndex = 5;

  const trunk = new Graphics();
  trunk.roundRect(-22, -280, 44, 280, 12).fill(0x5d4037);
  trunk.roundRect(-17, -280, 14, 280, 6).fill({ color: 0x3e2723, alpha: 0.45 });
  // Visible crotch where the low limb attaches
  trunk.ellipse(18, -118, 20, 16).fill(0x4e342e);
  tree.addChild(trunk);

  const addBush = (x: number, y: number, sc: number) => {
    if (!canopyTex) return;
    const leaf = new Sprite(canopyTex);
    leaf.anchor.set(0.5);
    leaf.position.set(x, y);
    leaf.scale.set(sc);
    leaf.eventMode = 'none';
    tree.addChild(leaf);
  };

  // Canopy sits ABOVE the limb so the branch hangs clear underneath
  if (canopyTex) {
    addBush(0, -250, 0.42);
    addBush(-48, -225, 0.34);
    addBush(40, -230, 0.34);
    addBush(6, -285, 0.3);
  } else {
    trunk.circle(0, -250, 60).fill(0x2e7d32);
    trunk.circle(-44, -225, 42).fill(0x1b5e20);
    trunk.circle(40, -230, 44).fill(0x388e3c);
  }

  // Thick drawn limb from trunk out into open air (reads as attached wood)
  const limb = new Graphics();
  limb.roundRect(10, -126, 100, 18, 9).fill(0x6d4c41);
  limb.roundRect(14, -124, 92, 6, 3).fill({ color: 0x8d6e63, alpha: 0.5 });
  limb.ellipse(14, -117, 18, 15).fill(0x4e342e);
  tree.addChild(limb);

  // Leafy tip sits on the end of that limb (stem overlaps the drawn wood)
  const branch = new Sprite(branchTex);
  branch.anchor.set(0.08, 0.55);
  const maxDim = Math.max(branchTex.width, branchTex.height) || 1;
  branch.scale.set(100 / maxDim);
  branch.x = 55;
  branch.y = -118;
  branch.rotation = 0.05;
  branch.eventMode = 'none';
  tree.addChild(branch);

  gsap.to(branch, {
    rotation: 0.12,
    duration: 1.7,
    yoyo: true,
    repeat: -1,
    ease: 'sine.inOut',
  });

  return { tree, branch };
}

function makeTrailLabel(text: string, x: number, y: number, fill: number): Text {
  const label = new Text({
    text,
    style: {
      fill,
      fontSize: 15,
      fontWeight: '800',
      fontFamily: 'system-ui',
      dropShadow: { color: 0x000000, blur: 3, distance: 1, alpha: 0.7 },
    },
  });
  label.anchor.set(0.5);
  label.x = x;
  label.y = y;
  label.zIndex = 12;
  label.eventMode = 'none';
  return label;
}

/** Dirt ribbon along a trail segment (upper = negative dy, lower = positive). */
function makeTrailRibbon(
  x0: number,
  x1: number,
  groundY: number,
  dy: number,
  color: number
): Graphics {
  const g = new Graphics();
  g.zIndex = 3;
  g.eventMode = 'none';
  const mid = (x0 + x1) / 2;
  g.moveTo(x0, groundY);
  g.quadraticCurveTo(mid, groundY + dy, x1, groundY + dy * 0.4);
  g.stroke({ width: 22, color, alpha: 0.55 });
  g.moveTo(x0, groundY + 3);
  g.quadraticCurveTo(mid, groundY + dy + 3, x1, groundY + dy * 0.4 + 3);
  g.stroke({ width: 10, color: 0x3e2723, alpha: 0.25 });
  return g;
}

/**
 * At the fork: two dirt paths diverge (upper / lower) and vanish into the trees.
 * This sells "two choices" without revealing either destination.
 */
function makeForkPathSplit(forkX: number, groundY: number): Container {
  const root = new Container();
  root.zIndex = 3;
  root.eventMode = 'none';

  const g = new Graphics();
  // Shared approach
  g.moveTo(forkX - 80, groundY + 6);
  g.lineTo(forkX + 20, groundY + 4);
  g.stroke({ width: 26, color: 0x6d4c41, alpha: 0.5 });

  // Upper trail (Firefly Bridge) — rises and veers away
  g.moveTo(forkX + 20, groundY + 4);
  g.quadraticCurveTo(forkX + 180, groundY - 28, forkX + 340, groundY - 40);
  g.stroke({ width: 20, color: 0x8d6e63, alpha: 0.55 });

  // Lower trail (Owl Hollow) — dips into denser ground
  g.moveTo(forkX + 20, groundY + 4);
  g.quadraticCurveTo(forkX + 200, groundY + 36, forkX + 360, groundY + 44);
  g.stroke({ width: 20, color: 0x5d4037, alpha: 0.55 });

  root.addChild(g);

  // Tiny trailhead markers so the split reads at a glance
  const up = new Text({
    text: '↑',
    style: { fill: 0xfff59d, fontSize: 18, fontWeight: '800', fontFamily: 'system-ui' },
  });
  up.anchor.set(0.5);
  up.x = forkX + 150;
  up.y = groundY - 55;
  up.eventMode = 'none';
  root.addChild(up);

  const down = new Text({
    text: '↓',
    style: { fill: 0xb3e5fc, fontSize: 18, fontWeight: '800', fontFamily: 'system-ui' },
  });
  down.anchor.set(0.5);
  down.x = forkX + 170;
  down.y = groundY + 58;
  down.eventMode = 'none';
  root.addChild(down);

  return root;
}

/** Dense grove that occludes both destinations from the fork camera. */
function makeTrailBlockerGrove(
  startX: number,
  groundY: number,
  bushTex?: Texture,
  treeTex?: Texture
): Container {
  const root = new Container();
  root.zIndex = 15;
  root.eventMode = 'none';

  const xs = [0, 70, 150, 230, 310, 390, 470, 560, 640];
  xs.forEach((dx, i) => {
    if (treeTex && i % 2 === 0) {
      const t = new Sprite(treeTex);
      t.anchor.set(0.5, 1);
      const maxDim = Math.max(treeTex.width, treeTex.height) || 1;
      t.scale.set((150 + (i % 3) * 20) / maxDim);
      t.x = startX + dx;
      t.y = groundY + (i % 2 === 0 ? 10 : 18);
      t.eventMode = 'none';
      root.addChild(t);
    }
    if (bushTex) {
      const b = new Sprite(bushTex);
      b.anchor.set(0.5, 1);
      b.scale.set(0.34 + (i % 4) * 0.04);
      b.x = startX + dx + 30;
      b.y = groundY + 28;
      b.eventMode = 'none';
      root.addChild(b);
    }
  });

  // Soft mist band so paths feel like they disappear into the woods
  const mist = new Graphics();
  mist.ellipse(startX + 320, groundY - 40, 360, 90).fill({ color: 0xcfd8dc, alpha: 0.28 });
  mist.ellipse(startX + 480, groundY - 20, 280, 70).fill({ color: 0xeceff1, alpha: 0.22 });
  mist.eventMode = 'none';
  root.addChild(mist);

  return root;
}

/** Wooden footbridge with drifting firefly dots — Firefly Bridge peek landmark. */
function makeFireflyBridge(worldX: number, groundY: number): Container {
  const root = new Container();
  root.x = worldX;
  root.y = groundY;
  root.zIndex = 9;
  root.eventMode = 'none';

  const g = new Graphics();
  // Creek water (wide, readable)
  g.ellipse(0, 18, 140, 22).fill({ color: 0x29b6f6, alpha: 0.55 });
  g.ellipse(-40, 14, 50, 8).fill({ color: 0xb3e5fc, alpha: 0.35 });
  // Bank posts
  g.roundRect(-130, -90, 18, 95, 4).fill(0x4e342e);
  g.roundRect(112, -90, 18, 95, 4).fill(0x4e342e);
  // Deck planks
  g.roundRect(-120, -36, 240, 26, 4).fill(0xa1887f);
  g.roundRect(-115, -28, 230, 5, 1).fill({ color: 0x3e2723, alpha: 0.4 });
  g.roundRect(-110, -18, 50, 8, 2).fill(0x8d6e63);
  g.roundRect(-40, -18, 50, 8, 2).fill(0x8d6e63);
  g.roundRect(30, -18, 50, 8, 2).fill(0x8d6e63);
  // Rope rail
  g.moveTo(-122, -78);
  g.quadraticCurveTo(0, -100, 122, -78);
  g.stroke({ width: 4, color: 0xffe0b2 });
  g.moveTo(-122, -62);
  g.quadraticCurveTo(0, -80, 122, -62);
  g.stroke({ width: 3.5, color: 0xd7ccc8 });
  root.addChild(g);

  for (let i = 0; i < 9; i++) {
    const bug = new Graphics();
    bug.circle(0, 0, 3.5 + (i % 3)).fill({ color: 0xfff176, alpha: 0.95 });
    bug.circle(0, 0, 9).fill({ color: 0xffee58, alpha: 0.28 });
    bug.x = -90 + i * 22;
    bug.y = -110 - (i % 3) * 14;
    bug.eventMode = 'none';
    root.addChild(bug);
    gsap.to(bug, {
      y: bug.y - 16,
      x: bug.x + (i % 2 === 0 ? 12 : -12),
      duration: 1.1 + i * 0.1,
      yoyo: true,
      repeat: -1,
      ease: 'sine.inOut',
    });
  }

  return root;
}

export function buildScene(cfg: WorldConfig, art: LoadedArt): BuiltScene {
  const daySky = new Sprite(art.textures.skyDay);
  daySky.width = DESIGN_W;
  daySky.height = DESIGN_H;

  const nightSky = new Sprite(art.textures.skyNight);
  nightSky.width = DESIGN_W;
  nightSky.height = DESIGN_H;
  nightSky.alpha = 0;

  const parallaxLayers: ParallaxEntry[] = [];
  for (const layer of cfg.parallax) {
    const tex = art.textures[layer.asset];
    if (!tex) continue;
    const wrap = new Container();
    const tile = new TilingSprite({
      texture: tex,
      width: cfg.worldWidth + DESIGN_W,
      height: layer.height,
    });
    tile.alpha = layer.asset === 'hillsFar' ? 0.85 : 1;
    tile.y = 0;
    wrap.y = layer.y;
    wrap.addChild(tile);
    parallaxLayers.push({ container: wrap, factor: layer.factor });
  }

  const worldDecor = new Container();
  worldDecor.sortableChildren = true;
  const propSprites = new Map<string, Sprite>();

  // Scatter props for each part hiding spot
  for (const part of cfg.stage1_assembly.parts) {
    const key = propTextureKey(part.hidingSpot.prop);
    if (!key) continue;
    const tex = art.textures[key];
    if (!tex) continue;

    if (part.hidingSpot.prop === 'branch') {
      // Own the branch as a child of a grounded tree — fixes the "floating cloud" look
      const trunkX = part.hidingSpot.propX ?? part.hidingSpot.worldX;
      const { tree, branch } = makeSupportTreeWithBranch(
        trunkX,
        GROUND_Y + 20,
        tex,
        art.textures.bush
      );
      worldDecor.addChild(tree);
      propSprites.set(part.id, branch);
      continue;
    }

    const spr = new Sprite(tex);
    spr.anchor.set(0.5, 1);
    const maxDim = Math.max(tex.width, tex.height) || 1;
    spr.scale.set(140 / maxDim);
    spr.x = part.hidingSpot.propX ?? part.hidingSpot.worldX;
    spr.y = part.hidingSpot.propY ?? GROUND_Y + 20;
    spr.eventMode = 'none';
    spr.zIndex =
      part.hidingSpot.prop === 'rock' || part.hidingSpot.prop === 'hollow_tree' ? 20 : 5;
    worldDecor.addChild(spr);
    propSprites.set(part.id, spr);
  }

  // Extra bushes for depth
  const bushTex = art.textures.bush;
  if (bushTex) {
    for (const x of cfg.decor.bushXs) {
      const b = new Sprite(bushTex);
      b.anchor.set(0.5, 1);
      b.scale.set(0.35);
      b.x = x;
      b.y = GROUND_Y + 30;
      b.zIndex = 4;
      b.eventMode = 'none';
      worldDecor.addChild(b);
    }
  }

  // Workbench stump under the flashlight rig
  const workbench = new Sprite(art.textures.workbench);
  workbench.anchor.set(0.5, 0.5);
  workbench.scale.set(0.55);
  workbench.x = cfg.stage1_assembly.rigBasePosition.x;
  workbench.y = cfg.stage1_assembly.rigBasePosition.y + 70;
  workbench.zIndex = 8;
  workbench.eventMode = 'none';
  worldDecor.addChild(workbench);

  const flashlightShell = new Sprite(art.textures.flashlightShell);
  flashlightShell.anchor.set(0.5);
  flashlightShell.scale.set(0.42);
  flashlightShell.zIndex = -1;
  flashlightShell.eventMode = 'none';

  const beamCone = new Sprite(art.textures.beamCone);
  beamCone.anchor.set(0, 0.5);
  beamCone.scale.set(0.55);
  beamCone.x = 90;
  beamCone.y = 0;
  beamCone.alpha = 0;
  beamCone.zIndex = 20;
  beamCone.eventMode = 'none';

  // Fork signpost + carved labels seated on the planks
  const fork = new Sprite(art.textures.forkSign);
  fork.anchor.set(0.5, 1);
  fork.scale.set(0.55);
  fork.x = cfg.stoppingPoint_fork.forkWorldX;
  fork.y = GROUND_Y + 20;
  fork.zIndex = 10;
  fork.eventMode = 'none';
  worldDecor.addChild(fork);

  // Labels from authored forkSign anchors (center + rotation in source pixels)
  const forkAnchors = cfg.art.forkSign.anchors ?? [];
  const forkScale = fork.scale.x;
  const forkTex = art.textures.forkSign!;
  const forkTexW = forkTex.width;
  const forkTexH = forkTex.height;
  for (const branch of cfg.stoppingPoint_fork.branches) {
    const anchor = forkAnchors.find((a) => a.id === branch.signAnchorId);
    const label = makeCarvedWoodLabel(branch.label, 15);
    if (anchor) {
      // Sprite anchor (0.5, 1) → convert source px to world
      label.x = fork.x + (anchor.x - forkTexW * 0.5) * forkScale;
      label.y = fork.y + (anchor.y - forkTexH) * forkScale;
      label.rotation = anchor.rotation ?? 0;
    } else {
      // Fallback if anchors missing
      label.x = fork.x;
      label.y = fork.y - fork.height * 0.55;
    }
    label.zIndex = 11;
    worldDecor.addChild(label);
  }

  // --- Fork choice staging -------------------------------------------------
  // At the fork camera, the kid must NOT already see either destination.
  // Peek pans to a landmark that lives past a blocker grove, on a separate trail.
  const forkX = cfg.stoppingPoint_fork.forkWorldX;
  worldDecor.addChild(makeForkPathSplit(forkX, GROUND_Y + 20));
  worldDecor.addChild(
    makeTrailBlockerGrove(forkX + 520, GROUND_Y + 20, art.textures.bush, art.textures.hollowTree)
  );

  // Distinct peek landmarks — MUST sit past the fork viewport's right edge
  // (fork cam ≈ forkX-350 → view ends ≈ forkX+930). Separated by > DESIGN_W
  // so one peek never reveals the other trail.
  for (const branch of cfg.stoppingPoint_fork.branches) {
    const focusX = branch.previewCameraX;
    const isBridge =
      branch.id.includes('bridge') || /firefly|bridge/i.test(branch.label);

    if (isBridge) {
      // Upper trail: bridge sits slightly elevated
      worldDecor.addChild(makeFireflyBridge(focusX, GROUND_Y - 10));
      worldDecor.addChild(
        makeTrailLabel(branch.label, focusX, GROUND_Y - 175, 0xfff59d)
      );
      // Soft upper-path ridge leading into the bridge clearing
      worldDecor.addChild(makeTrailRibbon(focusX - 280, focusX - 40, GROUND_Y + 8, -18, 0x8d6e63));
    } else {
      // Lower trail: denser hollow, ground-level
      const hollow = new Sprite(art.textures.hollowTree ?? art.textures.nightOwl);
      hollow.anchor.set(0.5, 1);
      const maxDim = Math.max(hollow.texture.width, hollow.texture.height) || 1;
      hollow.scale.set(170 / maxDim);
      hollow.x = focusX;
      hollow.y = GROUND_Y + 28;
      hollow.zIndex = 10;
      hollow.eventMode = 'none';
      worldDecor.addChild(hollow);
      worldDecor.addChild(
        makeTrailLabel(branch.label, focusX, GROUND_Y - 160, 0xb3e5fc)
      );
      worldDecor.addChild(makeTrailRibbon(focusX - 280, focusX - 40, GROUND_Y + 26, 14, 0x5d4037));
      // Extra undergrowth so this clearing reads as a different biome
      if (art.textures.bush) {
        for (const [dx, sc] of [
          [-90, 0.32],
          [95, 0.36],
          [40, 0.28],
        ] as const) {
          const b = new Sprite(art.textures.bush);
          b.anchor.set(0.5, 1);
          b.scale.set(sc);
          b.x = focusX + dx;
          b.y = GROUND_Y + 30;
          b.zIndex = 4;
          b.eventMode = 'none';
          worldDecor.addChild(b);
        }
      }
    }
  }

  // Night clearing owl (final destination — past both peek landmarks)
  const owl = new Sprite(art.textures.nightOwl);
  owl.anchor.set(0.5, 1);
  owl.scale.set(0.5);
  owl.x = cfg.nightDestinationX;
  owl.y = GROUND_Y + 20;
  owl.zIndex = 10;
  owl.eventMode = 'none';
  worldDecor.addChild(owl);

  const clearingLabel = new Text({
    text: cfg.narrative.nightClearingLabel,
    style: { fill: 0xcfd8dc, fontSize: 16, fontWeight: '700', fontFamily: 'system-ui' },
  });
  clearingLabel.anchor.set(0.5);
  clearingLabel.x = cfg.nightDestinationX;
  clearingLabel.y = GROUND_Y - 140;
  clearingLabel.zIndex = 11;
  clearingLabel.eventMode = 'none';
  worldDecor.addChild(clearingLabel);

  return {
    daySky,
    nightSky,
    parallaxLayers,
    worldDecor,
    workbench,
    flashlightShell,
    beamCone,
    propSprites,
  };
}
