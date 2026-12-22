'use client';

import { useEffect, useRef, useState } from 'react';
import { IllustratedAvatarRenderer } from './IllustratedAvatarRenderer';
import { resolveAvatarModelUrl } from './model-config';
import { calculateAvatarCameraDistance, getAvatarCameraFramingPreset } from './camera-framing';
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
  A: [/^viseme_aa$/i, /jawopen/i, /^aa$/i, /^mouthlowerdown(left|right)$/i],
  E: [/^viseme_e$/i, /^ee$/i, /^mouthstretch(left|right)$/i, /^mouthupperup(left|right)$/i],
  I: [/^viseme_i$/i, /^ih$/i, /^mouthstretch(left|right)$/i],
  O: [/^viseme_o$/i, /^oh$/i, /^mouthfunnel$/i],
  U: [/^viseme_u$/i, /^ou$/i, /^mouthpucker$/i],
  M: [/^viseme_pp$/i, /^viseme_m$/i, /^mm$/i, /^mouthclose$/i, /^mouthpress(left|right)$/i],
  FV: [/^viseme_ff$/i, /^viseme_fv$/i, /^fv$/i, /^mouthrolllower$/i, /^mouthupperup(left|right)$/i],
  L: [/^viseme_nn$/i, /^viseme_l$/i, /tongue.*up/i, /^l$/i, /^tongueout$/i],
  TH: [/^viseme_th$/i, /^tongueout$/i],
  DD: [/^viseme_dd$/i, /^mouthlowerdown(left|right)$/i],
  KK: [/^viseme_kk$/i, /jawopen/i],
  CH: [/^viseme_ch$/i, /^mouthfunnel$/i, /^mouthpucker$/i],
  SS: [/^viseme_ss$/i, /^mouthstretch(left|right)$/i],
  NN: [/^viseme_nn$/i, /^mouthclose$/i],
  RR: [/^viseme_rr$/i, /^mouthpucker$/i, /^mouthfunnel$/i],
};

const CLOSED_VISEMES = new Set(['M', 'FV', 'L', 'TH', 'DD', 'KK', 'CH', 'SS', 'NN', 'RR']);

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
  const speaking = props.speechState === 'speaking' || state === 'SPEAKING';
  if (speaking) {
    // Ordinary speech stays settled; the broader talk clip is reserved for an authored open-palm cue.
    return props.gestureHint === 'open-palm'
      ? /talk.*gesture|gesture.*talk/i
      : /^talk(?!.*gesture)/i;
  }
  if (state === 'THINKING' || state === 'UNCERTAIN') return /look|think|thought/i;
  if (state === 'LISTENING') return /listen|idle|stand/i;
  if (props.gestureHint === 'review-document') return /look|think|thought/i;
  if (props.gestureHint === 'gentle-nod') return /nod|agree/i;
  return /idle|stand|breath/i;
}

function chooseAnimationClip(animations, props) {
  const wanted = desiredClipName(props);
  const speaking = props.speechState === 'speaking' || props.visualState === 'SPEAKING';
  const settledTalk = animations.find((candidate) => /^talk(?!.*gesture)/i.test(candidate.name));
  const anyTalk = animations.find((candidate) => /talk|speak|conversation/i.test(candidate.name));
  return animations.find((candidate) => wanted.test(candidate.name))
    ?? (speaking ? settledTalk ?? anyTalk : null)
    ?? animations.find((candidate) => /idle|stand/i.test(candidate.name))
    ?? animations[0];
}

function visemeFor(props) {
  if (props.speechState !== 'speaking' || !props.speechTiming) return null;
  const timing = props.speechTiming;
  const time = timing.updatedAtMs === undefined
    ? timing.currentTimeMs
    : timing.currentTimeMs + Math.max(0, performance.now() - timing.updatedAtMs);
  const cue = timing.cues?.find((item) =>
    time >= item.startMs && time < item.startMs + item.durationMs,
  );
  return cue?.viseme ?? null;
}

