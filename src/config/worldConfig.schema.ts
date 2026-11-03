// src/config/worldConfig.schema.ts
//
// Runtime validation for WorldConfig JSON. Pure TypeScript — no pixi/gsap.
// Used by the game boot path and the Vite backoffice plugin.
import { z } from 'zod';
import type { ScoringConfig, WorldConfig } from '../schemas/WorldSchema';

const Vec2Schema = z.object({
  x: z.number(),
  y: z.number(),
});

const AnchorShapeSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('circle'), r: z.number().positive() }),
  z.object({ kind: z.literal('rect'), w: z.number().positive(), h: z.number().positive() }),
  z.object({
    kind: z.literal('polygon'),
    points: z.array(Vec2Schema).min(3),
  }),
]);

const AssetAnchorSchema = z.object({
  id: z.string().min(1),
  x: z.number(),
  y: z.number(),
  rotation: z.number().optional(),
  shape: AnchorShapeSchema.optional(),
});

const SocketConfigSchema = z
  .object({
    id: z.string().min(1),
    anchorId: z.string().min(1).optional(),
    localX: z.number().optional(),
    localY: z.number().optional(),
    requiredPredecessorId: z.string().min(1).optional(),
    magneticRadiusPx: z.number().positive().optional(),
  })
  .superRefine((sock, ctx) => {
    if (sock.anchorId) return;
    if (sock.localX === undefined || sock.localY === undefined || sock.magneticRadiusPx === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'socket needs anchorId or localX/localY/magneticRadiusPx',
      });
    }
  });

const PropKindSchema = z.enum(['rock', 'hollow_tree', 'branch', 'path', 'bush']);

const HidingSpotConfigSchema = z.object({
  prop: PropKindSchema,
  worldX: z.number(),
  worldY: z.number(),
  peekOffset: Vec2Schema,
  propX: z.number().optional(),
  propY: z.number().optional(),
});

const PartConfigSchema = z.object({
  id: z.string().min(1),
  targetSocketId: z.string().min(1),
  homeX: z.number(),
  homeY: z.number(),
  initialRotation: z.number(),
  hidingSpot: HidingSpotConfigSchema,
});

const HintTimersConfigSchema = z.object({
  tier1: z.number().nonnegative(),
  tier2: z.number().nonnegative(),
  tier3: z.number().nonnegative(),
});

const AssemblyStageConfigSchema = z.object({
  taskId: z.string().min(1),
  hintTimersSeconds: HintTimersConfigSchema,
  rigBasePosition: Vec2Schema,
  sourceAsset: z.string().min(1).optional(),
  sockets: z.array(SocketConfigSchema).min(1),
  parts: z.array(PartConfigSchema).min(1),
});

const BranchConfigSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  previewCameraX: z.number(),
  signAnchorId: z.string().min(1).optional(),
});

const ForkConfigSchema = z.object({
  forkWorldX: z.number(),
  branches: z.array(BranchConfigSchema).min(1),
});

const TransitionZoneConfigSchema = z
  .object({
    startX: z.number(),
    endX: z.number(),
  })
  .refine((z0) => z0.startX < z0.endX, {
    message: 'transition startX must be < endX',
    path: ['endX'],
  });

const AudioConfigSchema = z.object({
  dayAmbienceUrl: z.string().nullable(),
  nightAmbienceUrl: z.string().nullable(),
});

const ArtAssetRefSchema = z.object({
  url: z.string().min(1),
  frames: z.number().int().positive().optional(),
  anchors: z.array(AssetAnchorSchema).optional(),
});

const ArtManifestSchema = z.object({
  skyDay: ArtAssetRefSchema,
  skyNight: ArtAssetRefSchema,
  hillsFar: ArtAssetRefSchema,
  treesMid: ArtAssetRefSchema,
  ground: ArtAssetRefSchema,
  rock: ArtAssetRefSchema,
  hollowTree: ArtAssetRefSchema,
  branch: ArtAssetRefSchema,
  bush: ArtAssetRefSchema,
  forkSign: ArtAssetRefSchema,
  nightOwl: ArtAssetRefSchema,
  workbench: ArtAssetRefSchema,
  flashlightShell: ArtAssetRefSchema,
  beamCone: ArtAssetRefSchema,
  shadow: ArtAssetRefSchema,
  uiPanel: ArtAssetRefSchema,
  uiButtonBlue: ArtAssetRefSchema,
  uiButtonGreen: ArtAssetRefSchema,
  charIdle: ArtAssetRefSchema,
  charWalk: ArtAssetRefSchema,
  charLook: ArtAssetRefSchema,
  parts: z.record(z.string(), ArtAssetRefSchema).optional(),
});

