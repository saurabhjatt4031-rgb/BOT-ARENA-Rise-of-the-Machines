import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { ROBOT_CLASSES } from '../game/constants';
import {
  animateRobotRig,
  buildRobotRig,
  FaceExpression,
  RobotRig,
} from '../game/three/robotBuilder';
import {
  applyStudioEnvironment,
  createStudioRenderer,
  detectSoftwareWebGL,
  scheduleAfterDraw,
} from '../game/three/webglUtils';
import { RobotClassId, RobotCustomization } from '../game/types';

interface RobotPreview3DProps {
  classId: RobotClassId;
  customization: RobotCustomization;
  autoRotate?: boolean;
  expression?: FaceExpression | 'auto';
  variant?: 'card' | 'lobby';
  showCompanionDrone?: boolean;
}

function createPortalTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = 256;
    const cy = 256;
    const bg = ctx.createRadialGradient(cx, cy, 10, cx, cy, 248);
    bg.addColorStop(0, 'rgba(224, 242, 254, 0.92)');
    bg.addColorStop(0.24, 'rgba(56, 189, 248, 0.72)');
    bg.addColorStop(0.55, 'rgba(99, 102, 241, 0.36)');
    bg.addColorStop(0.82, 'rgba(15, 23, 42, 0.12)');
    bg.addColorStop(1, 'rgba(11, 14, 20, 0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(186, 230, 253, 0.32)';
    ctx.lineWidth = 2.5;
    for (let r = 56; r <= 216; r += 40) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFloorGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
    g.addColorStop(0, 'rgba(56, 189, 248, 0.38)');
    g.addColorStop(0.45, 'rgba(245, 158, 11, 0.14)');
    g.addColorStop(1, 'rgba(9, 13, 22, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildCompanionDrone(): THREE.Group {
  const drone = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.78,
    roughness: 0.28,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    metalness: 0.55,
    roughness: 0.38,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.4,
    metalness: 0.2,
    roughness: 0.25,
  });

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 1), hullMat);
  core.scale.set(1.05, 0.85, 1.15);
  core.castShadow = true;
  drone.add(core);

  const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 20), glowMat);
  visor.rotation.x = Math.PI / 2;
  visor.position.set(0, 0.02, 0.21);
  drone.add(visor);

  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.16), trimMat);
  fin.position.set(0, 0.2, -0.02);
  drone.add(fin);

  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.2, 12), trimMat);
    pod.position.set(side * 0.27, -0.02, 0);
    pod.rotation.z = side * 0.18;
    drone.add(pod);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.014, 8, 20), glowMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(side * 0.27, -0.12, 0);
    drone.add(ring);
  }

  const repulsor = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.016, 8, 24), glowMat);
  repulsor.rotation.x = Math.PI / 2;
  repulsor.position.set(0, -0.18, 0);
  drone.add(repulsor);

  drone.scale.setScalar(0.92);
  return drone;
}

