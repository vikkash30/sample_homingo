import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Verdict } from '../types/audit';

export type OrbStatus = 'idle' | 'auditing' | Verdict;

interface ThreeComplianceOrbProps {
  status: OrbStatus;
  className?: string;
  compact?: boolean;
}

interface StatusPreset {
  hex: number;
  spinSpeed: number;
  orbitSpeed: number;
  pulseAmp: number;
  pulseFreq: number;
  label: string;
  dotClass: string;
}

const STATUS_PRESETS: Record<OrbStatus, StatusPreset> = {
  idle: {
    hex: 0x6366f1,
    spinSpeed: 0.0045,
    orbitSpeed: 0.006,
    pulseAmp: 0.015,
    pulseFreq: 1.4,
    label: 'STANDBY',
    dotClass: 'bg-sky-400',
  },
  auditing: {
    hex: 0x8b5cf6,
    spinSpeed: 0.019,
    orbitSpeed: 0.025,
    pulseAmp: 0.055,
    pulseFreq: 5.5,
    label: 'SCANNING',
    dotClass: 'bg-violet-400 animate-pulse',
  },
  SAFE_TO_FILE: {
    hex: 0x059669,
    spinSpeed: 0.0055,
    orbitSpeed: 0.008,
    pulseAmp: 0.02,
    pulseFreq: 1.8,
    label: 'VERIFIED',
    dotClass: 'bg-emerald-400',
  },
  FIX_REQUIRED: {
    hex: 0xd97706,
    spinSpeed: 0.009,
    orbitSpeed: 0.014,
    pulseAmp: 0.04,
    pulseFreq: 3.4,
    label: 'FIX REQ',
    dotClass: 'bg-amber-400 animate-pulse',
  },
  ESCALATE_TO_CA: {
    hex: 0xe11d48,
    spinSpeed: 0.014,
    orbitSpeed: 0.028,
    pulseAmp: 0.055,
    pulseFreq: 5.0,
    label: 'CRITICAL',
    dotClass: 'bg-rose-400 animate-pulse',
  },
};