const ParallaxAssetSchema = z.enum(['hillsFar', 'treesMid', 'ground']);

const ParallaxLayerConfigSchema = z.object({
  asset: ParallaxAssetSchema,
  factor: z.number(),
  y: z.number(),
  height: z.number().positive(),
});

const NarrativeConfigSchema = z.object({
  loadingText: z.string().min(1),
  introStatus: z.string().min(1),
  hints: z.object({
    tier1: z.string().min(1),
    tier2: z.string().min(1),
    tier3: z.string().min(1),
  }),
  assembledStatus: z.string().min(1),
  forkArrivalStatus: z.string().min(1),
  forkPanelTitle: z.string().min(1),
  peekButton: z.string().min(1),
  goButton: z.string().min(1),
  peekingStatusTemplate: z.string().min(1),
  walkingToNightStatus: z.string().min(1),
  completeStatus: z.string().min(1),
  resultsTitle: z.string().min(1),
  resultLabels: z.object({
    total: z.string().min(1),
    impulsivity: z.string().min(1),
    processingSpeed: z.string().min(1),
    scaffolding: z.string().min(1),
    pathChosen: z.string().min(1),
  }),
  recommendationsTitle: z.string().min(1),
  defaultRecommendation: z.string().min(1),
  nightClearingLabel: z.string().min(1),
});

const ScoringConfigSchema = z
  .object({
    weights: z.object({
      impulsivity: z.number(),
      processingSpeed: z.number(),
      scaffolding: z.number(),
    }),
    exploration: z.object({
      both: z.number(),
      one: z.number(),
      none: z.number(),
    }),
    invalidDropPenaltyPer: z.number().nonnegative(),
    invalidDropPenaltyMax: z.number().nonnegative(),
    speed: z.object({
      targetSeconds: z.number().positive(),
      penaltyPerSecond: z.number().nonnegative(),
      floor: z.number().nonnegative(),
    }),
    hintPenalties: z.object({
      0: z.number().nonnegative(),
      1: z.number().nonnegative(),
      2: z.number().nonnegative(),
      3: z.number().nonnegative(),
    }),
    recommendations: z.object({
      inspectNone: z.string().min(1),
      invalidDrops: z.object({
        threshold: z.number().nonnegative(),
        text: z.string().min(1),
      }),
      hintTier: z.object({
        minTier: z.number().int().min(0).max(3),
        text: z.string().min(1),
      }),
    }),
  })
  .superRefine((scoring, ctx) => {
    const sum =
      scoring.weights.impulsivity +
      scoring.weights.processingSpeed +
      scoring.weights.scaffolding;
    if (Math.abs(sum - 1) > 1e-6) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `weights must sum to 1 (got ${sum})`,
        path: ['weights'],
      });
    }
  });

const DecorConfigSchema = z.object({
  bushXs: z.array(z.number()),
  walkToForkDurationSec: z.number().positive(),
});

const WorldConfigBaseSchema = z.object({
  worldId: z.string().min(1),
  worldWidth: z.number().positive(),
  characterStartX: z.number(),
  nightDestinationX: z.number(),
  stage1_assembly: AssemblyStageConfigSchema,
  stoppingPoint_fork: ForkConfigSchema,
  transition_dayToNight: TransitionZoneConfigSchema,
  audio: AudioConfigSchema,
  art: ArtManifestSchema,
  parallax: z.array(ParallaxLayerConfigSchema).min(1),
  narrative: NarrativeConfigSchema,
  scoring: ScoringConfigSchema,
  decor: DecorConfigSchema,
});

