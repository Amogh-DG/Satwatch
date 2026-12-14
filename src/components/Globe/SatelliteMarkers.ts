import * as THREE from 'three';
import { Satellite, PropagatedPosition } from '../../types/satellite';
import { setPixelSize } from './screenScale';
import { createSatelliteGeometry } from './SelectionReticle';

// On-screen sizes in pixels
const MARKER_PX = 28;
const HIT_AREA_PX = 30;
const SELECTED_HIT_AREA_PX = 40;

export interface MarkerMesh extends THREE.Mesh {
  userData: {
    satelliteId: string;
    satelliteName: string;
    [key: string]: unknown;
  };
}

export class SatelliteMarkersManager {
  public group: THREE.Group;
  private markerMap: Map<string, MarkerMesh> = new Map();
  private hitProxyMap: Map<string, THREE.Mesh> = new Map();
  private iconGeometry: THREE.BufferGeometry;
  private hitGeometry: THREE.PlaneGeometry;
  private material: THREE.MeshBasicMaterial;
  private hitMaterial: THREE.MeshBasicMaterial;

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'SatelliteMarkers';

    // Satellite icon, scaled every frame to a constant size on screen
    this.iconGeometry = createSatelliteGeometry();
    this.material = new THREE.MeshBasicMaterial({
      color: 0xE8A33D, // Amber accent
      side: THREE.DoubleSide,
      depthTest: true
    });

    // Invisible, larger hit proxy for forgiving raycast clicks
    this.hitGeometry = new THREE.PlaneGeometry(1, 1);
    this.hitMaterial = new THREE.MeshBasicMaterial({
      visible: false,
      side: THREE.DoubleSide
    });
  }

  public updateSatellites(satellites: Satellite[]): void {
    const activeIds = new Set(satellites.map(s => s.id));

    // Remove obsolete markers and hit proxies
    this.markerMap.forEach((marker, id) => {
      if (!activeIds.has(id)) {
        this.group.remove(marker);
        this.markerMap.delete(id);
      }
    });

    this.hitProxyMap.forEach((hitProxy, id) => {
      if (!activeIds.has(id)) {
        this.group.remove(hitProxy);
        this.hitProxyMap.delete(id);
      }
    });

    // Add new markers & hit proxies
    satellites.forEach(sat => {
      if (!this.markerMap.has(sat.id)) {
        const mesh = new THREE.Mesh(this.iconGeometry, this.material);
        mesh.userData = {
          satelliteId: sat.id,
          satelliteName: sat.name
        };
        mesh.renderOrder = 3;
        const marker = mesh as unknown as MarkerMesh;
        this.group.add(marker);
        this.markerMap.set(sat.id, marker);

        // Hit proxy for raycasting
        const hitMesh = new THREE.Mesh(this.hitGeometry, this.hitMaterial);
        hitMesh.userData = {
          satelliteId: sat.id,
          satelliteName: sat.name
        };
        this.group.add(hitMesh);
        this.hitProxyMap.set(sat.id, hitMesh);
      }
    });
  }

  public updatePositions(
    positions: Map<string, PropagatedPosition>,
    camera: THREE.PerspectiveCamera,
    selectedId: string | null
  ): void {
    // Calculate inverse quaternion of globePivot so markers always billboard directly facing camera
    const invParentQuat = this.group.parent
      ? this.group.parent.quaternion.clone().invert()
      : new THREE.Quaternion();
    const billboardQuat = invParentQuat.multiply(camera.quaternion);

    this.markerMap.forEach((marker, id) => {
      const pos = positions.get(id);
      const hitProxy = this.hitProxyMap.get(id);

      if (pos && pos.worldPosition) {
        marker.position.set(pos.worldPosition.x, pos.worldPosition.y, pos.worldPosition.z);
        marker.quaternion.copy(billboardQuat);
        setPixelSize(marker, camera, MARKER_PX);
        marker.visible = id !== selectedId; // the selected one has its own larger icon

        if (hitProxy) {
          hitProxy.position.copy(marker.position);
          hitProxy.quaternion.copy(billboardQuat);
          setPixelSize(hitProxy, camera, id === selectedId ? SELECTED_HIT_AREA_PX : HIT_AREA_PX);
        }
      } else {
        marker.visible = false;
        if (hitProxy) {
          hitProxy.position.set(0, -9999, 0);
        }
      }
    });
  }

  public getRaycastTargets(): THREE.Object3D[] {
    return Array.from(this.hitProxyMap.values());
  }

  public dispose(): void {
    this.iconGeometry.dispose();
    this.hitGeometry.dispose();
    this.material.dispose();
    this.hitMaterial.dispose();
  }
}
