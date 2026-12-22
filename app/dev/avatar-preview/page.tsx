import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import AvatarPreviewClient from './AvatarPreviewClient';

/**
 * Runtime-gated preview: Cache Components prerenders the public shell and
 * evaluates this server-only feature flag only after a real request arrives.
 */
async function AvatarPreviewRequestGate() {
  await connection();
  if (process.env.LAWSENSE_AVATAR_PREVIEW !== '1') notFound();
  return <AvatarPreviewClient />;
}

export default function AvatarPreviewPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#080c13]" aria-label="Checking preview access" />}>
      <AvatarPreviewRequestGate />
    </Suspense>
  );
}
