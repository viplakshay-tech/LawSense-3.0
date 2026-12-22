import { access, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import process from 'node:process';

const modelsDirectory = resolve(process.cwd(), 'public', 'models');
const modelPath = join(modelsDirectory, 'lawsense-guide.glb');
const licenseCandidates = ['ARA3D_LICENSE.txt', 'LICENSE.txt', 'LICENSE', 'license.txt', 'license'];

function fail(message) {
  console.error(`[avatar-model] ERROR: ${message}`);
  process.exitCode = 1;
}

async function main() {
  let model;
  try {
    model = await readFile(modelPath);
  } catch {
    fail('public/models/lawsense-guide.glb is missing. Add the approved local GLB before enabling the 3D renderer.');
    return;
  }

  if (model.length < 20 || model.toString('ascii', 0, 4) !== 'glTF') {
    fail('The model is not a valid binary glTF (GLB) file.');
    return;
  }

  const version = model.readUInt32LE(4);
  const declaredLength = model.readUInt32LE(8);
  if (version !== 2 || declaredLength !== model.length) {
    fail('The GLB header must declare glTF version 2 and the exact file length.');
    return;
  }

  const jsonChunkLength = model.readUInt32LE(12);
  const jsonChunkType = model.readUInt32LE(16);
  const JSON_CHUNK = 0x4e4f534a;
  if (jsonChunkType !== JSON_CHUNK || 20 + jsonChunkLength > model.length) {
    fail('The first GLB chunk must be a valid JSON chunk.');
    return;
  }

  let document;
  try {
    document = JSON.parse(model.subarray(20, 20 + jsonChunkLength).toString('utf8').replace(/\0+$/, '').trim());
  } catch {
    fail('The GLB JSON chunk could not be parsed.');
    return;
  }

  if (document.asset?.version !== '2.0') {
    fail('The embedded glTF asset version must be 2.0.');
    return;
  }

  const skinCount = document.skins?.length ?? 0;
  const triangleCount = (document.meshes ?? []).reduce((meshTotal, mesh) =>
    meshTotal + (mesh.primitives ?? []).reduce((primitiveTotal, primitive) => {
      const accessorIndex = primitive.indices ?? primitive.attributes?.POSITION;
      const elementCount = document.accessors?.[accessorIndex]?.count ?? 0;
      const mode = primitive.mode ?? 4;
      if (mode === 4) return primitiveTotal + Math.floor(elementCount / 3);
      if (mode === 5 || mode === 6) return primitiveTotal + Math.max(0, elementCount - 2);
      return primitiveTotal;
    }, 0), 0);
  const animationNames = (document.animations ?? []).map((animation) => animation.name || '(unnamed)');
  const morphNames = (document.meshes ?? []).flatMap((mesh) => mesh.extras?.targetNames ?? []);
  const normalizedMorphNames = morphNames.map((name) => String(name).toLowerCase());
  const facialMorphs = normalizedMorphNames.filter((name) =>
    /(blink|eye.?close|jaw|mouth|viseme|smile|frown)/i.test(name),
  );
  const requiredVisemes = [
    'viseme_pp', 'viseme_ff', 'viseme_th', 'viseme_dd', 'viseme_kk',
    'viseme_ch', 'viseme_ss', 'viseme_nn', 'viseme_rr', 'viseme_aa',
    'viseme_e', 'viseme_i', 'viseme_o', 'viseme_u',
  ];
  const missingVisemes = requiredVisemes.filter((name) => !normalizedMorphNames.includes(name));
  const hasIdle = animationNames.some((name) => /idle/i.test(name));
  const hasTalk = animationNames.some((name) => /talk/i.test(name));
  const jointNames = (document.skins ?? []).flatMap((skin) =>
    (skin.joints ?? []).map((index) => String(document.nodes?.[index]?.name ?? '').toLowerCase()),
  );
  const licensePath = licenseCandidates.map((name) => join(modelsDirectory, name));
  let licenseFound = false;
  for (const candidate of licensePath) {
    try {
      await access(candidate);
      licenseFound = true;
      break;
    } catch {
      // Check the next conventional license filename.
    }
  }

  console.log('[avatar-model] GLB inspection');
  console.log(`  File size: ${(model.length / 1024 / 1024).toFixed(2)} MB`);
  console.log(`  Meshes: ${document.meshes?.length ?? 0}`);
  console.log(`  Triangles: ${triangleCount.toLocaleString('en-US')}`);
  console.log(`  Skins: ${skinCount}`);
  console.log(`  Animations: ${animationNames.length ? animationNames.join(', ') : 'none'}`);
  console.log(`  Morph targets: ${morphNames.length}`);
  console.log(`  Facial morph candidates: ${facialMorphs.length ? facialMorphs.join(', ') : 'none detected'}`);
  console.log(`  Speech visemes missing: ${missingVisemes.length ? missingVisemes.join(', ') : 'none'}`);
  console.log(`  Key bones: head=${jointNames.some((name) => /^head$/i.test(name)) ? 'yes' : 'no'}, jaw=${jointNames.some((name) => /jaw|mandible/i.test(name)) ? 'yes' : 'no'}`);
  console.log(`  Separate license file: ${licenseFound ? 'found' : 'MISSING'}`);

  if (triangleCount === 0) fail('No triangle geometry was found in the model.');
  if (triangleCount > 80_000) fail(`The model has ${triangleCount.toLocaleString('en-US')} triangles, above the 80,000-triangle mobile safety ceiling.`);
  else if (triangleCount > 60_000) console.warn('[avatar-model] WARNING: the model exceeds the recommended 60,000-triangle mobile budget.');
  if (skinCount === 0) fail('No skin/skeleton is present; the model is not rigged.');
  if (animationNames.length === 0) fail('No animation clips are present. Add at least an idle clip.');
  if (!licenseFound) fail('A separate license/copyright file is required before this asset can be distributed.');
  if (facialMorphs.length === 0) {
    fail('No named facial morph targets were detected.');
  }
  if (missingVisemes.length > 0) {
    fail(`The model is missing speech viseme targets: ${missingVisemes.join(', ')}.`);
  }
  if (!jointNames.some((name) => /^head$/i.test(name))) {
    fail('The rig does not expose a head bone named "head".');
  }
  if (!jointNames.some((name) => /jaw|mandible/i.test(name))) {
    console.warn('[avatar-model] WARNING: no jaw bone found. Jaw movement will rely on speech blend shapes.');
  }
  if (!hasIdle || !hasTalk) {
    fail('The model must include both Idle and Talk animation clips.');
  }
  if (model.length > 5 * 1024 * 1024) {
    console.warn('[avatar-model] WARNING: the model exceeds the recommended 5 MB budget. Optimize textures/geometry for mobile.');
  }
}

await main();
