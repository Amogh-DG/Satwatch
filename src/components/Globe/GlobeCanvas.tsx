import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Satellite, PropagatedPosition } from '../../types/satellite';
import { propagateSatellite, EARTH_RADIUS_UNITS, REAL_EARTH_RADIUS_KM } from '../../services/propagator';
import { createWireframeEarth } from './WireframeEarth';
import { createCountryBorders } from './CountryBorders';
import { createStarfield } from './Starfield';
import { SatelliteMarkersManager } from './SatelliteMarkers';
import { createSelectionIcon, SELECTION_ICON_PX } from './SelectionReticle';
import { OrbitTrailManager } from './OrbitTrail';
import { AltitudeLineManager } from './AltitudeLine';
import { CameraController } from './CameraController';
import { setPixelSize } from './screenScale';

interface GlobeCanvasProps {
  satellites: Satellite[];
  selectedSatelliteId: string | null;
  onSatelliteClick: (id: string) => void;
  onEmptyClick: () => void;
  onPositionsUpdate?: (positions: Map<string, PropagatedPosition>) => void;
}

export const GlobeCanvas: React.FC<GlobeCanvasProps> = ({
  satellites,
  selectedSatelliteId,
  onSatelliteClick,
  onEmptyClick,
  onPositionsUpdate
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const badgeRef = useRef<HTMLDivElement>(null);
  const altTextRef = useRef<HTMLSpanElement>(null);
  const radiiTextRef = useRef<HTMLSpanElement>(null);

  const satellitesRef = useRef<Satellite[]>(satellites);
  satellitesRef.current = satellites;

  const selectedSatelliteIdRef = useRef<string | null>(selectedSatelliteId);
  selectedSatelliteIdRef.current = selectedSatelliteId;

  const onSatelliteClickRef = useRef(onSatelliteClick);
  onSatelliteClickRef.current = onSatelliteClick;

  const onEmptyClickRef = useRef(onEmptyClick);
  onEmptyClickRef.current = onEmptyClick;

  const onPositionsUpdateRef = useRef(onPositionsUpdate);
  onPositionsUpdateRef.current = onPositionsUpdate;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // 1. Scene, Camera, Renderer
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x15171A); // Charcoal

    const camera = new THREE.PerspectiveCamera(
      45,
      window.innerWidth / window.innerHeight,
      1.0,
      1000
    );
    camera.position.set(0, 0, CameraController.DEFAULT_ZOOM);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    container.appendChild(renderer.domElement);

    // 2. Scene Elements
    const starfield = createStarfield();
    scene.add(starfield);

    // Rotating globe container (contains wireframe Earth + country borders + satellite markers + selection icon + orbit trail + altitude line)
    const globePivot = new THREE.Group();
    globePivot.name = 'GlobePivot';
    scene.add(globePivot);

    const wireframeEarth = createWireframeEarth();
    globePivot.add(wireframeEarth);

    const countryBorders = createCountryBorders();
    globePivot.add(countryBorders);

    const markersManager = new SatelliteMarkersManager();
    globePivot.add(markersManager.group);

    // Selection icon, orbit trail, and relative altitude line
    const selectionIcon = createSelectionIcon();
    globePivot.add(selectionIcon);

    const orbitTrailManager = new OrbitTrailManager();
    globePivot.add(orbitTrailManager.line);

    const altitudeLineManager = new AltitudeLineManager();
    globePivot.add(altitudeLineManager.group);

    // Camera controller for smooth adaptive distance, centering, and tracking
    const cameraController = new CameraController(globePivot, camera);

    // 3. User Drag & Click Interaction
    // Listens on the canvas only, so the panel and telemetry card never move or deselect anything
    const canvas = renderer.domElement;
    canvas.style.touchAction = 'none';
    let isDragging = false;
    let previousPointer = { x: 0, y: 0 };
    let dragDistance = 0;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 || !e.isPrimary) return;
      canvas.setPointerCapture(e.pointerId); // keep receiving the drag over UI or outside the window
      isDragging = true;
      dragDistance = 0;
      previousPointer = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging || !e.isPrimary) return;
      const deltaX = e.clientX - previousPointer.x;
      const deltaY = e.clientY - previousPointer.y;
      dragDistance += Math.abs(deltaX) + Math.abs(deltaY);
      cameraController.drag(deltaX, deltaY);
      previousPointer = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging || !e.isPrimary) return;
      isDragging = false;
      if (dragDistance >= 6) return;

      // Clicked without dragging: select the satellite under the cursor, or deselect on empty space
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2(
        (e.clientX / window.innerWidth) * 2 - 1,
        -(e.clientY / window.innerHeight) * 2 + 1
      );
      raycaster.setFromCamera(pointer, camera);

      // Ignore satellites hidden behind the Earth
      const earthHit = raycaster.ray.intersectSphere(
        new THREE.Sphere(new THREE.Vector3(), EARTH_RADIUS_UNITS),
        new THREE.Vector3()
      );
      const earthDistance = earthHit ? earthHit.distanceTo(raycaster.ray.origin) : Infinity;
      const hit = raycaster
        .intersectObjects(markersManager.getRaycastTargets(), false)
        .find((h) => h.distance < earthDistance);

      if (hit) {
        onSatelliteClickRef.current(hit.object.userData.satelliteId as string);
      } else {
        onEmptyClickRef.current();
      }
    };

    const onPointerCancel = () => {
      isDragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      cameraController.zoom(e.deltaY);
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerCancel);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    // 4. Resize Handler
    const onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', onResize);

    // 5. Continuous 60 FPS Render & SGP4 Calculation Loop
    let animationFrameId: number;
    let previousFrameMs = performance.now();

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);

      const frameMs = performance.now();
      const deltaSeconds = Math.min((frameMs - previousFrameMs) / 1000, 0.5);
      previousFrameMs = frameMs;

      // SGP4 recalculation from real-time clock
      const now = new Date();
      const currentSatellites = satellitesRef.current;
      markersManager.updateSatellites(currentSatellites);

      const positionsMap = new Map<string, PropagatedPosition>();
      for (let i = 0; i < currentSatellites.length; i++) {
        const sat = currentSatellites[i];
        const pos = propagateSatellite(sat, now);
        positionsMap.set(sat.id, pos);
      }

      const activeSatId = selectedSatelliteIdRef.current;

      // Move the camera first: marker sizes and the altitude badge depend on it
      cameraController.update(
        deltaSeconds,
        isDragging,
        activeSatId,
        (activeSatId && positionsMap.get(activeSatId)?.worldPosition) || null
      );
      camera.updateMatrixWorld();
      globePivot.updateMatrixWorld();
      starfield.position.copy(camera.position); // stars are infinitely far away

      markersManager.updatePositions(positionsMap, camera, activeSatId);

      // Handle active satellite selection

      if (activeSatId) {
        const selectedSat = currentSatellites.find((s) => s.id === activeSatId) || null;
        const selectedPos = positionsMap.get(activeSatId);

        if (selectedSat && selectedPos && selectedPos.worldPosition) {
          // Place the icon at the satellite
          selectionIcon.position.set(
            selectedPos.worldPosition.x,
            selectedPos.worldPosition.y,
            selectedPos.worldPosition.z
          );

          // Billboard the icon: face camera flat-on
          const invGlobeQuat = globePivot.quaternion.clone().invert();
          selectionIcon.quaternion.copy(invGlobeQuat.multiply(camera.quaternion));
          setPixelSize(selectionIcon, camera, SELECTION_ICON_PX);
          selectionIcon.visible = true;

          // Update orbit trail behind satellite
          orbitTrailManager.updateTrail(selectedSat, now, selectedPos.worldPosition);

          // Update relative altitude distance line to Earth surface
          const midPoint = altitudeLineManager.update(selectedPos.worldPosition, camera);

          // Project altitude line midpoint to 2D screen coordinates for HUD badge
          if (midPoint && badgeRef.current && altTextRef.current && radiiTextRef.current) {
            const midVector = new THREE.Vector3(midPoint.x, midPoint.y, midPoint.z);
            midVector.applyMatrix4(globePivot.matrixWorld);
            midVector.project(camera);

            if (midVector.z > 1.0) {
              badgeRef.current.style.display = 'none';
            } else {
              const screenX = ((midVector.x + 1) * window.innerWidth) / 2;
              const screenY = ((-midVector.y + 1) * window.innerHeight) / 2;

              // Sit beside an upright line, below a sideways one, so the badge never covers the satellite
              const satScreen = selectionIcon.position.clone().applyMatrix4(globePivot.matrixWorld).project(camera);
              const lineDx = Math.abs(satScreen.x - midVector.x) * window.innerWidth;
              const lineDy = Math.abs(satScreen.y - midVector.y) * window.innerHeight;
              badgeRef.current.style.transform =
                lineDx > lineDy ? 'translate(-50%, 28px)' : 'translate(28px, -50%)';
              badgeRef.current.style.left = `${screenX}px`;
              badgeRef.current.style.top = `${screenY}px`;
              badgeRef.current.style.display = 'flex';

              const altKm = selectedPos.altitudeKm;
              if (altKm !== null && !isNaN(altKm)) {
                altTextRef.current.textContent = `${Math.round(altKm)} km`;
                radiiTextRef.current.textContent = `${(altKm / REAL_EARTH_RADIUS_KM).toFixed(2)} R⊕`;
              } else {
                altTextRef.current.textContent = '— km';
                radiiTextRef.current.textContent = '— R⊕';
              }
            }
          }
        } else {
          selectionIcon.visible = false;
          orbitTrailManager.hide();
          altitudeLineManager.hide();
          if (badgeRef.current) badgeRef.current.style.display = 'none';
        }
      } else {
        selectionIcon.visible = false;
        orbitTrailManager.hide();
        altitudeLineManager.hide();
        if (badgeRef.current) badgeRef.current.style.display = 'none';
      }

      if (onPositionsUpdateRef.current) {
        onPositionsUpdateRef.current(positionsMap);
      }

      renderer.render(scene, camera);
    };

    animationFrameId = requestAnimationFrame(animate);

    // Cleanup
    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', onResize);
      markersManager.dispose();
      orbitTrailManager.dispose();
      altitudeLineManager.dispose();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Points) {
          object.geometry.dispose();
          (object.material as THREE.Material).dispose();
        }
      });
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 w-full h-full overflow-hidden bg-charcoal cursor-grab active:cursor-grabbing select-none"
    >
      {/* Altitude & Earth radii badge, positioned by the render loop */}
      <div
        ref={badgeRef}
        className="fixed pointer-events-none z-30 bg-panel border border-hairline px-2 py-1 items-center space-x-1.5 whitespace-nowrap select-none"
        style={{
          display: 'none',
          borderRadius: 0
        }}
      >
        <span
          ref={altTextRef}
          className="font-mono text-offwhite text-xs font-medium tracking-tight"
        >
          — km
        </span>
        <span className="text-muted/60 text-xs">|</span>
        <span
          ref={radiiTextRef}
          className="font-mono text-amber text-xs font-semibold tracking-tight"
        >
          — R⊕
        </span>
      </div>
    </div>
  );
};
