import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { DeviceType } from '../types';

export type Device3DTone = 'cyan' | 'emerald' | 'amber' | 'red';

interface Device3DModelProps {
  deviceType: DeviceType;
  deviceId: string;
  primaryText?: string;
  unit?: string;
  reliability?: number;
  tone?: Device3DTone;
  statusLabel?: string;
  className?: string;
}

const TONE_HEX: Record<Device3DTone, { ring: number; glow: number; accent: string; lcd: string; ink: string }> = {
  cyan: { ring: 0x06b6d4, glow: 0x22d3ee, accent: '#0891b2', lcd: '#d8f1f5', ink: '#083344' },
  emerald: { ring: 0x10b981, glow: 0x34d399, accent: '#059669', lcd: '#d1fae5', ink: '#064e3b' },
  amber: { ring: 0xf59e0b, glow: 0xfbbf24, accent: '#d97706', lcd: '#fef3c7', ink: '#78350f' },
  red: { ring: 0xef4444, glow: 0xf87171, accent: '#dc2626', lcd: '#fee2e2', ink: '#7f1d1d' },
};

function drawDeviceLcd(
  canvas: HTMLCanvasElement,
  opts: {
    deviceId: string;
    primaryText: string;
    unit: string;
    reliability: number;
    tone: Device3DTone;
    statusLabel: string;
  },
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const p = TONE_HEX[opts.tone];
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = p.lcd;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = p.accent;
  ctx.fillRect(0, 0, w, 54);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px Figtree, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(opts.deviceId.slice(0, 14), 20, 35);

  ctx.textAlign = 'right';
  ctx.font = 'bold 18px Figtree, system-ui, sans-serif';
  ctx.fillText(opts.statusLabel.toUpperCase().slice(0, 14), w - 20, 34);

  ctx.fillStyle = p.ink;
  ctx.textAlign = 'center';
  ctx.font = '800 84px "JetBrains Mono", monospace';
  ctx.fillText((opts.primaryText || '--').slice(0, 7), w / 2, h / 2 + 24);

  ctx.fillStyle = 'rgba(15,23,42,0.6)';
  ctx.font = 'bold 24px Figtree, system-ui, sans-serif';
  ctx.fillText(opts.unit.slice(0, 10), w / 2, h / 2 + 62);

  const pct = Math.max(0, Math.min(1, Number.isFinite(opts.reliability) ? opts.reliability : 0));
  ctx.fillStyle = 'rgba(15,23,42,0.14)';
  ctx.fillRect(24, h - 28, w - 48, 12);
  ctx.fillStyle = p.accent;
  ctx.fillRect(24, h - 28, Math.max(12, (w - 48) * pct), 12);
}

/**
 * Ultra-fast, single-WebGL-context 3D model renderer.
 * Reuses one WebGLRenderer across modality switches (GLU <-> HB <-> SPO2 <-> SCALE)
 * and pauses rendering when scrolled off-screen so mobile devices never freeze.
 */
