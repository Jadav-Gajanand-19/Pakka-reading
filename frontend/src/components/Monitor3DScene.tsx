import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

export type Monitor3DTone = 'cyan' | 'emerald' | 'amber' | 'red';

interface Monitor3DSceneProps {
  monitorId: string;
  sbp?: number | null;
  dbp?: number | null;
  pulse?: number | null;
  reliability?: number; // 0..1
  tone?: Monitor3DTone;
  statusLabel?: string;
  className?: string;
}

const TONE_COLORS: Record<
  Monitor3DTone,
  { ring: number; glow: number; accentHex: string; lcdBg: string; lcdText: string; badgeBg: string }
> = {
  cyan: {
    ring: 0x06b6d4,
    glow: 0x22d3ee,
    accentHex: '#0891b2',
    lcdBg: '#d8f1f5',
    lcdText: '#083344',
    badgeBg: '#0891b2',
  },
  emerald: {
    ring: 0x10b981,
    glow: 0x34d399,
    accentHex: '#059669',
    lcdBg: '#d1fae5',
    lcdText: '#064e3b',
    badgeBg: '#059669',
  },
  amber: {
    ring: 0xf59e0b,
    glow: 0xfbbf24,
    accentHex: '#d97706',
    lcdBg: '#fef3c7',
    lcdText: '#78350f',
    badgeBg: '#d97706',
  },
  red: {
    ring: 0xef4444,
    glow: 0xf87171,
    accentHex: '#dc2626',
    lcdBg: '#fee2e2',
    lcdText: '#7f1d1d',
    badgeBg: '#dc2626',
  },
};

function drawLcdCanvas(
  canvas: HTMLCanvasElement,
  opts: {
    monitorId: string;
    sbp?: number | null;
    dbp?: number | null;
    pulse?: number | null;
    reliability: number;
    tone: Monitor3DTone;
    statusLabel: string;
  },
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const palette = TONE_COLORS[opts.tone];
  const w = canvas.width;
  const h = canvas.height;

  // LCD gradient background
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, palette.lcdBg);
  grad.addColorStop(1, '#f8fafc');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle scanline texture
  ctx.fillStyle = 'rgba(8, 51, 68, 0.03)';
  for (let y = 0; y < h; y += 6) {
    ctx.fillRect(0, y, w, 2);
  }

  // Top header bar
  ctx.fillStyle = palette.badgeBg;
  ctx.fillRect(0, 0, w, 66);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px Figtree, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(opts.monitorId || 'MON-01', 26, 42);

  ctx.textAlign = 'right';
  ctx.font = '700 20px Figtree, system-ui, sans-serif';
  ctx.fillText(opts.statusLabel.toUpperCase(), w - 26, 41);

  // SBP / DBP big tabular readouts
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.font = '700 20px Figtree, system-ui, sans-serif';
  ctx.fillText('SYS mmHg', 28, 108);
  ctx.fillText('DIA mmHg', 28, 222);

  ctx.fillStyle = palette.lcdText;
  ctx.font = '700 84px "JetBrains Mono", monospace';
  const sbpText = opts.sbp != null ? String(opts.sbp) : '---';
  const dbpText = opts.dbp != null ? String(opts.dbp) : '---';
  ctx.fillText(sbpText, 28, 182);
  ctx.fillText(dbpText, 28, 294);

  // Pulse pill on right
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.beginPath();
  ctx.roundRect(w - 154, 104, 128, 92, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(8, 51, 68, 0.14)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.font = '700 18px Figtree, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PUL /MIN', w - 90, 134);

  ctx.fillStyle = palette.accentHex;
  ctx.font = '700 44px "JetBrains Mono", monospace';
  ctx.fillText(opts.pulse != null ? String(opts.pulse) : '--', w - 90, 180);

  // Reliability bar inside LCD
  const barX = 28;
  const barY = h - 48;
  const barW = w - 56;
  const pct = Math.max(0, Math.min(1, opts.reliability));

  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(15, 23, 42, 0.62)';
  ctx.font = '700 18px Figtree, system-ui, sans-serif';
  ctx.fillText(`TRUST PRIOR ${Math.round(pct * 100)}%`, barX, barY - 12);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.12)';
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, 18, 9);
  ctx.fill();

  ctx.fillStyle = palette.accentHex;
  ctx.beginPath();
  ctx.roundRect(barX, barY, Math.max(18, barW * pct), 18, 9);
  ctx.fill();

  // Diagonal subtle glass reflection
  const glare = ctx.createLinearGradient(0, 0, w * 0.7, h * 0.6);
  glare.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
  glare.addColorStop(0.5, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = glare;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w * 0.52, 0);
  ctx.lineTo(w * 0.22, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();
}

