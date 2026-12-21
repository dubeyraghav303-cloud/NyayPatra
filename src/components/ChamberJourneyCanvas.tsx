import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface PracticeJourneyCanvasProps {
  /** Normalized scroll progress 0..1 updated on scroll without React re-renders */
  scrollProgressRef: React.MutableRefObject<number>;
}

/**
 * Full-bleed Pure Light Mode Three.js scroll-driven 3D architectural installation.
 * STRICT COLOR DISCIPLINE: Zero violet, zero blue, zero cool slate-black.
 * Built exclusively with Archival Carbon (#141413), Mineral Graphite (#8A8A82),
 * Burnished Brass (#9A7B4F / #C6A46C), Seal Vermilion (#8C1D18), and Archival Paper (#FFFFFF / #F7F7F5).
 */
export const ChamberJourneyCanvas: React.FC<PracticeJourneyCanvasProps> = ({
  scrollProgressRef,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0xffffff, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xffffff);
    scene.fog = new THREE.Fog(0xffffff, 12, 46);

    const isPortrait = width / Math.max(1, height) < 0.85;
    const camera = new THREE.PerspectiveCamera(isPortrait ? 52 : 40, width / height, 0.1, 125);

    // Warm gallery studio lighting (zero cool blue tint)
    const ambientLight = new THREE.AmbientLight(0xfffefa, 0.96);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xfffaf0, 1.25);
    keyLight.position.set(9, 15, 11);
    scene.add(keyLight);

    const brassRimLight = new THREE.DirectionalLight(0xf3ece0, 0.78);
    brassRimLight.position.set(-11, -3, -12);
    scene.add(brassRimLight);

    // Architectural Materials — Strictly Carbon, Mineral Stone, Burnished Brass & Seal Vermilion
    const carbonLineMat = new THREE.LineBasicMaterial({
      color: 0x181816,
      transparent: true,
      opacity: 0.44,
    });
    const mineralLineMat = new THREE.LineBasicMaterial({
      color: 0xd1d1ca,
      transparent: true,
      opacity: 0.78,
    });
    const brassLineMat = new THREE.LineBasicMaterial({
      color: 0x9a7b4f,
      transparent: true,
      opacity: 0.68,
    });
    const vermilionLineMat = new THREE.LineBasicMaterial({
      color: 0x8c1d18,
      transparent: true,
      opacity: 0.72,
    });
    const vermilionThreadMat = new THREE.MeshStandardMaterial({
      color: 0x8c1d18,
      roughness: 0.36,
      metalness: 0.14,
    });
    const carbonSolidMat = new THREE.MeshStandardMaterial({
      color: 0x181816,
      roughness: 0.42,
      metalness: 0.18,
    });
    const burnishedBrassMat = new THREE.MeshStandardMaterial({
      color: 0xa68452,
      roughness: 0.28,
      metalness: 0.64,
    });
    const paperMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const vellumMat = new THREE.MeshStandardMaterial({
      color: 0xf7f7f5,
      roughness: 0.9,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });

    const disposables: Array<{ dispose: () => void }> = [
      carbonLineMat,
      mineralLineMat,
      brassLineMat,
      vermilionLineMat,
      vermilionThreadMat,
      carbonSolidMat,
      burnishedBrassMat,
      paperMat,
      vellumMat,
    ];

    // =========================================================================
    // 1. Continuous Judicial File-Binding Thread & Brass Parallel Rail
    // =========================================================================
    const threadCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-4.2, -1.5, 8),
      new THREE.Vector3(2.5, -0.25, -2),
      new THREE.Vector3(3.7, 0.95, -14),
      new THREE.Vector3(-2.7, -0.4, -24),
      new THREE.Vector3(-3.3, 1.05, -36),
      new THREE.Vector3(2.8, 0.2, -48),
      new THREE.Vector3(3.1, -0.65, -60),
      new THREE.Vector3(-1.8, 0.5, -72),
      new THREE.Vector3(0.0, 0.0, -86),
    ]);

    const threadGeo = new THREE.TubeGeometry(threadCurve, 280, 0.036, 12, false);
    const threadMesh = new THREE.Mesh(threadGeo, vermilionThreadMat);
    scene.add(threadMesh);
    disposables.push(threadGeo);

    const brassRailPoints = threadCurve
      .getPoints(240)
      .map((p) => new THREE.Vector3(p.x + 0.24, p.y - 0.14, p.z));
    const brassRailGeo = new THREE.BufferGeometry().setFromPoints(brassRailPoints);
    scene.add(new THREE.Line(brassRailGeo, brassLineMat));
    disposables.push(brassRailGeo);

    // =========================================================================
    // 2. Waypoint 1 (z = -2.5): Precision Brass & Carbon Chronometer Balance
    // =========================================================================
    const heroGroup = new THREE.Group();
    heroGroup.position.set(2.85, 0.12, -2.6);
    scene.add(heroGroup);

    const outerRingGeo = new THREE.TorusGeometry(2.62, 0.013, 14, 120);
    const outerRing = new THREE.Mesh(outerRingGeo, carbonSolidMat);
    heroGroup.add(outerRing);
    disposables.push(outerRingGeo);

    // 72 precision degree ticks around the outer dial in burnished brass
    const tickVertices: number[] = [];
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const rInner = i % 6 === 0 ? 2.38 : 2.48;
      const rOuter = 2.58;
      tickVertices.push(
        Math.cos(a) * rInner,
        Math.sin(a) * rInner,
        0,
        Math.cos(a) * rOuter,
        Math.sin(a) * rOuter,
        0,
      );
    }
    const tickGeo = new THREE.BufferGeometry();
    tickGeo.setAttribute('position', new THREE.Float32BufferAttribute(tickVertices, 3));
    const tickDial = new THREE.LineSegments(tickGeo, brassLineMat);
    heroGroup.add(tickDial);
    disposables.push(tickGeo);

    const midRingGeo = new THREE.TorusGeometry(1.94, 0.012, 12, 96);
    const midRing = new THREE.Mesh(midRingGeo, burnishedBrassMat);
    midRing.rotation.x = Math.PI * 0.32;
    midRing.rotation.y = Math.PI * 0.22;
    heroGroup.add(midRing);
    disposables.push(midRingGeo);

    const innerRingGeo = new THREE.TorusGeometry(1.22, 0.011, 12, 84);
    const innerRing = new THREE.Mesh(innerRingGeo, vermilionThreadMat);
    innerRing.rotation.x = -Math.PI * 0.4;
    heroGroup.add(innerRing);
    disposables.push(innerRingGeo);

    const pillarGeo = new THREE.CylinderGeometry(0.018, 0.022, 3.3, 16);
    const pillar = new THREE.Mesh(pillarGeo, carbonSolidMat);
    heroGroup.add(pillar);
    disposables.push(pillarGeo);

    const fulcrumGeo = new THREE.OctahedronGeometry(0.09, 0);
    const fulcrum = new THREE.Mesh(fulcrumGeo, burnishedBrassMat);
    fulcrum.position.y = 0.86;
    heroGroup.add(fulcrum);
    disposables.push(fulcrumGeo);

    const beamGeo = new THREE.BoxGeometry(2.68, 0.028, 0.028);
    const beam = new THREE.Mesh(beamGeo, burnishedBrassMat);
    beam.position.y = 0.86;
    heroGroup.add(beam);
    disposables.push(beamGeo);

    const panGeo = new THREE.CylinderGeometry(0.46, 0.34, 0.036, 28);
    const panEdgeGeo = new THREE.EdgesGeometry(panGeo);
    const leftPan = new THREE.Mesh(panGeo, vellumMat);
    leftPan.position.set(-1.18, -0.15, 0);
    leftPan.add(new THREE.LineSegments(panEdgeGeo, brassLineMat));
    heroGroup.add(leftPan);

    const rightPan = new THREE.Mesh(panGeo, vellumMat);
    rightPan.position.set(1.18, -0.15, 0);
    rightPan.add(new THREE.LineSegments(panEdgeGeo, brassLineMat));
    heroGroup.add(rightPan);
    disposables.push(panGeo, panEdgeGeo);

    // =========================================================================
    // Helper: Build Multi-Sheet Calibrated 8.5 x 14 Legal Dossier Folio
    // =========================================================================
    const buildLegalFolio = (scale = 1): THREE.Group => {
      const g = new THREE.Group();
      const w = 1.7 * scale;
      const h = 2.8 * scale;

      const sheetGeo = new THREE.PlaneGeometry(w, h);
      const backing = new THREE.Mesh(sheetGeo, vellumMat);
      backing.position.set(0.04 * scale, -0.04 * scale, -0.025);
      g.add(backing);

      const sheet = new THREE.Mesh(sheetGeo, paperMat);
      g.add(sheet);

      const borderGeo = new THREE.EdgesGeometry(sheetGeo);
      g.add(new THREE.LineSegments(borderGeo, carbonLineMat));
      disposables.push(sheetGeo, borderGeo);

      // 1.5" double binding margin rule
      const marginX = -w / 2 + w * 0.1765;
      const m1Geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(marginX, -h / 2, 0.006),
        new THREE.Vector3(marginX, h / 2, 0.006),
      ]);
      const m2Geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(marginX - 0.028 * scale, -h / 2, 0.006),
        new THREE.Vector3(marginX - 0.028 * scale, h / 2, 0.006),
      ]);
      g.add(new THREE.Line(m1Geo, vermilionLineMat));
      g.add(new THREE.Line(m2Geo, brassLineMat));
      disposables.push(m1Geo, m2Geo);

      for (let i = 0; i < 8; i++) {
        const y = h * 0.34 - i * (h * 0.085);
        const lineW = i === 0 ? w * 0.44 : w * (0.56 + ((i * 7) % 15) * 0.01);
        const lGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(marginX + 0.12 * scale, y, 0.006),
          new THREE.Vector3(marginX + 0.12 * scale + lineW, y, 0.006),
        ]);
        g.add(new THREE.Line(lGeo, i === 0 ? carbonLineMat : mineralLineMat));
        disposables.push(lGeo);
      }

      return g;
    };

    // =========================================================================
    // 3. Waypoint 2 (z = -17..-28): Cause-List Legal Folios
    // =========================================================================
    const folioFleet: Array<{ group: THREE.Group; baseY: number; phase: number }> = [];
    const folioPositions: Array<[number, number, number, number, number]> = [
      [-3.15, 0.62, -17, 0.11, 0.38],
      [2.85, -0.4, -21, -0.08, -0.42],
      [-2.45, -0.7, -25, 0.09, 0.28],
      [3.3, 0.85, -28, -0.06, -0.32],
    ];
    folioPositions.forEach(([x, y, z, rx, ry], idx) => {
      const folio = buildLegalFolio(0.84);
      folio.position.set(x, y, z);
      folio.rotation.set(rx, ry, 0);
      scene.add(folio);
      folioFleet.push({ group: folio, baseY: y, phase: idx * 1.3 });
    });

    // =========================================================================
    // 4. Waypoint 3 (z = -42): Helical Statutory Concordance Monument (IPC <-> BNS)
    // =========================================================================
    const concordanceGroup = new THREE.Group();
    concordanceGroup.position.set(0, 0, -42);
    scene.add(concordanceGroup);

    const barGeo = new THREE.BoxGeometry(0.88, 0.072, 0.12);
    const barEdgeGeo = new THREE.EdgesGeometry(barGeo);
    disposables.push(barGeo, barEdgeGeo);

    for (let i = 0; i < 14; i++) {
      const y = (i - 6.5) * 0.39;
      const angle = i * 0.25;
      const radius = 2.68;
      const x1 = Math.cos(angle) * radius;
      const z1 = Math.sin(angle) * radius * 1.38;
      const x2 = -x1;
      const z2 = -z1;

      const oldNode = new THREE.Mesh(barGeo, vellumMat);
      oldNode.position.set(x1, y, z1);
      oldNode.add(new THREE.LineSegments(barEdgeGeo, carbonLineMat));
      concordanceGroup.add(oldNode);

      const newNode = new THREE.Mesh(
        barGeo,
        i % 4 === 0 ? vermilionThreadMat : i % 2 === 0 ? burnishedBrassMat : carbonSolidMat,
      );
      newNode.position.set(x2, y, z2);
      concordanceGroup.add(newNode);

      const bridgeGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x1, y, z1),
        new THREE.Vector3(x2, y, z2),
      ]);
      concordanceGroup.add(new THREE.Line(bridgeGeo, i % 3 === 0 ? brassLineMat : mineralLineMat));
      disposables.push(bridgeGeo);
    }

    // =========================================================================
    // 5. Waypoint 4 (z = -60): Calibrated Foolscap Sheet & Brass Vernier Ring
    // =========================================================================
    const studioSheet = buildLegalFolio(1.4);
    studioSheet.position.set(-3.6, 0.1, -60);
    studioSheet.rotation.set(0.05, 0.48, -0.02);
    scene.add(studioSheet);

    const calibRingGeo = new THREE.TorusGeometry(2.65, 0.012, 12, 100);
    const calibRing = new THREE.Mesh(calibRingGeo, burnishedBrassMat);
    calibRing.position.set(-3.6, 0.1, -60.6);
    calibRing.rotation.y = 0.48;
    scene.add(calibRing);
    disposables.push(calibRingGeo);

    // =========================================================================
    // 6. Waypoint 5 (z = -83): Archival Vault Aperture Rings
    // =========================================================================
    const portalGroup = new THREE.Group();
    portalGroup.position.set(0, 0.15, -83);
    scene.add(portalGroup);

    [1.6, 2.5, 3.5, 4.6].forEach((r, idx) => {
      const rg = new THREE.TorusGeometry(r, idx === 0 ? 0.02 : 0.011, 12, 96);
      const rm = new THREE.Mesh(
        rg,
        idx === 0 ? burnishedBrassMat : idx === 1 ? vermilionThreadMat : carbonSolidMat,
      );
      rm.position.z = -idx * 1.15;
      portalGroup.add(rm);
      disposables.push(rg);
    });

    // =========================================================================
    // 7. Architectural Mineral Floor Grid & Warm Brass Motes (Zero Blue)
    // =========================================================================
    const gridHelper = new THREE.GridHelper(130, 56, 0xd4d4cd, 0xf2f2ee);
    gridHelper.position.set(0, -3.4, -40);
    scene.add(gridHelper);

    const particleCount = 300;
    const particlePositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const seed = (i + 1) * 12.9898;
      particlePositions[i * 3] = Math.sin(seed * 1.7) * 9.5;
      particlePositions[i * 3 + 1] = Math.cos(seed * 2.3) * 4.5;
      particlePositions[i * 3 + 2] = 6 - (i / particleCount) * 96;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: 0xa68452,
      size: 0.05,
      transparent: true,
      opacity: 0.45,
    });
    scene.add(new THREE.Points(particleGeo, particleMat));
    disposables.push(particleGeo, particleMat);

    // =========================================================================
    // 8. Camera Spline + Scroll-Velocity Damped Banking
    // =========================================================================
    const cameraCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.6, 0.4, 8.2),
      new THREE.Vector3(0.4, 0.35, -10),
      new THREE.Vector3(-0.5, 0.25, -31),
      new THREE.Vector3(0.9, 0.35, -52),
      new THREE.Vector3(0.0, 0.2, -73),
    ]);

    const lookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.15, 0.05, -2.5),
      new THREE.Vector3(0.0, 0.0, -22),
      new THREE.Vector3(0.0, 0.0, -43),
      new THREE.Vector3(-1.2, 0.05, -61),
      new THREE.Vector3(0.0, 0.15, -84),
    ]);

    let smoothProgress = Math.max(0, Math.min(1, scrollProgressRef.current));
    let targetMouseX = 0;
    let targetMouseY = 0;
    let smoothMouseX = 0;
    let smoothMouseY = 0;

    const handlePointerMove = (e: PointerEvent) => {
      targetMouseX = (e.clientX / window.innerWidth - 0.5) * 2;
      targetMouseY = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.fov = w / Math.max(1, h) < 0.85 ? 52 : 40;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();

      const targetP = Math.max(0, Math.min(1, scrollProgressRef.current));
      const velocity = targetP - smoothProgress;
      smoothProgress += velocity * (prefersReducedMotion ? 0.35 : 0.065);

      smoothMouseX += (targetMouseX - smoothMouseX) * 0.05;
      smoothMouseY += (targetMouseY - smoothMouseY) * 0.05;

      const camPos = cameraCurve.getPointAt(smoothProgress);
      const lookTarget = lookCurve.getPointAt(smoothProgress);

      camera.position.set(
        camPos.x + smoothMouseX * 0.42,
        camPos.y - smoothMouseY * 0.22,
        camPos.z,
      );
      camera.lookAt(lookTarget);
      if (!prefersReducedMotion) {
        camera.rotation.z += velocity * -0.45;
      }

      if (!prefersReducedMotion) {
        outerRing.rotation.z = elapsed * 0.09;
        tickDial.rotation.z = -elapsed * 0.05;
        midRing.rotation.y = Math.PI * 0.22 + elapsed * 0.18;
        innerRing.rotation.z = -elapsed * 0.15;
        beam.rotation.z = Math.sin(elapsed * 0.65) * 0.04;
        leftPan.position.y = -0.15 - Math.sin(elapsed * 0.65) * 0.045;
        rightPan.position.y = -0.15 + Math.sin(elapsed * 0.65) * 0.045;

        folioFleet.forEach((f) => {
          f.group.position.y = f.baseY + Math.sin(elapsed * 0.75 + f.phase) * 0.12;
        });

        concordanceGroup.rotation.y = elapsed * 0.1 + smoothProgress * 2.3;
        studioSheet.position.y = 0.1 + Math.sin(elapsed * 0.8) * 0.09;
        calibRing.rotation.z = elapsed * 0.1;
        portalGroup.rotation.z = -elapsed * 0.07;
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('resize', handleResize);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [scrollProgressRef]);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-[100dvh] w-full overflow-hidden bg-white"
    />
  );
};
