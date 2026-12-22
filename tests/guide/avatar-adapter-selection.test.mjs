import assert from 'node:assert/strict';
import { test } from 'node:test';
import { selectAvatarAdapter } from '../../components/guide-presence/avatar/adapter-selection.ts';

const illustrated = {
  id: 'test-illustrated',
  kind: 'illustrated',
  capabilities: {},
  Surface() {},
};

const realistic3d = {
  id: 'test-realistic-3d',
  kind: 'human-avatar-engine',
  capabilities: {},
  Surface() {},
};

test('illustrated renderer remains the default and safe fallback', () => {
  const result = selectAvatarAdapter({ mode: 'illustrated', fallbackAdapter: illustrated });
  assert.equal(result.adapter, illustrated);
  assert.equal(result.activeMode, 'illustrated');
  assert.equal(result.fallbackReason, undefined);
});

test('realistic 3D renderer is selected only when an adapter is available', () => {
  const result = selectAvatarAdapter({
    mode: 'realistic-3d',
    realistic3dAdapter: realistic3d,
    fallbackAdapter: illustrated,
  });
  assert.equal(result.adapter, realistic3d);
  assert.equal(result.activeMode, 'realistic-3d');
  assert.equal(result.fallbackReason, undefined);
});

test('missing realistic 3D renderer falls back without blocking the Guide', () => {
  const result = selectAvatarAdapter({
    mode: 'realistic-3d',
    realistic3dAdapter: null,
    fallbackAdapter: illustrated,
  });
  assert.equal(result.adapter, illustrated);
  assert.equal(result.requestedMode, 'realistic-3d');
  assert.equal(result.activeMode, 'illustrated');
  assert.equal(result.fallbackReason, 'renderer-unavailable');
});

test('an illustrated adapter cannot be registered as the 3D renderer', () => {
  const result = selectAvatarAdapter({
    mode: 'realistic-3d',
    realistic3dAdapter: illustrated,
    fallbackAdapter: illustrated,
  });
  assert.equal(result.adapter, illustrated);
  assert.equal(result.activeMode, 'illustrated');
  assert.equal(result.fallbackReason, 'renderer-unavailable');
});

test('the compact persistent Guide uses the illustrated fallback to avoid duplicate WebGL contexts', () => {
  const result = selectAvatarAdapter({
    mode: 'realistic-3d',
    size: 'compact',
    realistic3dAdapter: realistic3d,
    fallbackAdapter: illustrated,
  });
  assert.equal(result.adapter, illustrated);
  assert.equal(result.activeMode, 'illustrated');
  assert.equal(result.fallbackReason, 'compact-surface');
});

test('the hero consultation surface still selects the realistic 3D renderer', () => {
  const result = selectAvatarAdapter({
    mode: 'realistic-3d',
    size: 'hero',
    realistic3dAdapter: realistic3d,
    fallbackAdapter: illustrated,
  });
  assert.equal(result.adapter, realistic3d);
  assert.equal(result.activeMode, 'realistic-3d');
});
