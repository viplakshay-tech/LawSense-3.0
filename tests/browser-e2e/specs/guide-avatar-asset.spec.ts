import { expect, test } from '@playwright/test';

test('the realistic Guide model, licence and regeneration parameters are served locally', async ({ request }) => {
  const [modelResponse, licenceResponse, parametersResponse] = await Promise.all([
    request.get('/models/lawsense-guide.glb'),
    request.get('/models/ARA3D_LICENSE.txt'),
    request.get('/models/params.json'),
  ]);

  expect(modelResponse.ok()).toBe(true);
  expect(licenceResponse.ok()).toBe(true);
  expect(parametersResponse.ok()).toBe(true);

  const model = await modelResponse.body();
  expect(model.subarray(0, 4).toString('ascii')).toBe('glTF');
  expect(model.readUInt32LE(4)).toBe(2);
  expect(model.readUInt32LE(8)).toBe(model.length);
  expect(model.length).toBeGreaterThan(5 * 1024 * 1024);

  const licence = await licenceResponse.text();
  expect(licence).toMatch(/CC0 1\.0/i);
  expect(licence).toMatch(/CMU Graphics Lab Motion Capture\s+Database/i);

  const parameters = await parametersResponse.json() as {
    kind: string;
    preset: string;
    params: { rig: string; faceShapes: boolean; speechShapes: boolean };
  };
  expect(parameters.kind).toBe('ara-character');
  expect(parameters.preset).toBe('The Power Lawyer');
  expect(parameters.params.rig).toBe('full');
  expect(parameters.params.faceShapes).toBe(true);
  expect(parameters.params.speechShapes).toBe(true);
});
