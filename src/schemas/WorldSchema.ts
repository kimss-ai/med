// src/schemas/WorldSchema.ts
//
// Layer 1: Declarative World Config.
// Pure TypeScript interfaces. This file MUST NOT import pixi.js, gsap, howler or xstate.

export interface Vec2 {
  x: number;
  y: number;
}

/** Shape of an authored anchor on a raster asset (source-image pixels). */
export type AnchorShape =
  | { kind: 'circle'; r: number }
  | { kind: 'rect'; w: number; h: number }
  | { kind: 'polygon'; points: Vec2[] };

/** Named attachment point on an art asset, in source-image pixel space. */
export interface AssetAnchor {
  id: string;
  x: number;
  y: number;
  /** Radians, clockwise in Pixi Y-down space */
  rotation?: number;
  shape?: AnchorShape;
}

export interface SocketConfig {
  /** e.g. 'battery', 'bulb', 'reflector', 'lens_cap' */
  id: string;
  /**
   * When set, localX/localY/magneticRadiusPx are derived at boot from
   * `art[sourceAsset].anchors[anchorId]` (see AssemblyKit / anchors.ts).
   */
  anchorId?: string;
  /** Position relative to the assembly parent rig origin (required if no anchorId) */
  localX?: number;
  localY?: number;
  /** Enforces assembly order: this socket is locked until the predecessor is filled */
  requiredPredecessorId?: string;
  /** Lock-in radius in px. Soft magnetic pull begins at 1.4x this value. */
  magneticRadiusPx?: number;
}

export type PropKind = 'rock' | 'hollow_tree' | 'branch' | 'path' | 'bush';

export interface HidingSpotConfig {
  prop: PropKind;
  /** World X of the prop / part rest position */
  worldX: number;
  /** World Y of the part rest position */
  worldY: number;
  /** Offset of the peeking part relative to the prop center (visual half-hide) */
  peekOffset: Vec2;
  /** Prop sprite world position (defaults to worldX/worldY if omitted) */
  propX?: number;
  propY?: number;
}

export interface PartConfig {
  id: string;
  targetSocketId: string;
  /** World coordinates where the part returns on invalid drop */
  homeX: number;
  homeY: number;
  /** Radians. Small varied values make the hide look natural. */
  initialRotation: number;
  /** Where the part is organically scattered in the world */
  hidingSpot: HidingSpotConfig;
}

export interface HintTimersConfig {
  tier1: number;
  tier2: number;
  tier3: number;
}

export interface AssemblyStageConfig {
  taskId: string;
  hintTimersSeconds: HintTimersConfig;
  rigBasePosition: Vec2;
  /**
   * ArtManifest key for the complete assembled object image
   * (e.g. "flashlightShell"). Parts/recesses derive from that asset's anchors.
   */
  sourceAsset?: string;
  sockets: SocketConfig[];
  parts: PartConfig[];
}

export interface BranchConfig {
  id: string;
  label: string;
  /** Camera X to pan to while the kid previews this branch */
  previewCameraX: number;
  /** Anchor id on art.forkSign for label placement (center + rotation) */
  signAnchorId?: string;
}

export interface ForkConfig {
  /** World X where the character stops to decide */
  forkWorldX: number;
  branches: BranchConfig[];
}

export interface TransitionZoneConfig {
  /** World X where the environment starts shifting (p = 0) */
  startX: number;
  /** World X where the shift is complete (p = 1) */
  endX: number;
}

export interface AudioConfig {
  /** URL of daytime ambience loop, or null for a silent no-op */
  dayAmbienceUrl: string | null;
  /** URL of nighttime ambience loop, or null for a silent no-op */
  nightAmbienceUrl: string | null;
}

export interface ArtAssetRef {
  url: string;
  /** Horizontal strip frame count (1 = single image) */
  frames?: number;
  /** Authored attachment points in source-image pixels */
  anchors?: AssetAnchor[];
}

