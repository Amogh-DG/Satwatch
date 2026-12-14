import * as THREE from 'three';

// On-screen length of the selected satellite's icon in pixels
export const SELECTION_ICON_PX = 42;

// Flat satellite silhouette as [left, bottom, right, top] rectangles, 1 unit long
const RECTANGLES = [
  [-0.1, -0.13, 0.1, 0.13], // body
  [-0.2, -0.025, 0.2, 0.025], // struts
  [-0.5, -0.12, -0.18, 0.12], // solar panels
  [0.18, -0.12, 0.5, 0.12],
  [-0.025, -0.23, 0.025, -0.13], // antenna
  [-0.1, -0.28, 0.1, -0.23]
];

/** The satellite shape shared by all markers. "grow" widens every part, for an outline. */
export function createSatelliteGeometry(grow = 0): THREE.BufferGeometry {
  const positions = RECTANGLES.flatMap(([left, bottom, right, top]) => {
    const l = left - grow;
    const b = bottom - grow;
    const r = right + grow;
    const t = top + grow;
    return [l, b, 0, r, b, 0, r, t, 0, l, b, 0, r, t, 0, l, t, 0];
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.rotateZ(Math.PI / 4);
  return geometry;
}

function createSilhouette(color: number, grow: number, renderOrder: number): THREE.Mesh {
  // "transparent" puts it in the same render pass as the trail and altitude line, so it can cover them
  const material = new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true });
  const mesh = new THREE.Mesh(createSatelliteGeometry(grow), material);
  mesh.renderOrder = renderOrder;
  mesh.frustumCulled = false;
  return mesh;
}

/** Larger, outlined icon that replaces the selected satellite's normal marker. */
export function createSelectionIcon(): THREE.Group {
  const icon = new THREE.Group();
  icon.name = 'SelectionIcon';
  icon.add(createSilhouette(0x15171A, 0.05, 999)); // charcoal outline, separates it from lines behind
  icon.add(createSilhouette(0xE8A33D, 0, 1000));
  icon.visible = false;
  return icon;
}
