'use client';

import { useEffect, useRef, useState } from 'react';
import { IllustratedAvatarRenderer } from './IllustratedAvatarRenderer';
import { resolveAvatarModelUrl } from './model-config';
import './Realistic3DAvatarRenderer.css';

const GAZE = {
  camera: [0, 0],
  user: [0, 0],
  evidence: [-0.65, 0.2],
  'case-record': [-0.45, 0.25],
  'side-panel': [0.7, 0],
  below: [0, 0.7],
};

const VISEME_TARGETS = {
  A: [/viseme.*aa/i, /mouth.*open/i, /jaw.*open/i, /^aa$/i],
  E: [/viseme.*ee/i, /mouth.*wide/i, /^ee$/i],
  I: [/viseme.*ih/i, /mouth.*narrow/i, /^ih$/i],
  O: [/viseme.*oh/i, /mouth.*round/i, /^oh$/i],
  U: [/viseme.*ou/i, /mouth.*pucker/i, /^ou$/i],
  M: [/viseme.*mm/i, /mouth.*close/i, /^mm$/i],
  FV: [/viseme.*fv/i, /mouth.*funnel/i, /^fv$/i],
  L: [/viseme.*l/i, /tongue.*up/i, /^l$/i],
};

function disposeObject(root) {
  if (!root) return;
  root.traverse((node) => {
    if (node.geometry) node.geometry.dispose();
    if (!node.material) return;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value && value.isTexture) value.dispose();
      }
      material.dispose();
    }
  });
}

function desiredClipName(props) {
  const state = props.visualState;
  if (props.speechState === 'speaking' || state === 'SPEAKING') return /talk|speak|conversation/i;
  if (state === 'THINKING' || state === 'UNCERTAIN') return /think|thought|look|idle/i;
  if (state === 'LISTENING') return /look|listen|idle|stand/i;
  if (props.gestureHint === 'gentle-nod') return /nod|agree|idle/i;
  return /idle|stand|breath/i;
}

function visemeFor(props) {
  if (props.speechState !== 'speaking' || !props.speechTiming) return null;
  const time = props.speechTiming.currentTimeMs;
  const cue = props.speechTiming.cues?.find((item) =>
    time >= item.startMs && time < item.startMs + item.durationMs,
  );
  return cue?.viseme ?? null;
}