export const Device3DModel: React.FC<Device3DModelProps> = ({
  deviceType,
  deviceId,
  primaryText = '--',
  unit = '',
  reliability = 0.9,
  tone = 'cyan',
  statusLabel = 'READY',
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textureRef = useRef<THREE.CanvasTexture | null>(null);
  const ringMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const accentMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const rebuildShapeRef = useRef<((dt: DeviceType) => void) | null>(null);
  const propsRef = useRef({ deviceId, primaryText, unit, reliability, tone, statusLabel });

  useEffect(() => {
    propsRef.current = { deviceId, primaryText, unit, reliability, tone, statusLabel };
    const p = TONE_HEX[tone];
    if (canvasRef.current && textureRef.current) {
      drawDeviceLcd(canvasRef.current, propsRef.current);
      textureRef.current.needsUpdate = true;
    }
    if (ringMatRef.current) {
      ringMatRef.current.color.setHex(p.ring);
      ringMatRef.current.emissive.setHex(p.ring);
    }
    if (accentMatRef.current) {
      accentMatRef.current.color.setHex(p.ring);
      accentMatRef.current.emissive.setHex(p.ring);
    }
  }, [deviceId, primaryText, unit, reliability, tone, statusLabel]);

  // Swap 3D mesh inside existing WebGL context in < 1ms on modality change
  useEffect(() => {
    rebuildShapeRef.current?.(deviceType);
  }, [deviceType]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let cleanupScene: (() => void) | null = null;

    const bootTimer = window.setTimeout(() => {
      if (disposed || !containerRef.current) return;

      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const isMobile = window.innerWidth < 768;

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: !isMobile,
          alpha: true,
          powerPreference: 'high-performance',
        });
      } catch {
        return;
      }

      const initW = Math.max(120, container.clientWidth || 300);
      const initH = Math.max(120, container.clientHeight || 220);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.35 : 2));
      renderer.setSize(initW, initH);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.domElement.setAttribute('role', 'img');
      renderer.domElement.setAttribute('aria-label', 'Interactive 3D medical device model. Drag to rotate.');
      renderer.domElement.style.cursor = 'grab';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(46, initW / initH, 0.1, 100);
      camera.position.set(0, 0.35, 5.8);

      scene.add(new THREE.AmbientLight(0xe0f2fe, 1.45));
      const key = new THREE.DirectionalLight(0xffffff, 2.0);
      key.position.set(4, 5, 5);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0x67e8f9, 1.2);
      rim.position.set(-4, 2, -4);
      scene.add(rim);

      const p = TONE_HEX[propsRef.current.tone];
      const root = new THREE.Group();
      scene.add(root);
      const device = new THREE.Group();
      root.add(device);

      const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.12, roughness: 0.22 });
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.35, roughness: 0.3 });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.75, roughness: 0.2 });
      const ledMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      const platMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, metalness: 0.2, roughness: 0.14 });
      const padMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.22 });
      const accentMat = new THREE.MeshStandardMaterial({
        color: p.ring,
        emissive: p.ring,
        emissiveIntensity: 0.4,
        metalness: 0.3,
        roughness: 0.25,
      });
      accentMatRef.current = accentMat;

      const lcdCanvas = document.createElement('canvas');
      lcdCanvas.width = 512;
      lcdCanvas.height = 320;
      drawDeviceLcd(lcdCanvas, propsRef.current);
      canvasRef.current = lcdCanvas;

      const lcdTex = new THREE.CanvasTexture(lcdCanvas);
      lcdTex.colorSpace = THREE.SRGBColorSpace;
      textureRef.current = lcdTex;
      const lcdMat = new THREE.MeshBasicMaterial({ map: lcdTex });

      let targetX = 0.1;
      let activeGeoms: THREE.BufferGeometry[] = [];

      const buildShape = (dt: DeviceType) => {
        activeGeoms.forEach((g) => g.dispose());
        activeGeoms = [];
        device.clear();
        const tg = <T extends THREE.BufferGeometry>(g: T): T => {
          activeGeoms.push(g);
          return g;
        };

        if (dt === 'glucometer') {
          device.add(new THREE.Mesh(tg(new THREE.BoxGeometry(1.65, 2.55, 0.45)), bodyMat));
          const bezel = new THREE.Mesh(tg(new THREE.BoxGeometry(1.4, 1.5, 0.08)), darkMat);
          bezel.position.set(0, 0.3, 0.24);
          device.add(bezel);
          const lcd = new THREE.Mesh(tg(new THREE.PlaneGeometry(1.26, 1.32)), lcdMat);
          lcd.position.set(0, 0.3, 0.29);
          device.add(lcd);
          const strip = new THREE.Mesh(tg(new THREE.BoxGeometry(0.38, 1.05, 0.05)), bodyMat);
          strip.position.set(0, -1.55, 0);
          device.add(strip);
          const goldTip = new THREE.Mesh(tg(new THREE.BoxGeometry(0.38, 0.18, 0.06)), goldMat);
          goldTip.position.set(0, -2.02, 0);
          device.add(goldTip);
          targetX = 0.1;
        } else if (dt === 'hemoglobin_meter') {
          device.add(new THREE.Mesh(tg(new THREE.BoxGeometry(2.35, 1.9, 0.78)), bodyMat));
          const bezel = new THREE.Mesh(tg(new THREE.BoxGeometry(1.85, 1.15, 0.08)), darkMat);
          bezel.position.set(0, 0.22, 0.4);
          device.add(bezel);
          const lcd = new THREE.Mesh(tg(new THREE.PlaneGeometry(1.7, 1.0)), lcdMat);
          lcd.position.set(0, 0.22, 0.45);
          device.add(lcd);
          const drawer = new THREE.Mesh(tg(new THREE.BoxGeometry(1.15, 0.24, 0.55)), accentMat);
          drawer.position.set(0, -0.72, 0.28);
          device.add(drawer);
          targetX = 0.1;
        } else if (dt === 'pulse_oximeter') {
          const topJaw = new THREE.Mesh(tg(new THREE.BoxGeometry(1.55, 0.72, 2.3)), darkMat);
          topJaw.position.set(0, 0.42, 0);
          device.add(topJaw);
          const bottomJaw = new THREE.Mesh(tg(new THREE.BoxGeometry(1.55, 0.5, 2.25)), bodyMat);
          bottomJaw.position.set(0, -0.25, 0);
          device.add(bottomJaw);
          const lcd = new THREE.Mesh(tg(new THREE.PlaneGeometry(1.26, 0.96)), lcdMat);
          lcd.rotation.x = -Math.PI / 2;
          lcd.position.set(0, 0.79, 0.15);
          device.add(lcd);
          const led = new THREE.Mesh(tg(new THREE.SphereGeometry(0.18, 16, 16)), ledMat);
          led.position.set(0, 0.02, 0.75);
          device.add(led);
          targetX = 0.58;
        } else {
          device.add(new THREE.Mesh(tg(new THREE.BoxGeometry(2.9, 0.26, 2.55)), platMat));
          const lcd = new THREE.Mesh(tg(new THREE.PlaneGeometry(1.18, 0.62)), lcdMat);
          lcd.rotation.x = -Math.PI / 2;
          lcd.position.set(0, 0.14, -0.72);
          device.add(lcd);
          const padGeom = tg(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 20));
          [[-0.95, 0.55], [0.95, 0.55], [-0.95, -0.15], [0.95, -0.15]].forEach(([x, z]) => {
            const pad = new THREE.Mesh(padGeom, padMat);
            pad.position.set(x, 0.14, z);
            device.add(pad);
          });
          targetX = 0.62;
        }
      };

      rebuildShapeRef.current = buildShape;
      buildShape(deviceType);

      const ringGeom = new THREE.TorusGeometry(2.25, 0.036, 14, 72);
      const ringMat = new THREE.MeshStandardMaterial({
        color: p.ring,
        emissive: p.ring,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.82,
      });
      ringMatRef.current = ringMat;
      const ring = new THREE.Mesh(ringGeom, ringMat);
      ring.rotation.set(1.22, 0.22, 0);
      root.add(ring);

      let dragging = false;
      let prevX = 0;
      let prevY = 0;
      let targetY = -0.25;

      const startDrag = (x: number, y: number) => {
        dragging = true;
        prevX = x;
        prevY = y;
        renderer.domElement.style.cursor = 'grabbing';
      };
      const moveDrag = (x: number, y: number) => {
        if (!dragging) return;
        targetY += (x - prevX) * 0.012;
        targetX = Math.max(-0.5, Math.min(1.0, targetX + (y - prevY) * 0.008));
        prevX = x;
        prevY = y;
      };
      const endDrag = () => {
        dragging = false;
        renderer.domElement.style.cursor = 'grab';
      };

      const dom = renderer.domElement;
      const onDown = (e: MouseEvent) => startDrag(e.clientX, e.clientY);
      const onMove = (e: MouseEvent) => moveDrag(e.clientX, e.clientY);
      const onTouchStart = (e: TouchEvent) => {
        if (e.touches[0]) startDrag(e.touches[0].clientX, e.touches[0].clientY);
      };
      const onTouchMove = (e: TouchEvent) => {
        if (e.touches[0] && dragging) {
          e.preventDefault();
          moveDrag(e.touches[0].clientX, e.touches[0].clientY);
        }
      };

      dom.addEventListener('mousedown', onDown);
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', endDrag);
      dom.addEventListener('touchstart', onTouchStart, { passive: true });
      dom.addEventListener('touchmove', onTouchMove, { passive: false });
      window.addEventListener('touchend', endDrag);

      const resizeObserver = new ResizeObserver(() => {
        if (!container) return;
        const w = Math.max(120, container.clientWidth || 300);
        const h = Math.max(120, container.clientHeight || 220);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      });
      resizeObserver.observe(container);

      const clock = new THREE.Clock();
      let raf = 0;
      let isVisible = true;

      const animate = () => {
        if (!isVisible) {
          raf = 0;
          return;
        }
        raf = requestAnimationFrame(animate);
        const t = clock.getElapsedTime();
        if (!prefersReduced) {
          if (!dragging) targetY = -0.25 + Math.sin(t * 0.6) * 0.28;
          device.position.y = Math.sin(t * 1.4) * 0.08;
          ring.rotation.z = t * 0.3;
        }
        device.rotation.y += (targetY - device.rotation.y) * 0.08;
        device.rotation.x += (targetX - device.rotation.x) * 0.08;
        renderer.render(scene, camera);
      };

      const io = new IntersectionObserver(
        (entries) => {
          const vis = entries[0]?.isIntersecting ?? true;
          isVisible = vis;
          if (vis && raf === 0) animate();
        },
        { threshold: 0.05 },
      );
      io.observe(container);
      animate();

      cleanupScene = () => {
        if (raf) cancelAnimationFrame(raf);
        io.disconnect();
        resizeObserver.disconnect();
        dom.removeEventListener('mousedown', onDown);
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', endDrag);
        dom.removeEventListener('touchstart', onTouchStart);
        dom.removeEventListener('touchmove', onTouchMove);
        window.removeEventListener('touchend', endDrag);
        activeGeoms.forEach((g) => g.dispose());
        ringGeom.dispose();
        [bodyMat, darkMat, goldMat, ledMat, platMat, padMat, accentMat, lcdMat, ringMat].forEach((m) =>
          m.dispose(),
        );
        lcdTex.dispose();
        renderer.dispose();
        if (dom.parentNode === container) container.removeChild(dom);
      };
    }, 16);

    return () => {
      disposed = true;
      window.clearTimeout(bootTimer);
      rebuildShapeRef.current = null;
      cleanupScene?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={containerRef}
      className={`relative select-none touch-pan-y ${className}`}
      title="Drag to rotate 3D device"
    />
  );
};