export function ThreeComplianceOrb({
  status,
  className = 'h-32',
  compact = false,
}: ThreeComplianceOrbProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const statusRef = useRef<OrbStatus>(status);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'low-power',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const width = Math.max(container.clientWidth, 120);
    const height = Math.max(container.clientHeight, 96);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.z = compact ? 4.35 : 4.1;

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // 1. Low-poly icosahedron wireframe core
    const icoGeom = new THREE.IcosahedronGeometry(1.12, 1);
    const wireGeom = new THREE.WireframeGeometry(icoGeom);
    const wireMat = new THREE.LineBasicMaterial({
      color: STATUS_PRESETS[statusRef.current].hex,
      transparent: true,
      opacity: 0.78,
    });
    const wireMesh = new THREE.LineSegments(wireGeom, wireMat);
    rootGroup.add(wireMesh);

    // 2. Subtle inner translucent core
    const innerGeom = new THREE.IcosahedronGeometry(0.76, 0);
    const innerMat = new THREE.MeshBasicMaterial({
      color: STATUS_PRESETS[statusRef.current].hex,
      transparent: true,
      opacity: 0.12,
      wireframe: false,
    });
    const innerMesh = new THREE.Mesh(innerGeom, innerMat);
    rootGroup.add(innerMesh);

    // 3. Orbiting ring of glowing data nodes + thin connecting lines
    const orbitGroup = new THREE.Group();
    orbitGroup.rotation.x = Math.PI * 0.18;
    orbitGroup.rotation.z = -Math.PI * 0.08;
    rootGroup.add(orbitGroup);

    const nodeCount = 32;
    const radius = 1.62;
    const nodePositions = new Float32Array(nodeCount * 3);
    const linePositions: number[] = [];

    for (let i = 0; i < nodeCount; i++) {
      const angle = (i / nodeCount) * Math.PI * 2;
      const yOffset = Math.sin(angle * 3) * 0.12;
      const x = Math.cos(angle) * radius;
      const y = yOffset;
      const z = Math.sin(angle) * radius;
      nodePositions[i * 3] = x;
      nodePositions[i * 3 + 1] = y;
      nodePositions[i * 3 + 2] = z;

      const nextAngle = (((i + 1) % nodeCount) / nodeCount) * Math.PI * 2;
      linePositions.push(
        x,
        y,
        z,
        Math.cos(nextAngle) * radius,
        Math.sin(nextAngle * 3) * 0.12,
        Math.sin(nextAngle) * radius,
      );

      // Every 4th node connects radially inward to surface
      if (i % 4 === 0) {
        linePositions.push(x, y, z, x * 0.65, y * 0.65, z * 0.65);
      }
    }

    const pointsGeom = new THREE.BufferGeometry();
    pointsGeom.setAttribute('position', new THREE.BufferAttribute(nodePositions, 3));
    const pointsMat = new THREE.PointsMaterial({
      color: STATUS_PRESETS[statusRef.current].hex,
      size: compact ? 0.07 : 0.055,
      transparent: true,
      opacity: 0.95,
    });
    const pointsCloud = new THREE.Points(pointsGeom, pointsMat);
    orbitGroup.add(pointsCloud);

    const ringLineGeom = new THREE.BufferGeometry();
    ringLineGeom.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
    const ringLineMat = new THREE.LineBasicMaterial({
      color: STATUS_PRESETS[statusRef.current].hex,
      transparent: true,
      opacity: 0.32,
    });
    const ringLines = new THREE.LineSegments(ringLineGeom, ringLineMat);
    orbitGroup.add(ringLines);

    // Interactive hover + drag with inertia
    let isDragging = false;
    let prevX = 0;
    let prevY = 0;
    let velX = 0;
    let velY = 0;
    let hoverTiltX = 0;
    let hoverTiltY = 0;

    const canvas = renderer.domElement;
    canvas.style.cursor = 'grab';
    canvas.style.touchAction = 'none';

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      prevX = e.clientX;
      prevY = e.clientY;
      canvas.style.cursor = 'grabbing';
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (isDragging) {
        const dx = e.clientX - prevX;
        const dy = e.clientY - prevY;
        velY = dx * 0.008;
        velX = dy * 0.008;
        rootGroup.rotation.y += velY;
        rootGroup.rotation.x += velX;
        prevX = e.clientX;
        prevY = e.clientY;
      } else if (rect.width > 0 && rect.height > 0) {
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
        hoverTiltY = nx * 0.25;
        hoverTiltX = ny * 0.2;
      }
    };

    const onPointerUp = () => {
      isDragging = false;
      canvas.style.cursor = 'grab';
    };

    const onPointerLeave = () => {
      isDragging = false;
      hoverTiltX = 0;
      hoverTiltY = 0;
      canvas.style.cursor = 'grab';
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointerleave', onPointerLeave);

    // Responsive ResizeObserver
    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(container.clientWidth, 120);
      const h = Math.max(container.clientHeight, 96);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Animation loop paused when tab is hidden
    let rafId = 0;
    let isDisposed = false;
    const currentColor = new THREE.Color(STATUS_PRESETS[statusRef.current].hex);
    const targetColor = new THREE.Color(STATUS_PRESETS[statusRef.current].hex);
    const clock = new THREE.Clock();

    const renderFrame = () => {
      if (isDisposed || document.hidden) return;
      rafId = requestAnimationFrame(renderFrame);

      const preset = STATUS_PRESETS[statusRef.current];
      const elapsed = clock.getElapsedTime();

      targetColor.setHex(preset.hex);
      currentColor.lerp(targetColor, 0.08);
      wireMat.color.copy(currentColor);
      innerMat.color.copy(currentColor);
      pointsMat.color.copy(currentColor);
      ringLineMat.color.copy(currentColor);

      const pulse = 1 + Math.sin(elapsed * preset.pulseFreq) * preset.pulseAmp;
      wireMesh.scale.setScalar(pulse);
      innerMesh.scale.setScalar(pulse * 0.98);

      if (!isDragging) {
        rootGroup.rotation.y += preset.spinSpeed + velY;
        rootGroup.rotation.x += velX;
        velX *= 0.92;
        velY *= 0.92;
        rootGroup.rotation.x += (hoverTiltX - rootGroup.rotation.x) * 0.03;
        rootGroup.rotation.z += (hoverTiltY * 0.35 - rootGroup.rotation.z) * 0.03;
      }

      innerMesh.rotation.y -= preset.spinSpeed * 1.4;
      orbitGroup.rotation.y += preset.orbitSpeed;

      renderer.render(scene, camera);
    };

    const onVisibilityChange = () => {
      if (!document.hidden && !isDisposed) {
        clock.getDelta();
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(renderFrame);
      } else {
        cancelAnimationFrame(rafId);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (!document.hidden) {
      rafId = requestAnimationFrame(renderFrame);
    }

    return () => {
      isDisposed = true;
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      resizeObserver.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerLeave);

      icoGeom.dispose();
      wireGeom.dispose();
      wireMat.dispose();
      innerGeom.dispose();
      innerMat.dispose();
      pointsGeom.dispose();
      pointsMat.dispose();
      ringLineGeom.dispose();
      ringLineMat.dispose();
      renderer.dispose();
      if (canvas.parentNode === container) {
        container.removeChild(canvas);
      }
    };
  }, [compact]);

  const preset = STATUS_PRESETS[status];

  return (
    <div
      className={`relative rounded-lg border border-zinc-800 bg-gradient-to-br from-white to-indigo-50/60 shadow-card overflow-hidden select-none ${className}`}
    >
      <div className="pointer-events-none absolute top-2 left-2.5 z-10 flex items-center gap-1.5">
        <span className={`w-1.5 h-1.5 rounded-full ${preset.dotClass}`} />
        <span className="font-mono-tabular text-[10px] uppercase tracking-wider text-zinc-400">
          {preset.label}
        </span>
      </div>

      {!compact && (
        <div className="pointer-events-none absolute bottom-2 right-2.5 z-10 font-mono-tabular text-[10px] text-zinc-500">
          Drag to orbit
        </div>
      )}

      {webglUnavailable ? (
        <div className="w-full h-full flex items-center justify-center font-mono-tabular text-[11px] text-zinc-500">
          3D Telemetry Ready
        </div>
      ) : (
        <div ref={mountRef} className="w-full h-full" aria-label="3D Compliance Engine Visualizer" />
      )}
    </div>
  );
}