export const WorldConfigSchema = WorldConfigBaseSchema.superRefine((cfg, ctx) => {
  const sockets = cfg.stage1_assembly.sockets;
  const socketIds = new Set<string>();
  for (const s of sockets) {
    if (socketIds.has(s.id)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `duplicate socket id "${s.id}"`,
        path: ['stage1_assembly', 'sockets'],
      });
    }
    socketIds.add(s.id);
  }

  for (let i = 0; i < sockets.length; i++) {
    const pred = sockets[i]!.requiredPredecessorId;
    if (pred !== undefined && !socketIds.has(pred)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `requiredPredecessorId "${pred}" does not exist`,
        path: ['stage1_assembly', 'sockets', i, 'requiredPredecessorId'],
      });
    }
  }

  const partIds = new Set<string>();
  for (let i = 0; i < cfg.stage1_assembly.parts.length; i++) {
    const part = cfg.stage1_assembly.parts[i]!;
    if (partIds.has(part.id)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `duplicate part id "${part.id}"`,
        path: ['stage1_assembly', 'parts', i, 'id'],
      });
    }
    partIds.add(part.id);
    if (!socketIds.has(part.targetSocketId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `targetSocketId "${part.targetSocketId}" does not exist`,
        path: ['stage1_assembly', 'parts', i, 'targetSocketId'],
      });
    }
  }

  const branchIds = new Set<string>();
  for (let i = 0; i < cfg.stoppingPoint_fork.branches.length; i++) {
    const b = cfg.stoppingPoint_fork.branches[i]!;
    if (branchIds.has(b.id)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `duplicate branch id "${b.id}"`,
        path: ['stoppingPoint_fork', 'branches', i, 'id'],
      });
    }
    branchIds.add(b.id);
  }

  // Unique anchor ids per art asset
  for (const [artKey, ref] of Object.entries(cfg.art)) {
    if (!ref || typeof ref !== 'object' || !('anchors' in ref)) continue;
    const anchors = (ref as { anchors?: Array<{ id: string }> }).anchors;
    if (!anchors) continue;
    const seen = new Set<string>();
    for (let i = 0; i < anchors.length; i++) {
      const id = anchors[i]!.id;
      if (seen.has(id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `duplicate anchor id "${id}" on art.${artKey}`,
          path: ['art', artKey, 'anchors', i, 'id'],
        });
      }
      seen.add(id);
    }
  }

  // sourceAsset must exist on art
  const sourceKey = cfg.stage1_assembly.sourceAsset;
  if (sourceKey) {
    const artMap = cfg.art as Record<string, unknown>;
    if (!(sourceKey in artMap) || artMap[sourceKey] == null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `sourceAsset "${sourceKey}" not found on art`,
        path: ['stage1_assembly', 'sourceAsset'],
      });
    }
  }

  // Socket anchorIds must resolve on sourceAsset
  if (sourceKey) {
    const sourceRef = (cfg.art as Record<string, { anchors?: Array<{ id: string }> }>)[sourceKey];
    const anchorIds = new Set((sourceRef?.anchors ?? []).map((a) => a.id));
    for (let i = 0; i < sockets.length; i++) {
      const aid = sockets[i]!.anchorId;
      if (aid && !anchorIds.has(aid)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `anchorId "${aid}" not found on art.${sourceKey}`,
          path: ['stage1_assembly', 'sockets', i, 'anchorId'],
        });
      }
    }
  }

  // Branch signAnchorIds must resolve on forkSign
  const forkAnchors = new Set((cfg.art.forkSign.anchors ?? []).map((a) => a.id));
  for (let i = 0; i < cfg.stoppingPoint_fork.branches.length; i++) {
    const sid = cfg.stoppingPoint_fork.branches[i]!.signAnchorId;
    if (sid && !forkAnchors.has(sid)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `signAnchorId "${sid}" not found on art.forkSign`,
        path: ['stoppingPoint_fork', 'branches', i, 'signAnchorId'],
      });
    }
  }
});

export type WorldConfigParsed = z.infer<typeof WorldConfigSchema>;

/** Compile-time: parsed shape must be assignable to WorldConfig. */
type _AssertAssignable = WorldConfigParsed extends WorldConfig ? true : never;
const _assert: _AssertAssignable = true;
void _assert;

export type ValidationIssue = { path: string; message: string };

export function validateWorldConfig(
  data: unknown
): { ok: true; data: WorldConfig } | { ok: false; issues: ValidationIssue[] } {
  const result = WorldConfigSchema.safeParse(data);
  if (result.success) {
    return { ok: true, data: result.data as WorldConfig };
  }
  return {
    ok: false,
    issues: result.error.issues.map((i) => ({
      path: i.path.join('.') || '(root)',
      message: i.message,
    })),
  };
}

/** Default World 1 scoring — matches the historic hardcoded TelemetryEngine values. */
export const DEFAULT_WORLD1_SCORING: ScoringConfig = {
  weights: { impulsivity: 0.4, processingSpeed: 0.35, scaffolding: 0.25 },
  exploration: { both: 100, one: 60, none: 25 },
  invalidDropPenaltyPer: 8,
  invalidDropPenaltyMax: 40,
  speed: { targetSeconds: 15, penaltyPerSecond: 2.5, floor: 20 },
  hintPenalties: { 0: 0, 1: 10, 2: 25, 3: 45 },
  recommendations: {
    inspectNone:
      'Encourage pausing at stopping points to preview both trails before choosing.',
    invalidDrops: {
      threshold: 3,
      text: 'Practice visual-spatial part matching before dragging pieces.',
    },
    hintTier: {
      minTier: 2,
      text: 'Break multi-step assembly tasks into smaller guided sub-goals.',
    },
  },
};
