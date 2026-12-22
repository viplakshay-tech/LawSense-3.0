import { access, readFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import process from 'node:process';

const modelsDirectory = resolve(process.cwd(), 'public', 'models');
const requestedFile = process.argv[2] ?? 'lawsense-guide.glb';
const modelFileName = basename(requestedFile);
const modelPath = join(modelsDirectory, modelFileName);

function fail(message) {
  console.error('[avatar-model] ERROR: ' + message);
  process.exitCode = 1;
}

async function main() {
  if (modelFileName !== requestedFile || !/^[a-z0-9._-]+\.glb$/i.test(modelFileName)) {
    fail('Pass a GLB file name located directly in public/models/.');
    return;
  }

  let model;
  try {
    model = await readFile(modelPath);
  } catch {
    fail('public/models/' + modelFileName + ' is missing.');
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
  const morphNames = document.meshes?.flatMap((mesh) => mesh.extras?.targetNames ?? []) ?? [];
  const normalizedMorphNames = morphNames.map((name) => String(name).toLowerCase());
  const facialMorphs = normalizedMorphNames.filter((name) => /(blink|eye.?close|jaw|mouth|viseme|smile|frown)/i.test(name));
  const arkitRequired = ['jawopen', 'mouthclose', 'mouthfunnel', 'mouthpucker', 'eyeblinkleft', 'eyeblinkright'];
  const usesArkit = arkitRequired.every((name) => normalizedMorphNames.includes(name));
  const requiredVisemes = ['viseme_pp', 'viseme_ff', 'viseme_th', 'viseme_dd', 'viseme_kk', 'viseme_ch', 'viseme_ss', 'viseme_nn', 'viseme_rr', 'viseme_aa', 'viseme_e', 'viseme_i', 'viseme_o', 'viseme_u'];
  const missingVisemes = usesArkit ? [] : requiredVisemes.filter((name) => !normalizedMorphNames.includes(name));
  const hasIdle = animationNames.some((name) => /idle/i.test(name));
  const hasTalk = animationNames.some((name) => /talk/i.test(name));
  const jointNames = (document.skins ?? []).flatMap((skin) => (skin.joints ?? []).map((index) => String(document.nodes?.[index]?.name ?? '').toLowerCase()));
  const hasHead = jointNames.some((name) => /(^|:)head$/i.test(name));
  const hasJaw = jointNames.some((name) => /jaw|mandible/i.test(name));
  const requiredLicenses = modelFileName.includes('rocketbox') ? ['AVATAR_STUDIO_LICENSE.txt', 'ROCKETBOX_THIRD_PARTY_NOTICES.txt'] : ['ARA3D_LICENSE.txt'];
  const licenseResults = await Promise.all(requiredLicenses.map(async (name) => {
    try { await access(join(modelsDirectory, name)); return { name, found: true }; }
    catch { return { name, found: false }; }
  }));
  const licensesFound = licenseResults.every((item) => item.found);

  console.log('[avatar-model] GLB inspection: ' + modelFileName);
  console.log('  File size: ' + (model.length / 1024 / 1024).toFixed(2) + ' MB');
  console.log('  Meshes: ' + (document.meshes?.length ?? 0));
  console.log('  Triangles: ' + triangleCount.toLocaleString('en-US'));
  console.log('  Skins: ' + skinCount);
  console.log('  Animations: ' + (animationNames.length ? animationNames.join(', ') : 'none'));
  console.log('  Morph targets: ' + new Set(morphNames).size + ' unique names (' + morphNames.length + ' total across meshes)');
  console.log('  Facial morph candidates: ' + (facialMorphs.length ? facialMorphs.join(', ') : 'none detected'));
  console.log('  Speech shapes: ' + (usesArkit ? 'ARKit profile' : missingVisemes.length ? 'Oculus visemes incomplete' : 'Oculus 14-viseme profile'));
  console.log('  Key bones: head=' + (hasHead ? 'yes' : 'no') + ', jaw=' + (hasJaw ? 'yes' : 'no'));
  console.log('  Required licence files: ' + licenseResults.map((item) => item.name + '=' + (item.found ? 'found' : 'MISSING')).join(', '));

  if (triangleCount === 0) fail('No triangle geometry was found in the model.');
  if (triangleCount > 80_000) fail('The model has ' + triangleCount.toLocaleString('en-US') + ' triangles, above the 80,000-triangle mobile safety ceiling.');
  else if (triangleCount > 60_000) console.warn('[avatar-model] WARNING: the model exceeds the recommended 60,000-triangle mobile budget.');
  if (skinCount === 0) fail('No skin/skeleton is present; the model is not rigged.');
  if (animationNames.length === 0) fail('No animation clips are present.');
  if (!licensesFound) fail('Required third-party licence notices are missing.');
  if (facialMorphs.length === 0) fail('No named facial morph targets were detected.');
  if (!usesArkit && missingVisemes.length > 0) fail('The model is missing speech viseme targets: ' + missingVisemes.join(', ') + '.');
  if (!hasHead) fail('The rig does not expose a head bone named "Head" or "mixamorig:Head".');
  if (!hasJaw) console.warn('[avatar-model] WARNING: no jaw bone found; jaw movement relies on facial shapes.');
  if (!hasIdle || !hasTalk) fail('The model must include both Idle and Talk animation clips.');
  if (model.length > 5 * 1024 * 1024) console.warn('[avatar-model] WARNING: the model exceeds the recommended 5 MB mobile guideline.');
}

await main();
