import * as THREE from 'three';
import { EARTH_RADIUS_UNITS } from '../../services/propagator';

type Vec3 = { x: number; y: number; z: number };

const DRAG_RADIANS_PER_PIXEL = 0.005;
const AMBIENT_RADIANS_PER_SECOND = 0.024;
const EASE_RATE = 5; // per second; a transition is ~95% done after 0.6 s
const MAX_FREE_PITCH = Math.PI / 2.2;
const MIN_ZOOM = 14;
const MAX_ZOOM = 260;

/**
 * Turns the globe and moves the camera. The camera always looks straight along -Z; to keep a
 * satellite centered it slides sideways in X/Y instead of turning.
 *
 * Yaw, pitch and the X/Y slide are each "goal + error". Changing the goal stores the jump as an
 * error that decays to zero, so transitions are smooth while tracking and dragging have no lag.
 */
export class CameraController {
  // Frames the globe at the proportions of design/Default-globe.png
  public static readonly DEFAULT_ZOOM = 35;

  private selectedId: string | null = null;

  // Free view: the orientation itself. Selected view: the user's drag relative to the satellite.
  private yaw = 0;
  private pitch = 0;
  private zoomFactor = 1; // the user's wheel zoom on top of the automatic distance

  private error = { yaw: 0, pitch: 0, x: 0, y: 0 };
  private satelliteWorld = new THREE.Vector3();
  private framedSatellite = new THREE.Vector3();
  private goalRotation = new THREE.Euler();

  constructor(
    private globePivot: THREE.Group,
    private camera: THREE.PerspectiveCamera
  ) {}

  public drag(deltaX: number, deltaY: number): void {
    this.yaw += deltaX * DRAG_RADIANS_PER_PIXEL;
    this.pitch += deltaY * DRAG_RADIANS_PER_PIXEL;
  }

  public zoom(wheelDeltaY: number): void {
    this.zoomFactor *= Math.exp(wheelDeltaY * 0.001);
  }

  /** Call once per frame, before anything that depends on the camera or globe orientation. */
  public update(
    deltaSeconds: number,
    isDragging: boolean,
    selectedId: string | null,
    satellitePosition: Vec3 | null
  ): void {
    const focus = selectedId ? satellitePosition : null;
    const focusId = focus ? selectedId : null;
    const selectionChanged = focusId !== this.selectedId;
    const previousYaw = this.globePivot.rotation.y;
    const previousPitch = this.globePivot.rotation.x;

    if (selectionChanged) {
      this.selectedId = focusId;
      this.zoomFactor = 1;
      this.pitch = 0;
      this.yaw = focus ? 0 : previousYaw; // deselecting levels the globe but keeps its longitude
    }

    // 1. Goal orientation
    let goalYaw: number;
    let goalPitch: number;
    if (focus) {
      const r = Math.hypot(focus.x, focus.y, focus.z);
      const basePitch = Math.asin(focus.y / r) - this.viewTilt(r);
      this.pitch = THREE.MathUtils.clamp(this.pitch, -Math.PI / 2 - basePitch, Math.PI / 2 - basePitch);
      goalYaw = -Math.atan2(focus.x, focus.z) + this.yaw;
      goalPitch = basePitch + this.pitch;
    } else {
      if (!isDragging) this.yaw += AMBIENT_RADIANS_PER_SECOND * deltaSeconds;
      this.pitch = THREE.MathUtils.clamp(this.pitch, -MAX_FREE_PITCH, MAX_FREE_PITCH);
      goalYaw = this.yaw;
      goalPitch = this.pitch;
    }

    const decay = Math.exp(-EASE_RATE * deltaSeconds);
    if (selectionChanged) {
      const turn = previousYaw - goalYaw;
      this.error.yaw = Math.atan2(Math.sin(turn), Math.cos(turn)); // shortest way round
      this.error.pitch = previousPitch - goalPitch;
    }
    this.error.yaw *= decay;
    this.error.pitch *= decay;
    this.globePivot.rotation.set(goalPitch + this.error.pitch, goalYaw + this.error.yaw, 0);

    // 2. Slide the camera so the satellite (or, with none selected, Earth) is centered
    if (focus) {
      this.satelliteWorld.set(focus.x, focus.y, focus.z).applyEuler(this.globePivot.rotation);
    } else {
      this.satelliteWorld.set(0, 0, 0);
    }
    if (selectionChanged) {
      this.error.x = this.camera.position.x - this.satelliteWorld.x;
      this.error.y = this.camera.position.y - this.satelliteWorld.y;
    }
    this.error.x *= decay;
    this.error.y *= decay;

    // 3. Distance: automatic framing times the user's zoom, never closer than the satellite
    const autoZoom = focus
      ? this.framingDistance(
          this.framedSatellite.set(focus.x, focus.y, focus.z).applyEuler(this.goalRotation.set(goalPitch, goalYaw, 0))
        )
      : CameraController.DEFAULT_ZOOM;
    const minZoom = Math.max(MIN_ZOOM, this.satelliteWorld.z + 4);
    const goalZoom = THREE.MathUtils.clamp(autoZoom * this.zoomFactor, minZoom, MAX_ZOOM);
    this.zoomFactor = goalZoom / autoZoom;

    this.camera.position.set(
      this.satelliteWorld.x + this.error.x,
      this.satelliteWorld.y + this.error.y,
      goalZoom + (this.camera.position.z - goalZoom) * decay
    );
  }

  /**
   * High orbits are viewed up to 20 degrees off the vertical, otherwise the altitude line would
   * point straight at the camera and be invisible. LEO stays overhead for a tight view.
   */
  private viewTilt(radialDistance: number): number {
    const t = (radialDistance - EARTH_RADIUS_UNITS) / 30;
    return THREE.MathUtils.degToRad(20) * THREE.MathUtils.clamp(t, 0, 1);
  }

  /** Smallest distance that keeps the whole Earth in frame with the satellite centered. */
  private framingDistance(satellite: THREE.Vector3): number {
    const margin = THREE.MathUtils.degToRad(1.2);
    const halfVertical = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const halfHorizontal = Math.atan(Math.tan(halfVertical) * this.camera.aspect);

    // Keep Earth's center between the control panel and the telemetry card (360px each, plus 80px)
    const maxCenterPx = Math.max(window.innerWidth / 2 - 440, 120);
    const maxCenterSlope = (Math.tan(halfVertical) * maxCenterPx) / (window.innerHeight / 2);

    const fits = (z: number) => {
      const earth = Math.asin(EARTH_RADIUS_UNITS / Math.hypot(satellite.x, satellite.y, z)) + margin;
      return (
        Math.abs(satellite.x) / z <= maxCenterSlope &&
        Math.atan(Math.abs(satellite.x) / z) + earth <= halfHorizontal &&
        Math.atan(Math.abs(satellite.y) / z) + earth <= halfVertical
      );
    };

    let near = Math.max(satellite.z + 12, EARTH_RADIUS_UNITS + 1);
    if (fits(near)) return near;
    let far = MAX_ZOOM;
    for (let i = 0; i < 20; i++) {
      const mid = (near + far) / 2;
      if (fits(mid)) far = mid;
      else near = mid;
    }
    return far;
  }
}