export function RobotPreview3D({
  classId,
  customization,
  autoRotate = false,
  expression = 'auto',
  variant = 'card',
  showCompanionDrone = false,
}: RobotPreview3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rigRef = useRef<RobotRig | null>(null);
  const dragYawRef = useRef(0.12);
  const draggingRef = useRef(false);
  const userDraggedRef = useRef(false);
  const lastXRef = useRef(0);
  const isSoftwareGlRef = useRef(false);
  const autoRotateRef = useRef(autoRotate);
  autoRotateRef.current = autoRotate;
  const expressionRef = useRef<FaceExpression | 'auto'>(expression);
  expressionRef.current = expression;
  const isLobbyVariant = variant === 'lobby';

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isLobby = variant === 'lobby';
    const isSoftwareGl = detectSoftwareWebGL();
    isSoftwareGlRef.current = isSoftwareGl;

    const renderer = createStudioRenderer(container, isSoftwareGl, 'high');
    renderer.toneMappingExposure = isLobby ? 1.08 : 1.02;
    renderer.setClearColor(0x090d16, isLobby ? 1 : 0);

    const scene = new THREE.Scene();
    sceneRef.current = scene;
    if (isLobby) {
      scene.background = new THREE.Color(0x080c15);
      scene.fog = new THREE.FogExp2(0x080c15, 0.032);
    }

    const camera = new THREE.PerspectiveCamera(
      isLobby ? 42 : 36,
      (container.clientWidth || 400) / (container.clientHeight || 400),
      0.1,
      80
    );
    if (isLobby) {
      // Full-stature hero framing centered cleanly between top and bottom bars, showcasing wheels on pedestal
      camera.position.set(0, 1.28, 4.35);
      camera.lookAt(0, 0.98, 0);
    } else {
      camera.position.set(0, 1.38, 3.65);
      camera.lookAt(0, 1.05, 0);
    }

    const disposeEnv = applyStudioEnvironment(renderer, scene);

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, isLobby ? 0.58 : 0.45);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff4e6, 1.45);
    key.position.set(4.5, 5.5, 4.2);
    if (!isSoftwareGl) {
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.bias = -0.0005;
    }
    scene.add(key);

    const rimLeft = new THREE.DirectionalLight(0x38bdf8, isLobby ? 1.3 : 1.05);
    rimLeft.position.set(-4.5, 3.2, -3.5);
    scene.add(rimLeft);

    const rimWarm = new THREE.DirectionalLight(0xf97316, isLobby ? 1.0 : 0.75);
    rimWarm.position.set(4, 1.8, -4);
    scene.add(rimWarm);

    // Hangar turntable pedestal
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(isLobby ? 1.48 : 1.42, isLobby ? 1.88 : 1.68, 0.16, isLobby ? 8 : 48),
      new THREE.MeshStandardMaterial({ color: 0x161e2e, metalness: 0.85, roughness: 0.24 })
    );
    pedestal.position.y = -0.08;
    pedestal.receiveShadow = true;
    scene.add(pedestal);

    const innerDeck = new THREE.Mesh(
      new THREE.CylinderGeometry(isLobby ? 1.24 : 1.18, isLobby ? 1.24 : 1.18, 0.02, isLobby ? 8 : 48),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7, roughness: 0.35 })
    );
    innerDeck.position.y = 0.01;
    innerDeck.receiveShadow = true;
    scene.add(innerDeck);

    const pedRing = new THREE.Mesh(
      new THREE.TorusGeometry(isLobby ? 1.46 : 1.42, 0.022, 10, isLobby ? 8 : 48),
      new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xea580c,
        emissiveIntensity: 1.25,
      })
    );
    pedRing.rotation.x = Math.PI / 2;
    pedRing.position.y = 0.01;
    scene.add(pedRing);

    let portalTex: THREE.CanvasTexture | null = null;
    let floorGlowTex: THREE.CanvasTexture | null = null;
    let portalInnerRing: THREE.Mesh | null = null;
    let portalOuterRing: THREE.Mesh | null = null;
    let portalDisc: THREE.Mesh | null = null;
    let particles: THREE.Points | null = null;
    let droneGroup: THREE.Group | null = null;

    if (isLobby) {
      const hangarFloor = new THREE.Mesh(
        new THREE.CircleGeometry(28, 64),
        new THREE.MeshStandardMaterial({
          color: 0x0c1220,
          metalness: 0.74,
          roughness: 0.34,
        })
      );
      hangarFloor.rotation.x = -Math.PI / 2;
      hangarFloor.position.y = -0.17;
      hangarFloor.receiveShadow = true;
      scene.add(hangarFloor);

      floorGlowTex = createFloorGlowTexture();
      const floorGlow = new THREE.Mesh(
        new THREE.CircleGeometry(4.4, 48),
        new THREE.MeshBasicMaterial({
          map: floorGlowTex,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        })
      );
      floorGlow.rotation.x = -Math.PI / 2;
      floorGlow.position.y = -0.155;
      scene.add(floorGlow);

      for (const radius of [2.6, 4.4, 7.2]) {
        const floorRing = new THREE.Mesh(
          new THREE.RingGeometry(radius - 0.025, radius, 64),
          new THREE.MeshBasicMaterial({
            color: radius === 2.6 ? 0x38bdf8 : radius === 4.4 ? 0xf59e0b : 0x1e293b,
            transparent: true,
            opacity: radius === 7.2 ? 0.65 : 0.4,
            side: THREE.DoubleSide,
          })
        );
        floorRing.rotation.x = -Math.PI / 2;
        floorRing.position.y = -0.15;
        scene.add(floorRing);
      }

      // Angled Hangar Frame Pylons
      const pylonMat = new THREE.MeshStandardMaterial({
        color: 0x182235,
        metalness: 0.75,
        roughness: 0.32,
      });
      const stripMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 1.15,
      });
      const amberStripMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 1.0,
      });
      for (const side of [-1, 1]) {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.8, 0.72), pylonMat);
        pylon.position.set(side * 4.2, 2.2, -3.5);
        pylon.rotation.z = side * 0.16;
        scene.add(pylon);

        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.6, 0.12), stripMat);
        strip.position.set(side * 3.9, 2.2, -3.14);
        strip.rotation.z = side * 0.16;
        scene.add(strip);

        const accent = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.4, 0.12), amberStripMat);
        accent.position.set(side * 3.7, 1.2, -3.1);
        accent.rotation.z = side * 0.16;
        scene.add(accent);
      }

      // Warp Portal Gate behind robot & companion
      const portalGroup = new THREE.Group();
      portalGroup.position.set(0.32, 1.78, -3.55);
      scene.add(portalGroup);

      portalTex = createPortalTexture();
      portalDisc = new THREE.Mesh(
        new THREE.CircleGeometry(2.35, 48),
        new THREE.MeshBasicMaterial({
          map: portalTex,
          transparent: true,
          opacity: 0.88,
          depthWrite: false,
        })
      );
      portalGroup.add(portalDisc);

      portalOuterRing = new THREE.Mesh(
        new THREE.TorusGeometry(2.48, 0.075, 12, 3),
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0ea5e9,
          emissiveIntensity: 1.4,
          metalness: 0.8,
          roughness: 0.2,
        })
      );
      portalOuterRing.rotation.z = Math.PI / 6;
      portalGroup.add(portalOuterRing);

      portalInnerRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.92, 0.045, 10, 6),
        new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xd97706,
          emissiveIntensity: 1.25,
          metalness: 0.7,
          roughness: 0.25,
        })
      );
      portalInnerRing.position.z = 0.08;
      portalGroup.add(portalInnerRing);

      // Ambient energy motes
      const count = 64;
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 10;
        positions[i * 3 + 1] = Math.random() * 4.2 + 0.15;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 6.5 - 1.2;
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const pMat = new THREE.PointsMaterial({
        color: 0x7dd3fc,
        size: 0.05,
        transparent: true,
        opacity: 0.7,
      });
      particles = new THREE.Points(pGeo, pMat);
      scene.add(particles);

      if (showCompanionDrone) {
        droneGroup = buildCompanionDrone();
        droneGroup.position.set(1.02, 0.72, 0.28);
        scene.add(droneGroup);
      }
    }

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const handleResize = () => {
      if (disposed || !container) return;
      const w = container.clientWidth || 400;
      const h = container.clientHeight || 400;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    const onPointerDown = (e: PointerEvent) => {
      draggingRef.current = true;
      userDraggedRef.current = true;
      lastXRef.current = e.clientX;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!draggingRef.current) return;
      const dx = e.clientX - lastXRef.current;
      lastXRef.current = e.clientX;
      dragYawRef.current += dx * 0.012;
    };
    const onPointerUp = () => {
      draggingRef.current = false;
    };

    const el = renderer.domElement;
    el.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    let elapsed = 0;
    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      elapsed += dt;

      if (!draggingRef.current) {
        if (autoRotateRef.current) {
          dragYawRef.current += dt * 0.45;
        } else if (!userDraggedRef.current) {
          const targetYaw = Math.sin(elapsed * 0.7) * 0.2;
          dragYawRef.current = THREE.MathUtils.lerp(dragYawRef.current, targetYaw, dt * 4);
        }
      }

      if (portalOuterRing) portalOuterRing.rotation.z = Math.PI / 6 + Math.sin(elapsed * 0.45) * 0.06;
      if (portalInnerRing) portalInnerRing.rotation.z = -elapsed * 0.18;
      if (portalDisc) portalDisc.rotation.z = elapsed * 0.1;
      if (particles) particles.rotation.y = elapsed * 0.03;
      if (droneGroup) {
        droneGroup.position.y = 0.72 + Math.sin(elapsed * 2.4) * 0.08;
        droneGroup.rotation.y = -0.35 + Math.sin(elapsed * 1.1) * 0.18;
      }

      if (rigRef.current) {
        rigRef.current.root.rotation.y = dragYawRef.current;
        const mode = expressionRef.current;
        let resolvedExpression: FaceExpression;
        if (mode === 'auto') {
          const cycle = elapsed % 12;
          if (cycle < 4.0) resolvedExpression = 'neutral';
          else if (cycle < 6.5) resolvedExpression = 'happy';
          else if (cycle < 9.0) resolvedExpression = 'fierce';
          else if (cycle < 10.5) resolvedExpression = 'overdrive';
          else resolvedExpression = 'neutral';
        } else {
          resolvedExpression = mode;
        }
        animateRobotRig(rigRef.current, {
          time: elapsed,
          dt,
          speedRatio: 0,
          turnRate: 0,
          hoverBase: ROBOT_CLASSES[classId].hoverHeight,
          groundY: 0,
          recoilLeft: 0,
          recoilRight: 0,
          hitFlash: 0,
          invisible: false,
          shieldActive: false,
          ultActive: resolvedExpression === 'overdrive',
          emoteTime: 0,
          alive: true,
          expression: resolvedExpression,
        });
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) {
        scheduleAfterDraw(renderer, tick, (id) => {
          frameId = id;
        });
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      scheduleAfterDraw(renderer, tick, (id) => {
        frameId = id;
      });
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      el.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      portalTex?.dispose();
      floorGlowTex?.dispose();
      disposeEnv();
      renderer.dispose();
      if (el.parentNode) el.parentNode.removeChild(el);
    };
  }, [variant, showCompanionDrone]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (rigRef.current) {
      scene.remove(rigRef.current.root);
    }
    const nextRig = buildRobotRig(
      classId,
      customization,
      undefined,
      isSoftwareGlRef.current
    );
    if (isLobbyVariant) {
      nextRig.root.scale.setScalar(1.06);
    }
    nextRig.root.position.y = 0.02;
    nextRig.root.rotation.y = dragYawRef.current;
    scene.add(nextRig.root);
    rigRef.current = nextRig;
  }, [classId, customization, isLobbyVariant]);

  return (
    <div
      ref={mountRef}
      className="w-full h-full cursor-grab active:cursor-grabbing select-none"
      aria-label="Interactive 3D Robot Preview"
    />
  );
}
