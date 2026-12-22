import { notFound } from 'next/navigation';
import AvatarPreviewClient from './AvatarPreviewClient';

export const dynamic = 'force-dynamic';

/**
 * Deliberately gated: the avatar preview is only exposed in an explicitly
 * enabled development/CI environment. It is not a public production feature.
 */
export default function AvatarPreviewPage() {
  if (process.env.LAWSENSE_AVATAR_PREVIEW !== '1') notFound();
  return <AvatarPreviewClient />;
}
