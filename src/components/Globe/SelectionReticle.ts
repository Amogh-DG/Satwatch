import * as THREE from 'three';

// On-screen size in pixels, from design/Satellite-selected.png
export const RETICLE_PX = 34;

export function createSelectionReticle(): THREE.LineSegments {
  // A 1x1 unit square centered at (0, 0, 0), scaled every frame to RETICLE_PX on screen
  const halfSize = 0.5;
  const points: THREE.Vector3[] = [
    // Top border
    new THREE.Vector3(-halfSize, halfSize, 0),
    new THREE.Vector3(halfSize, halfSize, 0),
    // Right border
    new THREE.Vector3(halfSize, halfSize, 0),
    new THREE.Vector3(halfSize, -halfSize, 0),
    // Bottom border
    new THREE.Vector3(halfSize, -halfSize, 0),
    new THREE.Vector3(-halfSize, -halfSize, 0),
    // Left border
    new THREE.Vector3(-halfSize, -halfSize, 0),
    new THREE.Vector3(-halfSize, halfSize, 0),
  ];

  const geometry = new THREE.BufferGeometry().setFromPoints(points);

  const material = new THREE.LineBasicMaterial({
    color: 0xE8A33D, // Amber accent
    depthTest: false,
    transparent: true,
    opacity: 0.95
  });

  const reticle = new THREE.LineSegments(geometry, material);
  reticle.name = 'SelectionReticle';
  reticle.visible = false;
  reticle.renderOrder = 999; // Always render on top of the satellite dot
  reticle.frustumCulled = false;

  return reticle;
}
