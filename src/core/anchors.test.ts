import { describe, expect, it } from 'vitest';
import {
  anchorToLocal,
  magneticRadiusFromAnchor,
  rescaleAnchors,
  socketFromAnchor,
} from './anchors';
import type { AssetAnchor, SocketConfig } from '../schemas/WorldSchema';

describe('anchors', () => {
  const circle: AssetAnchor = {
    id: 'battery',
    x: 256,
    y: 256,
    shape: { kind: 'circle', r: 40 },
  };

  it('anchorToLocal maps image pixels to centered sprite space', () => {
    const pose = anchorToLocal(circle, 512, 512, { x: 0.5, y: 0.5 }, 1);
    expect(pose.localX).toBe(0);
    expect(pose.localY).toBe(0);
  });

  it('anchorToLocal respects scale', () => {
    const pose = anchorToLocal(
      { id: 'a', x: 312, y: 256 },
      512,
      512,
      { x: 0.5, y: 0.5 },
      0.5
    );
    expect(pose.localX).toBeCloseTo(28); // (312-256)*0.5
    expect(pose.localY).toBeCloseTo(0);
  });

  it('magneticRadiusFromAnchor uses circle radius with pad', () => {
    expect(magneticRadiusFromAnchor(circle, 1)).toBeCloseTo(44);
  });

  it('socketFromAnchor resolves via anchorId', () => {
    const sock: SocketConfig = { id: 'battery', anchorId: 'battery' };
    const resolved = socketFromAnchor(sock, [circle], 512, 512, { x: 0.5, y: 0.5 }, 1);
    expect(resolved.localX).toBe(0);
    expect(resolved.localY).toBe(0);
    expect(resolved.magneticRadiusPx).toBeCloseTo(44);
  });

  it('socketFromAnchor falls back to manual coords', () => {
    const sock: SocketConfig = {
      id: 'battery',
      localX: -10,
      localY: 5,
      magneticRadiusPx: 50,
    };
    const resolved = socketFromAnchor(sock, undefined, 512, 512);
    expect(resolved.localX).toBe(-10);
    expect(resolved.localY).toBe(5);
    expect(resolved.magneticRadiusPx).toBe(50);
  });

  it('rescaleAnchors scales positions and shapes', () => {
    const out = rescaleAnchors([circle], 512, 512, 1024, 1024);
    expect(out[0]!.x).toBe(512);
    expect(out[0]!.y).toBe(512);
    expect(out[0]!.shape).toEqual({ kind: 'circle', r: 80 });
  });
});