export default function Realistic3DAvatarRenderer(props) {
  const mountRef = useRef(null);
  const latestProps = useRef(props);
  const [ready, setReady] = useState(false);
  latestProps.current = props;

  const configuredModelUrl = process.env.NEXT_PUBLIC_LAWSENSE_3D_AVATAR_MODEL_URL;
  const modelUrl = resolveAvatarModelUrl(configuredModelUrl);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount || !modelUrl) return undefined;

    let disposed = false;
    let frameId = 0;
    let renderer;
    let scene;
    let mixer;
    let root;
    let headBone;
    let jawBone;
    let jawBaseX = 0;
    let headBaseX = 0;
    let headBaseY = 0;
    let activeAction;
    let lastFrame = 0;
    let elapsed = 0;
    let resizeObserver;
    let loadedRoot;
    let contextLostHandler;

    const morphMeshes = [];
    const cleanup = () => {
      if (frameId) cancelAnimationFrame(frameId);
      resizeObserver?.disconnect();
      mixer?.stopAllAction();
      if (loadedRoot) disposeObject(loadedRoot);
      if (renderer) {
        if (contextLostHandler) renderer.domElement?.removeEventListener('webglcontextlost', contextLostHandler);
        renderer.setAnimationLoop(null);
        renderer.dispose();
        renderer.forceContextLoss();
        renderer.domElement?.remove();
      }
      renderer = undefined;
    };

    const boot = async () => {
      const [THREE, loaderModule] = await Promise.all([
        import('three'),
        import('three/addons/loaders/GLTFLoader.js'),
      ]);
      if (disposed) return;

      const { GLTFLoader } = loaderModule;
      scene = new THREE.Scene();
      const bounds = mount.getBoundingClientRect();
      const width = Math.max(1, Math.floor(bounds.width));
      const height = Math.max(1, Math.floor(bounds.height));
      const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
      camera.position.set(0, 1.45, 3.55);
      camera.lookAt(0, 1.25, 0);

      scene.add(new THREE.HemisphereLight(0xf0f4ff, 0x34303a, 1.35));

      const keyLight = new THREE.DirectionalLight(0xffe8d9, 2.1);
      keyLight.position.set(-2.5, 4, 4);
      scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight(0xc2d8ff, 0.85);
      fillLight.position.set(3, 2, 2);
      scene.add(fillLight);

      const rimLight = new THREE.DirectionalLight(0xf0c3d1, 1.15);
      rimLight.position.set(0, 3, -3);
      scene.add(rimLight);

      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: width > 420,
        powerPreference: 'low-power',
        failIfMajorPerformanceCaveat: false,
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(width, height, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.domElement.className = 'ls-guide-3d-avatar__canvas';
      renderer.domElement.setAttribute('aria-hidden', 'true');
      contextLostHandler = (event) => {
        event.preventDefault();
        if (!disposed) setReady(false);
      };
      renderer.domElement.addEventListener('webglcontextlost', contextLostHandler, false);
      mount.appendChild(renderer.domElement);

      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync(modelUrl);
      if (disposed) {
        disposeObject(gltf.scene);
        return;
      }

      root = gltf.scene;
      loadedRoot = root;
      const modelBounds = new THREE.Box3().setFromObject(root);
      const modelSize = modelBounds.getSize(new THREE.Vector3());
      const modelCenter = modelBounds.getCenter(new THREE.Vector3());
      if (!Number.isFinite(modelSize.y) || modelSize.y <= 0) {
        throw new Error('The avatar model has no measurable height.');
      }

      const scale = 2.25 / modelSize.y;
      root.scale.setScalar(scale);
      root.position.set(
        -modelCenter.x * scale,
        -modelCenter.y * scale,
        -modelCenter.z * scale,
      );
      scene.add(root);

      root.traverse((node) => {
        if (node.isBone) {
          const name = node.name.toLowerCase();
          if (!headBone && /(head|neck)/i.test(name)) {
            headBone = node;
            headBaseX = node.rotation.x;
            headBaseY = node.rotation.y;
          }
          if (!jawBone && /(jaw|mandible)/i.test(name)) {
            jawBone = node;
            jawBaseX = node.rotation.x;
          }
        }

        if (node.isMesh && node.morphTargetDictionary && node.morphTargetInfluences) {
          morphMeshes.push(node);
        }
      });

      if (gltf.animations?.length) {
        mixer = new THREE.AnimationMixer(root);
        const pattern = desiredClipName(latestProps.current);
        const clip = gltf.animations.find((candidate) => pattern.test(candidate.name))
          ?? gltf.animations.find((candidate) => /idle|stand/i.test(candidate.name))
          ?? gltf.animations[0];
        if (clip) {
          activeAction = mixer.clipAction(clip);
          activeAction.play();
        }
      }

      setReady(true);

      const handleResize = () => {
        if (disposed || !renderer) return;
        const rect = mount.getBoundingClientRect();
        const nextWidth = Math.max(1, Math.floor(rect.width));
        const nextHeight = Math.max(1, Math.floor(rect.height));
        camera.aspect = nextWidth / nextHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(nextWidth, nextHeight, false);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      };

      resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(mount);

      const animate = (now) => {
        if (disposed || !renderer) return;
        frameId = requestAnimationFrame(animate);
        if (now - lastFrame < 1000 / 30) return;

        const delta = Math.min((now - (lastFrame || now)) / 1000, 0.05);
        lastFrame = now;
        elapsed += delta;

        const current = latestProps.current;
        const reducedMotion = Boolean(current.reducedMotion);
        if (mixer) {
          mixer.update(delta);
          const wanted = desiredClipName(current);
          const nextClip = gltf.animations?.find((candidate) => wanted.test(candidate.name))
            ?? gltf.animations?.find((candidate) => /idle|stand/i.test(candidate.name));
          if (nextClip && activeAction?.getClip().name !== nextClip.name) {
            const nextAction = mixer.clipAction(nextClip);
            nextAction.reset().play();
            if (activeAction) nextAction.crossFadeFrom(activeAction, 0.28, true);
            activeAction = nextAction;
          }
        }

        const speaking = current.speechState === 'speaking' || current.visualState === 'SPEAKING';
        const viseme = visemeFor(current);
        const envelope = speaking
          ? (viseme ? (viseme === 'M' || viseme === 'FV' || viseme === 'L' ? 0.025 : 0.12) : 0.045 + Math.abs(Math.sin(elapsed * 10.5)) * 0.12)
          : 0;
        let hasVisemeMorph = false;

        for (const mesh of morphMeshes) {
          const dictionary = mesh.morphTargetDictionary;
          const influences = mesh.morphTargetInfluences;
          if (!dictionary || !influences) continue;

          Object.entries(dictionary).forEach(([name, index]) => {
            if (/blink|eye.?close/i.test(name)) {
              const blinkPhase = elapsed % 4.4;
              const blink = reducedMotion ? 0 : Math.max(0, 1 - Math.abs(blinkPhase - 4.32) / 0.075);
              influences[index] = blink;
            } else if (/smile|happy/i.test(name)) {
              influences[index] = current.expression === 'warm' || current.emotion === 'reassuring' ? 0.22 : 0;
            } else if (/frown|sad/i.test(name)) {
              influences[index] = current.expression === 'concerned' || current.emotion === 'concerned' ? 0.12 : 0;
            } else {
              influences[index] = 0;
            }
          });

          const patterns = viseme ? VISEME_TARGETS[viseme] : null;
          if (patterns) {
            for (const [name, index] of Object.entries(dictionary)) {
              if (patterns.some((pattern) => pattern.test(name))) {
                influences[index] = Math.max(influences[index] || 0, envelope > 0 ? 1 : 0);
                hasVisemeMorph = true;
              }
            }
          }
        }

        if (jawBone) {
          const jawTarget = speaking && !hasVisemeMorph ? envelope : 0;
          jawBone.rotation.x = jawBaseX - jawTarget;
        }

        if (headBone) {
          const target = current.gazeTarget;
          const gaze = typeof target === 'string' ? (GAZE[target] || [0, 0]) : [target.x || 0, target.y || 0];
          const nod = !reducedMotion && current.gestureHint === 'gentle-nod'
            ? Math.sin(elapsed * 5.2) * 0.035
            : 0;
          headBone.rotation.x = headBaseX + gaze[1] * 0.1 + nod;
          headBone.rotation.y = headBaseY + gaze[0] * 0.12;
        }

        if (!reducedMotion && !mixer && root) {
          root.position.y = -modelCenter.y * scale + Math.sin(elapsed * 1.45) * 0.008;
        }

        renderer.render(scene, camera);
      };

      frameId = requestAnimationFrame(animate);
    };

    boot().catch(() => {
      if (!disposed) setReady(false);
      cleanup();
    });

    return () => {
      disposed = true;
      cleanup();
    };
  }, [modelUrl]);

  return (
    <div className="ls-guide-3d-avatar__surface" data-ready={ready ? 'true' : 'false'}>
      <div className="ls-guide-3d-avatar__canvasHost" ref={mountRef} />
      {!ready && (
        <div className="ls-guide-3d-avatar__fallback">
          <IllustratedAvatarRenderer {...props} />
        </div>
      )}
    </div>
  );
}