export default function Realistic3DAvatarRenderer(props) {
  const mountRef = useRef(null);
  const latestProps = useRef(props);
  const [readyModelUrl, setReadyModelUrl] = useState(null);

  useEffect(() => {
    latestProps.current = props;
  }, [props]);

  const configuredModelUrl = process.env.NEXT_PUBLIC_LAWSENSE_3D_AVATAR_MODEL_URL;
  const modelUrl = resolveAvatarModelUrl(props.modelUrl ?? configuredModelUrl);
  const ready = readyModelUrl === modelUrl;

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
    let headAppliedX = 0;
    let headAppliedY = 0;
    let leftEyeBone;
    let rightEyeBone;
    let eyeAppliedX = 0;
    let eyeAppliedY = 0;
    let jawBone;
    let jawBaseX = 0;
    let activeAction;
    let lastFrame = 0;
    let elapsed = 0;
    let resizeObserver;
    let loadedRoot;
    let contextLostHandler;
    let contextLost = false;
    let visibilityChangeHandler;
    let intersectionObserver;
    let lastFramingSignature = '';
    let pageVisible = typeof document === 'undefined' || document.visibilityState !== 'hidden';
    let inViewport = true;

    const morphMeshes = [];
    const cleanup = () => {
      if (frameId) cancelAnimationFrame(frameId);
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      if (visibilityChangeHandler) document.removeEventListener('visibilitychange', visibilityChangeHandler);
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
      const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
      camera.position.set(0, 0.2, 3);
      camera.lookAt(0, 0.2, 0);

      // Neutral softbox-style studio lighting keeps skin/fabric color grounded
      // without an environment map or extra render pass on lower-power devices.
      scene.add(new THREE.HemisphereLight(0xf7f5f0, 0x514a43, 1.4));

      const keyLight = new THREE.DirectionalLight(0xfff4ea, 2.0);
      keyLight.position.set(-2.4, 3.8, 4.5);
      scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight(0xdfe6ef, 0.65);
      fillLight.position.set(3, 1.8, 2.4);
      scene.add(fillLight);

      const rimLight = new THREE.DirectionalLight(0xfff8f1, 0.72);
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
      renderer.toneMappingExposure = 1.0;
      renderer.domElement.className = 'ls-guide-3d-avatar__canvas';
      renderer.domElement.setAttribute('aria-hidden', 'true');
      contextLostHandler = (event) => {
        event.preventDefault();
        contextLost = true;
        if (frameId) {
          cancelAnimationFrame(frameId);
          frameId = 0;
        }
        if (!disposed) setReadyModelUrl(null);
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

      const updateCameraFraming = () => {
        if (disposed) return;
        const rect = mount.getBoundingClientRect();
        const nextWidth = Math.max(1, Math.floor(rect.width));
        const nextHeight = Math.max(1, Math.floor(rect.height));
        camera.aspect = nextWidth / nextHeight;

        // The Guide is a consultation portrait, not a full-body character
        // viewer. Use a closer crop for compact/regular/hero surfaces while
        // retaining a model-bounds-based horizontal fit and safe depth margin.
        const framingSize = latestProps.current.size ?? 'regular';
        const framingGesture = latestProps.current.gestureHint ?? 'none';
        const framing = getAvatarCameraFramingPreset(framingSize, framingGesture);
        const distance = calculateAvatarCameraDistance({
          aspect: camera.aspect,
          verticalFovDegrees: camera.fov,
          objectWidth: modelSize.x * scale * framing.objectWidthScale,
          objectHeight: framing.objectHeight,
          objectDepth: modelSize.z * scale,
          margin: framing.margin,
        });

        camera.position.set(0, framing.targetY, distance);
        camera.lookAt(0, framing.targetY, 0);
        camera.near = Math.max(0.01, distance * 0.02);
        camera.far = Math.max(20, distance + modelSize.y * scale + modelSize.z * scale + 5);
        camera.updateProjectionMatrix();
        lastFramingSignature = `${framingSize}:${framingGesture}`;
      };

      updateCameraFraming();

      root.traverse((node) => {
        if (node.isBone) {
          const name = node.name.toLowerCase();
          if (!headBone && /(^|:)head$/i.test(name)) {
            headBone = node;
          }
          if (!leftEyeBone && /(left.?eye|eye.?l)$/i.test(name)) leftEyeBone = node;
          if (!rightEyeBone && /(right.?eye|eye.?r)$/i.test(name)) rightEyeBone = node;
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
        const clip = chooseAnimationClip(gltf.animations, latestProps.current);
        if (clip) {
          activeAction = mixer.clipAction(clip);
          activeAction.play();
        }
      }

      setReadyModelUrl(modelUrl);

      const handleResize = () => {
        if (disposed || !renderer) return;
        const rect = mount.getBoundingClientRect();
        const nextWidth = Math.max(1, Math.floor(rect.width));
        const nextHeight = Math.max(1, Math.floor(rect.height));
        updateCameraFraming();
        renderer.setSize(nextWidth, nextHeight, false);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      };

      resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(mount);

      const scheduleFrame = () => {
        if (disposed || !renderer || contextLost || !pageVisible || !inViewport || frameId) return;
        frameId = requestAnimationFrame(animate);
      };

      const animate = (now) => {
        frameId = 0;
        if (disposed || !renderer || contextLost || !pageVisible || !inViewport) return;
        if (now - lastFrame < 1000 / 30) {
          scheduleFrame();
          return;
        }

        const delta = Math.min((now - (lastFrame || now)) / 1000, 0.05);
        lastFrame = now;
        elapsed += delta;

        const current = latestProps.current;
        const framingSignature = `${current.size ?? 'regular'}:${current.gestureHint ?? 'none'}`;
        if (framingSignature !== lastFramingSignature) updateCameraFraming();
        const reducedMotion = Boolean(current.reducedMotion);

        if (headBone) {
          headBone.rotation.x -= headAppliedX;
          headBone.rotation.y -= headAppliedY;
        }
        for (const eyeBone of [leftEyeBone, rightEyeBone]) {
          if (!eyeBone) continue;
          eyeBone.rotation.x -= eyeAppliedX;
          eyeBone.rotation.y -= eyeAppliedY;
        }

        if (mixer) {
          const availableAnimations = gltf.animations ?? [];
          const nextClip = reducedMotion
            ? availableAnimations.find((candidate) => /idle|stand/i.test(candidate.name)) ?? availableAnimations[0]
            : chooseAnimationClip(availableAnimations, current);
          let actionChanged = false;

          if (nextClip && activeAction?.getClip().name !== nextClip.name) {
            const nextAction = mixer.clipAction(nextClip);
            nextAction.reset().play();
            if (activeAction) nextAction.crossFadeFrom(activeAction, reducedMotion ? 0 : 0.28, true);
            activeAction = nextAction;
            actionChanged = true;
          }

          // Reduced-motion mode holds a neutral idle pose. Speech mouth movement
          // remains available below so the spoken response is still perceivable.
          if (reducedMotion) {
            if (actionChanged) mixer.update(0);
          } else {
            mixer.update(delta);
          }
        }

        const speaking = current.speechState === 'speaking' || current.visualState === 'SPEAKING';
        const viseme = visemeFor(current);
        const amplitudeMouthOpen = typeof current.speechTiming?.mouthOpen === 'number'
          ? Math.max(0, Math.min(0.78, current.speechTiming.mouthOpen))
          : null;
        const inferredWeights = current.speechTiming?.visemeWeights;
        const envelope = speaking
          ? (viseme
            ? (CLOSED_VISEMES.has(viseme) ? 0.48 : 0.9)
            : inferredWeights !== undefined ? 0 : amplitudeMouthOpen ?? (0.045 + Math.abs(Math.sin(elapsed * 10.5)) * 0.12))
          : 0;
        let hasVisemeMorph = false;
        const patterns = viseme ? VISEME_TARGETS[viseme] : null;

        for (const mesh of morphMeshes) {
          const dictionary = mesh.morphTargetDictionary;
          const influences = mesh.morphTargetInfluences;
          if (!dictionary || !influences) continue;

          Object.entries(dictionary).forEach(([name, index]) => {
            let targetWeight = 0;
            if (/blink|eye.?close/i.test(name)) {
              const blinkPhase = elapsed % 4.4;
              targetWeight = reducedMotion ? 0 : Math.max(0, 1 - Math.abs(blinkPhase - 4.32) / 0.075);
            } else if (/mouthsmile|smile|happy/i.test(name)) {
              targetWeight = current.expression === 'warm' || current.emotion === 'reassuring' ? 0.22 : 0;
            } else if (/mouthfrown|frown|sad/i.test(name)) {
              targetWeight = current.expression === 'concerned' || current.emotion === 'concerned' ? 0.12 : 0;
            } else if (/browdown/i.test(name)) {
              targetWeight = current.expression === 'concerned' || current.expression === 'uncertain' ? 0.14 : 0;
            } else if (/browinnerup/i.test(name)) {
              targetWeight = current.expression === 'curious' || current.expression === 'thoughtful' ? 0.12 : 0;
            } else if (/browouterup/i.test(name)) {
              targetWeight = current.expression === 'curious' ? 0.1 : 0;
            } else if (/eyewide/i.test(name)) {
              targetWeight = current.expression === 'attentive' || current.expression === 'curious' ? 0.08 : 0;
            } else if (/eyesquint/i.test(name)) {
              targetWeight = current.expression === 'thoughtful' || current.expression === 'concerned' ? 0.06 : 0;
            }

            if (patterns?.some((pattern) => pattern.test(name))) {
              targetWeight = Math.max(targetWeight, envelope);
              hasVisemeMorph = true;
            }
            if (inferredWeights) {
              for (const [visemeName, weight] of Object.entries(inferredWeights)) {
                const inferredPatterns = VISEME_TARGETS[visemeName];
                if (!inferredPatterns?.some((pattern) => pattern.test(name))) continue;
                targetWeight = Math.max(targetWeight, Math.max(0, Math.min(1, Number(weight) || 0)));
                hasVisemeMorph = true;
              }
            }

            const currentWeight = Number(influences[index] || 0);
            const smoothing = Math.min(1, delta / 0.065);
            influences[index] = currentWeight + (targetWeight - currentWeight) * smoothing;
          });
        }

        if (jawBone) {
          const jawTarget = speaking && !hasVisemeMorph ? envelope : 0;
          jawBone.rotation.x = jawBaseX - jawTarget;
        }

        const target = current.gazeTarget;
        const gaze = typeof target === 'string' ? (GAZE[target] || [0, 0]) : [target.x || 0, target.y || 0];
        if (headBone) {
          const nod = !reducedMotion && current.gestureHint === 'gentle-nod'
            ? Math.sin(elapsed * 5.2) * 0.035
            : 0;
          headAppliedX = reducedMotion ? 0 : gaze[1] * 0.1 + nod;
          headAppliedY = reducedMotion ? 0 : gaze[0] * 0.12;
          headBone.rotation.x += headAppliedX;
          headBone.rotation.y += headAppliedY;
        }

        if (leftEyeBone || rightEyeBone) {
          eyeAppliedX = reducedMotion ? 0 : gaze[1] * 0.14;
          eyeAppliedY = reducedMotion ? 0 : gaze[0] * 0.18;
          for (const eyeBone of [leftEyeBone, rightEyeBone]) {
            if (!eyeBone) continue;
            eyeBone.rotation.x += eyeAppliedX;
            eyeBone.rotation.y += eyeAppliedY;
          }
        }

        if (!reducedMotion && !mixer && root) {
          root.position.y = -modelCenter.y * scale + Math.sin(elapsed * 1.45) * 0.008;
        }

        renderer.render(scene, camera);
        scheduleFrame();
      };

      visibilityChangeHandler = () => {
        pageVisible = document.visibilityState !== 'hidden';
        if (!pageVisible && frameId) {
          cancelAnimationFrame(frameId);
          frameId = 0;
          return;
        }
        scheduleFrame();
      };
      // Re-read visibility after the asynchronous model load. The tab may
      // have become visible before this listener could be installed.
      pageVisible = document.visibilityState !== 'hidden';
      document.addEventListener('visibilitychange', visibilityChangeHandler);

      if (typeof IntersectionObserver !== 'undefined') {
        intersectionObserver = new IntersectionObserver((entries) => {
          const visibleEntry = entries.find((entry) => entry.target === mount);
          if (!visibleEntry) return;
          inViewport = visibleEntry.isIntersecting && visibleEntry.intersectionRatio >= 0.05;
          if (!inViewport && frameId) {
            cancelAnimationFrame(frameId);
            frameId = 0;
            return;
          }
          scheduleFrame();
        }, { threshold: [0, 0.05] });
        intersectionObserver.observe(mount);
      }

      scheduleFrame();
    };

    boot().catch(() => {
      if (!disposed) setReadyModelUrl(null);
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