export const Monitor3DScene: React.FC<Monitor3DSceneProps> = ({
  monitorId,
  sbp = null,
  dbp = null,
  pulse = null,
  reliability = 0.95,
  tone = 'cyan',
  statusLabel = 'READY',
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef({
    monitorId,
    sbp,
    dbp,
    pulse,
    reliability,
    tone,
    statusLabel,
  });
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textureRef = useRef<THREE.CanvasTexture | null>(null);
  const ringMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const ring2MatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const ledMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const particlesMatRef = useRef<THREE.PointsMaterial | null>(null);
  const glowLightRef = useRef<THREE.PointLight | null>(null);

  // Sync live props into the 3D scene without rebuilding WebGL context
  useEffect(() => {
    stateRef.current = { monitorId, sbp, dbp, pulse, reliability, tone, statusLabel };
    const palette = TONE_COLORS[tone];

    if (canvasRef.current && textureRef.current) {
      drawLcdCanvas(canvasRef.current, stateRef.current);
      textureRef.current.needsUpdate = true;
    }
    if (ringMatRef.current) {
      ringMatRef.current.color.setHex(palette.ring);
      ringMatRef.current.emissive.setHex(palette.ring);
    }
    if (ring2MatRef.current) {
      ring2MatRef.current.color.setHex(palette.glow);
    }
    if (ledMatRef.current) {
      ledMatRef.current.color.setHex(palette.ring);
      ledMatRef.current.emissive.setHex(palette.ring);
    }
    if (particlesMatRef.current) {
      particlesMatRef.current.color.setHex(palette.glow);
    }
    if (glowLightRef.current) {
      glowLightRef.current.color.setHex(palette.glow);
    }
  }, [monitorId, sbp, dbp, pulse, reliability, tone, statusLabel]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let cleanupScene: (() => void) | null = null;

    // Defer WebGL creation by one frame so tab/device switches paint instantly on mobile
    const bootTimer = window.setTimeout(() => {
      if (disposed || !containerRef.current) return;

      const prefersReducedMotion =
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

      const width = container.clientWidth || 320;
      const height = container.clientHeight || 260;

      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.35 : 2));
      renderer.setSize(width, height);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.domElement.setAttribute('role', 'img');
      renderer.domElement.setAttribute(
        'aria-label',
        'Interactive 3D blood pressure monitor showing live reading and Bayesian trust rings. Drag to rotate.',
      );
      renderer.domElement.style.cursor = 'grab';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 100);
    camera.position.set(0, 0.15, 6.2);

    // Lighting — crisp studio healthcare rig
    const ambient = new THREE.AmbientLight(0xe0f2fe, 1.35);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.1);
    keyLight.position.set(4, 6, 5);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x67e8f9, 1.2);
    rimLight.position.set(-5, 2, -4);
    scene.add(rimLight);

    const palette = TONE_COLORS[stateRef.current.tone];
    const glowLight = new THREE.PointLight(palette.glow, 2.2, 9);
    glowLight.position.set(0, 0.2, 2.8);
    scene.add(glowLight);
    glowLightRef.current = glowLight;

    // Master group for floating + interactive drag rotation
    const root = new THREE.Group();
    scene.add(root);

    const deviceGroup = new THREE.Group();
    root.add(deviceGroup);

    // Rounded device body (extruded rounded rectangle)
    const bodyShape = new THREE.Shape();
    const bw = 2.05;
    const bh = 2.65;
    const r = 0.3;
    bodyShape.moveTo(-bw / 2 + r, -bh / 2);
    bodyShape.lineTo(bw / 2 - r, -bh / 2);
    bodyShape.quadraticCurveTo(bw / 2, -bh / 2, bw / 2, -bh / 2 + r);
    bodyShape.lineTo(bw / 2, bh / 2 - r);
    bodyShape.quadraticCurveTo(bw / 2, bh / 2, bw / 2 - r, bh / 2);
    bodyShape.lineTo(-bw / 2 + r, bh / 2);
    bodyShape.quadraticCurveTo(-bw / 2, bh / 2, -bw / 2, bh / 2 - r);
    bodyShape.lineTo(-bw / 2, -bh / 2 + r);
    bodyShape.quadraticCurveTo(-bw / 2, -bh / 2, -bw / 2 + r, -bh / 2);

    const bodyGeom = new THREE.ExtrudeGeometry(bodyShape, {
      depth: 0.42,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.07,
      bevelSegments: isMobile ? 3 : 5,
    });
    bodyGeom.center();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      metalness: 0.1,
      roughness: 0.22,
    });
    const bodyMesh = new THREE.Mesh(bodyGeom, bodyMat);
    deviceGroup.add(bodyMesh);

    // Dark recessed bezel around LCD
    const bezelGeom = new THREE.BoxGeometry(1.78, 1.88, 0.08);
    const bezelMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.35,
      roughness: 0.32,
    });
    const bezelMesh = new THREE.Mesh(bezelGeom, bezelMat);
    bezelMesh.position.set(0, 0.24, 0.28);
    deviceGroup.add(bezelMesh);

    // Live LCD screen texture
    const lcdCanvas = document.createElement('canvas');
    lcdCanvas.width = 512;
    lcdCanvas.height = 384;
    drawLcdCanvas(lcdCanvas, stateRef.current);
    canvasRef.current = lcdCanvas;

    const lcdTexture = new THREE.CanvasTexture(lcdCanvas);
    lcdTexture.colorSpace = THREE.SRGBColorSpace;
    lcdTexture.anisotropy = 4;
    textureRef.current = lcdTexture;

    const lcdGeom = new THREE.PlaneGeometry(1.62, 1.66);
    const lcdMat = new THREE.MeshBasicMaterial({ map: lcdTexture });
    const lcdMesh = new THREE.Mesh(lcdGeom, lcdMat);
    lcdMesh.position.set(0, 0.24, 0.325);
    deviceGroup.add(lcdMesh);

    // Tactile glowing START / TRUST button at bottom
    const btnGeom = new THREE.CylinderGeometry(0.22, 0.24, 0.1, 32);
    btnGeom.rotateX(Math.PI / 2);
    const ledMat = new THREE.MeshStandardMaterial({
      color: palette.ring,
      emissive: palette.ring,
      emissiveIntensity: 0.55,
      metalness: 0.25,
      roughness: 0.25,
    });
    ledMatRef.current = ledMat;
    const btnMesh = new THREE.Mesh(btnGeom, ledMat);
    btnMesh.position.set(0.46, -0.94, 0.29);
    deviceGroup.add(btnMesh);

    // Memory / small side button
    const memGeom = new THREE.CylinderGeometry(0.12, 0.13, 0.08, 24);
    memGeom.rotateX(Math.PI / 2);
    const memMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.4, roughness: 0.3 });
    const memMesh = new THREE.Mesh(memGeom, memMat);
    memMesh.position.set(-0.48, -0.94, 0.28);
    deviceGroup.add(memMesh);

    // Cuff connector nozzle on left edge
    const nozzleGeom = new THREE.CylinderGeometry(0.12, 0.12, 0.26, 20);
    nozzleGeom.rotateZ(Math.PI / 2);
    const nozzleMesh = new THREE.Mesh(nozzleGeom, bezelMat);
    nozzleMesh.position.set(-1.14, 0.35, 0);
    deviceGroup.add(nozzleMesh);

    // Outer Bayesian orbital trust ring 1
    const ringGeom = new THREE.TorusGeometry(2.12, 0.042, 16, 72);
    const ringMat = new THREE.MeshStandardMaterial({
      color: palette.ring,
      emissive: palette.ring,
      emissiveIntensity: 0.45,
      metalness: 0.4,
      roughness: 0.18,
      transparent: true,
      opacity: 0.88,
    });
    ringMatRef.current = ringMat;
    const ring1 = new THREE.Mesh(ringGeom, ringMat);
    ring1.rotation.set(1.18, 0.22, 0);
    root.add(ring1);

    // Outer subtle telemetry ring 2
    const ring2Geom = new THREE.TorusGeometry(2.42, 0.018, 12, 96);
    const ring2Mat = new THREE.MeshBasicMaterial({
      color: palette.glow,
      transparent: true,
      opacity: 0.48,
    });
    ring2MatRef.current = ring2Mat;
    const ring2 = new THREE.Mesh(ring2Geom, ring2Mat);
    ring2.rotation.set(-1.05, 0.55, 0.2);
    root.add(ring2);

    // Ambient floating verification particles
    const particleCount = 46;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const radius = 2.15 + Math.random() * 1.15;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta) * 0.75;
      positions[i * 3 + 2] = radius * Math.cos(phi) * 0.7;
    }
    const pGeom = new THREE.BufferGeometry();
    pGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const pMat = new THREE.PointsMaterial({
      color: palette.glow,
      size: 0.065,
      transparent: true,
      opacity: 0.75,
    });
    particlesMatRef.current = pMat;
    const particles = new THREE.Points(pGeom, pMat);
    root.add(particles);

    // Pointer + Touch drag interaction
    let isDragging = false;
    let prevX = 0;
    let prevY = 0;
    let targetRotY = -0.22;
    let targetRotX = 0.08;
    let currentRotY = -0.22;
    let currentRotX = 0.08;

    const startDrag = (x: number, y: number) => {
      isDragging = true;
      prevX = x;
      prevY = y;
      renderer.domElement.style.cursor = 'grabbing';
    };

    const moveDrag = (x: number, y: number) => {
      if (!isDragging) return;
      const dx = x - prevX;
      const dy = y - prevY;
      prevX = x;
      prevY = y;
      targetRotY += dx * 0.011;
      targetRotX = Math.max(-0.55, Math.min(0.55, targetRotX + dy * 0.008));
    };

    const endDrag = () => {
      isDragging = false;
      renderer.domElement.style.cursor = 'grab';
    };

    const onMouseDown = (e: MouseEvent) => startDrag(e.clientX, e.clientY);
    const onMouseMove = (e: MouseEvent) => moveDrag(e.clientX, e.clientY);
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches[0]) {
        startDrag(e.touches[0].clientX, e.touches[0].clientY);
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches[0] && isDragging) {
        e.preventDefault();
        moveDrag(e.touches[0].clientX, e.touches[0].clientY);
      }
    };

    const dom = renderer.domElement;
    dom.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', endDrag);
    dom.addEventListener('touchstart', onTouchStart, { passive: true });
    dom.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', endDrag);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 320;
      const h = container.clientHeight || 260;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    const clock = new THREE.Clock();
    let rafId = 0;
    let isVisible = true;

    const animate = () => {
      if (!isVisible) {
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      if (!prefersReducedMotion) {
        if (!isDragging) {
          targetRotY = -0.22 + Math.sin(t * 0.55) * 0.24;
          targetRotX = 0.08 + Math.cos(t * 0.42) * 0.07;
        }
        deviceGroup.position.y = Math.sin(t * 1.45) * 0.1;
        ring1.rotation.z = t * 0.32;
        ring2.rotation.z = -t * 0.22;
        particles.rotation.y = t * 0.14;
        ledMat.emissiveIntensity = 0.42 + Math.sin(t * 3.1) * 0.22;
      }

      currentRotY += (targetRotY - currentRotY) * 0.08;
      currentRotX += (targetRotX - currentRotX) * 0.08;
      deviceGroup.rotation.y = currentRotY;
      deviceGroup.rotation.x = currentRotX;

      renderer.render(scene, camera);
    };

    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries[0]?.isIntersecting ?? true;
        isVisible = vis;
        if (vis && rafId === 0) animate();
      },
      { threshold: 0.05 },
    );
    io.observe(container);
    animate();

      cleanupScene = () => {
        if (rafId) cancelAnimationFrame(rafId);
        io.disconnect();
        resizeObserver.disconnect();
        dom.removeEventListener('mousedown', onMouseDown);
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', endDrag);
        dom.removeEventListener('touchstart', onTouchStart);
        dom.removeEventListener('touchmove', onTouchMove);
        window.removeEventListener('touchend', endDrag);

        bodyGeom.dispose();
        bodyMat.dispose();
        bezelGeom.dispose();
        bezelMat.dispose();
        lcdGeom.dispose();
        lcdMat.dispose();
        lcdTexture.dispose();
        btnGeom.dispose();
        ledMat.dispose();
        memGeom.dispose();
        memMat.dispose();
        nozzleGeom.dispose();
        ringGeom.dispose();
        ringMat.dispose();
        ring2Geom.dispose();
        ring2Mat.dispose();
        pGeom.dispose();
        pMat.dispose();
        renderer.dispose();
        if (dom.parentNode === container) {
          container.removeChild(dom);
        }
      };
    }, 16);

    return () => {
      disposed = true;
      window.clearTimeout(bootTimer);
      cleanupScene?.();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className={`relative select-none touch-pan-y ${className}`}
      title="Drag to rotate 3D BP monitor"
    />
  );
};
