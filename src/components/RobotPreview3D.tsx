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
}

export function RobotPreview3D({
  classId,
  customization,
  autoRotate = false,
  expression = 'auto',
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

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    isSoftwareGlRef.current = isSoftwareGl;

    const renderer = createStudioRenderer(container, isSoftwareGl, 'high');
    renderer.toneMappingExposure = 1.02;
    renderer.setClearColor(0x0b0e14, 0);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      36,
      (container.clientWidth || 400) / (container.clientHeight || 400),
      0.1,
      50
    );
    camera.position.set(0, 1.72, 3.65);
    camera.lookAt(0, 1.32, 0);

    const disposeEnv = applyStudioEnvironment(renderer, scene);

    // Three-point studio lighting angled to sculpt metallic surfaces without washing out the front face
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.45);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff4e6, 1.45);
    key.position.set(4.5, 5.5, 3.8);
    if (!isSoftwareGl) {
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.bias = -0.0005;
    }
    scene.add(key);

    const rimLeft = new THREE.DirectionalLight(0x38bdf8, 1.05);
    rimLeft.position.set(-4.5, 3.2, -3.5);
    scene.add(rimLeft);

    const rimWarm = new THREE.DirectionalLight(0xf97316, 0.75);
    rimWarm.position.set(4, 1.5, -4);
    scene.add(rimWarm);

    // Machined brushed-steel hangar turntable pedestal
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.42, 1.68, 0.16, 48),
      new THREE.MeshStandardMaterial({ color: 0x161e2e, metalness: 0.85, roughness: 0.24 })
    );
    pedestal.position.y = -0.08;
    pedestal.receiveShadow = true;
    scene.add(pedestal);

    const innerDeck = new THREE.Mesh(
      new THREE.CylinderGeometry(1.18, 1.18, 0.02, 48),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7, roughness: 0.35 })
    );
    innerDeck.position.y = 0.01;
    innerDeck.receiveShadow = true;
    scene.add(innerDeck);

    const pedRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.42, 0.022, 10, 48),
      new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xea580c,
        emissiveIntensity: 1.2,
      })
    );
    pedRing.rotation.x = Math.PI / 2;
    pedRing.position.y = 0.01;
    scene.add(pedRing);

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
          // Gentle front-facing showcase sway so the OLED Face Screen always faces the viewer
          const targetYaw = Math.sin(elapsed * 0.7) * 0.22;
          dragYawRef.current = THREE.MathUtils.lerp(dragYawRef.current, targetYaw, dt * 4);
        }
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
          speedRatio: resolvedExpression === 'fierce' ? 0.55 : 0.08,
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
      disposeEnv();
      renderer.dispose();
      if (el.parentNode) el.parentNode.removeChild(el);
    };
  }, []);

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
    nextRig.root.rotation.y = dragYawRef.current;
    scene.add(nextRig.root);
    rigRef.current = nextRig;
  }, [classId, customization]);

  return (
    <div
      ref={mountRef}
      className="w-full h-full min-h-[320px] cursor-grab active:cursor-grabbing select-none"
      aria-label="Interactive 3D Robot Preview"
    />
  );
}
