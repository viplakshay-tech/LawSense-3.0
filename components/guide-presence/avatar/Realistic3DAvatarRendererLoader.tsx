'use client';

import { lazy, Suspense } from 'react';
import type { AvatarSurfaceProps } from './types';
import { IllustratedAvatarRenderer } from './IllustratedAvatarRenderer';

const Realistic3DAvatarRenderer = lazy(() => import('./Realistic3DAvatarRenderer'));

/**
 * Keep the 3D renderer in a separate client bundle. Users on the illustrated
 * default do not download the renderer chunk, and Suspense never leaves an
 * empty avatar stage while the chunk is being requested.
 */
export default function Realistic3DAvatarRendererLoader(props: AvatarSurfaceProps) {
  return (
    <Suspense fallback={<IllustratedAvatarRenderer {...props} />}>
      <Realistic3DAvatarRenderer {...props} />
    </Suspense>
  );
}
