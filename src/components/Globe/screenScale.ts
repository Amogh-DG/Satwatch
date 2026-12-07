import * as THREE from 'three';

const worldPosition = new THREE.Vector3();

/**
 * Scales a 1x1-unit object so it covers a fixed number of CSS pixels at any camera distance.
 * Expects the parent's and the camera's world matrices to be up to date.
 */
export function setPixelSize(object: THREE.Object3D, camera: THREE.PerspectiveCamera, pixels: number): void {
  worldPosition.copy(object.position);
  if (object.parent) worldPosition.applyMatrix4(object.parent.matrixWorld);
  const depth = -worldPosition.applyMatrix4(camera.matrixWorldInverse).z;
  const viewHeight = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.max(depth, camera.near);
  object.scale.setScalar((pixels * viewHeight) / window.innerHeight);
}
