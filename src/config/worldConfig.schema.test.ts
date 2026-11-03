import { describe, expect, it } from 'vitest';
import { DEFAULT_WORLD1_SCORING, validateWorldConfig } from './worldConfig.schema';

function minimalValidWorld(overrides: Record<string, unknown> = {}): unknown {
  const base = {
    worldId: 'world_test',
    worldWidth: 3000,
    characterStartX: 180,
    nightDestinationX: 2600,
    stage1_assembly: {
      taskId: 'assemble_flashlight',
      hintTimersSeconds: { tier1: 12, tier2: 24, tier3: 36 },
      rigBasePosition: { x: 640, y: 300 },
      sockets: [
        { id: 'battery', localX: -82, localY: 6, magneticRadiusPx: 58 },
        {
          id: 'bulb',
          localX: 26,
          localY: 6,
          requiredPredecessorId: 'battery',
          magneticRadiusPx: 54,
        },
      ],
      parts: [
        {
          id: 'part_battery',
          targetSocketId: 'battery',
          homeX: 340,
          homeY: 505,
          initialRotation: -0.15,
          hidingSpot: {
            prop: 'rock',
            worldX: 340,
            worldY: 505,
            peekOffset: { x: 42, y: -6 },
          },
        },
        {
          id: 'part_bulb',
          targetSocketId: 'bulb',
          homeX: 1065,
          homeY: 385,
          initialRotation: -0.1,
          hidingSpot: {
            prop: 'branch',
            worldX: 1065,
            worldY: 385,
            peekOffset: { x: 0, y: 0 },
            propX: 960,
            propY: 520,
          },
        },
      ],
    },
    stoppingPoint_fork: {
      forkWorldX: 1250,
      branches: [
        { id: 'path_a', label: 'Path A', previewCameraX: 1650 },
        { id: 'path_b', label: 'Path B', previewCameraX: 1850 },
      ],
    },
    transition_dayToNight: { startX: 1350, endX: 2350 },
    audio: { dayAmbienceUrl: null, nightAmbienceUrl: null },
    art: {
      skyDay: { url: '/a.png' },
      skyNight: { url: '/a.png' },
      hillsFar: { url: '/a.png' },
      treesMid: { url: '/a.png' },
      ground: { url: '/a.png' },
      rock: { url: '/a.png' },
      hollowTree: { url: '/a.png' },
      branch: { url: '/a.png' },
      bush: { url: '/a.png' },
      forkSign: { url: '/a.png' },
      nightOwl: { url: '/a.png' },
      workbench: { url: '/a.png' },
      flashlightShell: { url: '/a.png' },
      beamCone: { url: '/a.png' },
      shadow: { url: '/a.png' },
      uiPanel: { url: '/a.png' },
      uiButtonBlue: { url: '/a.png' },
      uiButtonGreen: { url: '/a.png' },
      charIdle: { url: '/a.png', frames: 1 },
      charWalk: { url: '/a.png', frames: 5 },
      charLook: { url: '/a.png', frames: 2 },
      parts: {
        part_battery: { url: '/a.png', frames: 3 },
        part_bulb: { url: '/a.png', frames: 3 },
      },
    },
    parallax: [
      { asset: 'hillsFar', factor: 0.2, y: 200, height: 360 },
      { asset: 'treesMid', factor: 0.5, y: 80, height: 480 },
      { asset: 'ground', factor: 1.0, y: 420, height: 300 },
    ],
    narrative: {
      loadingText: 'Loading…',
      introStatus: 'Find the parts',
      hints: { tier1: 'h1', tier2: 'h2', tier3: 'h3' },
      assembledStatus: 'Ready!',
      forkArrivalStatus: 'Peek both',
      forkPanelTitle: 'Two trails',
      peekButton: 'Peek',
      goButton: 'Go!',
      peekingStatusTemplate: 'Peeking: {label}',
      walkingToNightStatus: 'Heading…',
      completeStatus: 'Done',
      resultsTitle: 'Assessment',
      resultLabels: {
        total: 'Total',
        impulsivity: 'Impulsivity',
        processingSpeed: 'Speed',
        scaffolding: 'Scaffolding',
        pathChosen: 'Path',
      },
      recommendationsTitle: 'Recommendations',
      defaultRecommendation: 'Great job.',
      nightClearingLabel: 'Night Clearing',
    },
    scoring: DEFAULT_WORLD1_SCORING,
    decor: { bushXs: [150, 450], walkToForkDurationSec: 2.8 },
  };
  return { ...base, ...overrides };
}

describe('validateWorldConfig', () => {
  it('accepts a minimal valid world', () => {
    const result = validateWorldConfig(minimalValidWorld());
    expect(result.ok).toBe(true);
  });

  it('rejects weights that do not sum to 1', () => {
    const result = validateWorldConfig(
      minimalValidWorld({
        scoring: {
          ...DEFAULT_WORLD1_SCORING,
          weights: { impulsivity: 0.5, processingSpeed: 0.3, scaffolding: 0.1 },
        },
      })
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.some((i) => i.path.includes('weights'))).toBe(true);
    }
  });

  it('rejects transition startX >= endX', () => {
    const result = validateWorldConfig(
      minimalValidWorld({ transition_dayToNight: { startX: 2000, endX: 1000 } })
    );
    expect(result.ok).toBe(false);
  });

  it('rejects unknown targetSocketId', () => {
    const world = minimalValidWorld() as {
      stage1_assembly: { parts: Array<{ targetSocketId: string }> };
    };
    world.stage1_assembly.parts[0]!.targetSocketId = 'missing';
    const result = validateWorldConfig(world);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.some((i) => i.message.includes('targetSocketId'))).toBe(true);
    }
  });

  it('rejects duplicate socket ids', () => {
    const world = minimalValidWorld() as {
      stage1_assembly: { sockets: Array<{ id: string }> };
    };
    world.stage1_assembly.sockets[1]!.id = 'battery';
    const result = validateWorldConfig(world);
    expect(result.ok).toBe(false);
  });

  it('rejects missing requiredPredecessorId', () => {
    const world = minimalValidWorld() as {
      stage1_assembly: { sockets: Array<{ requiredPredecessorId?: string }> };
    };
    world.stage1_assembly.sockets[1]!.requiredPredecessorId = 'nope';
    const result = validateWorldConfig(world);
    expect(result.ok).toBe(false);
  });
});