export interface ArtManifest {
  skyDay: ArtAssetRef;
  skyNight: ArtAssetRef;
  hillsFar: ArtAssetRef;
  treesMid: ArtAssetRef;
  ground: ArtAssetRef;
  rock: ArtAssetRef;
  hollowTree: ArtAssetRef;
  branch: ArtAssetRef;
  bush: ArtAssetRef;
  forkSign: ArtAssetRef;
  nightOwl: ArtAssetRef;
  workbench: ArtAssetRef;
  flashlightShell: ArtAssetRef;
  beamCone: ArtAssetRef;
  shadow: ArtAssetRef;
  uiPanel: ArtAssetRef;
  uiButtonBlue: ArtAssetRef;
  uiButtonGreen: ArtAssetRef;
  charIdle: ArtAssetRef;
  charWalk: ArtAssetRef;
  charLook: ArtAssetRef;
  /** Optional legacy per-part strips; cut-from-source kit makes these unnecessary */
  parts?: Record<string, ArtAssetRef>;
}

export interface ParallaxLayerConfig {
  /** Key into ArtManifest for the layer texture */
  asset: keyof Pick<ArtManifest, 'hillsFar' | 'treesMid' | 'ground'>;
  factor: number;
  y: number;
  height: number;
}

export interface NarrativeHintsConfig {
  tier1: string;
  tier2: string;
  tier3: string;
}

export interface NarrativeResultLabels {
  total: string;
  impulsivity: string;
  processingSpeed: string;
  scaffolding: string;
  pathChosen: string;
}

/** All player-facing copy for a world. Templates may include `{label}` placeholders. */
export interface NarrativeConfig {
  loadingText: string;
  introStatus: string;
  hints: NarrativeHintsConfig;
  assembledStatus: string;
  forkArrivalStatus: string;
  forkPanelTitle: string;
  peekButton: string;
  goButton: string;
  /** e.g. "Peeking: {label}" */
  peekingStatusTemplate: string;
  walkingToNightStatus: string;
  completeStatus: string;
  resultsTitle: string;
  resultLabels: NarrativeResultLabels;
  recommendationsTitle: string;
  defaultRecommendation: string;
  nightClearingLabel: string;
}

export interface ScoringWeights {
  impulsivity: number;
  processingSpeed: number;
  scaffolding: number;
}

export interface ScoringExploration {
  both: number;
  one: number;
  none: number;
}

export interface ScoringSpeed {
  targetSeconds: number;
  penaltyPerSecond: number;
  floor: number;
}

export interface ScoringHintPenalties {
  0: number;
  1: number;
  2: number;
  3: number;
}

export interface ScoringInvalidDropsRec {
  threshold: number;
  text: string;
}

export interface ScoringHintTierRec {
  minTier: number;
  text: string;
}

export interface ScoringRecommendations {
  inspectNone: string;
  invalidDrops: ScoringInvalidDropsRec;
  hintTier: ScoringHintTierRec;
}

/** Pure scoring inputs. Identical values MUST yield identical MedicalScoreOutput. */
export interface ScoringConfig {
  weights: ScoringWeights;
  exploration: ScoringExploration;
  invalidDropPenaltyPer: number;
  invalidDropPenaltyMax: number;
  speed: ScoringSpeed;
  hintPenalties: ScoringHintPenalties;
  recommendations: ScoringRecommendations;
}

export interface DecorConfig {
  /** World X positions for decorative bushes */
  bushXs: number[];
  /** Duration of the post-assembly walk to the fork */
  walkToForkDurationSec: number;
}

export interface WorldConfig {
  worldId: string;
  /** Total width of the continuous world coordinate space in px */
  worldWidth: number;
  /** Where the character stands when the world loads */
  characterStartX: number;
  /** World X the character walks to after committing to a path */
  nightDestinationX: number;
  stage1_assembly: AssemblyStageConfig;
  stoppingPoint_fork: ForkConfig;
  transition_dayToNight: TransitionZoneConfig;
  audio: AudioConfig;
  art: ArtManifest;
  parallax: ParallaxLayerConfig[];
  narrative: NarrativeConfig;
  scoring: ScoringConfig;
  decor: DecorConfig;
}
