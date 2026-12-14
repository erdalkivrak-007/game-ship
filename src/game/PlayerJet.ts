import * as THREE from 'three';
import { GAME_CONSTANTS, InputState } from '../types/game';
import { MeshFactory } from './MeshFactory';

export interface PlayerKinematics {
  x: number;
  z: number;
  vx: number;
  forwardSpeed: number;
  bankAngle: number;
  pitchAngle: number;
  speedRatio: number; // 0 (slow) .. 0.5 (cruise) .. 1 (boost)
}

/**
 * Pure player lateral inertia, banking, and speed step function
 * (decoupled from Three.js for fast deterministic unit testing).
 */
export function stepPlayerKinematics(
  state: PlayerKinematics,
  input: Pick<InputState, 'moveX' | 'throttleY'>,
  dt: number
): PlayerKinematics {
  const moveX = Math.max(-1, Math.min(1, input.moveX));
  const throttleY = Math.max(-1, Math.min(1, input.throttleY));

  let vx = state.vx;

  if (Math.abs(moveX) > 0.02) {
    // Accelerate smoothly in steering direction with natural momentum
    vx += moveX * GAME_CONSTANTS.LATERAL_ACCEL * dt;
    const maxSpd = GAME_CONSTANTS.LATERAL_MAX_SPEED * Math.abs(moveX);
    if (Math.abs(vx) > maxSpd && Math.sign(vx) === Math.sign(moveX)) {
      const decay = 1 - Math.exp(-10 * dt);
      vx += (Math.sign(moveX) * maxSpd - vx) * decay;
    }
  } else {
    // Release steering: preserve brief glide momentum via exponential damping
    const damp = Math.exp(-GAME_CONSTANTS.LATERAL_DAMPING * dt);
    vx *= damp;
    if (Math.abs(vx) < 0.05) vx = 0;
  }

  vx = Math.max(
    -GAME_CONSTANTS.LATERAL_MAX_SPEED,
    Math.min(GAME_CONSTANTS.LATERAL_MAX_SPEED, vx)
  );

  // Target forward speed from throttle input
  const targetSpeed =
    throttleY >= 0
      ? GAME_CONSTANTS.SPEED_CRUISE +
        throttleY * (GAME_CONSTANTS.SPEED_FAST - GAME_CONSTANTS.SPEED_CRUISE)
      : GAME_CONSTANTS.SPEED_CRUISE +
        throttleY * (GAME_CONSTANTS.SPEED_CRUISE - GAME_CONSTANTS.SPEED_SLOW);

  const spdBlend = 1 - Math.exp(-GAME_CONSTANTS.SPEED_DAMPING * dt);
  const forwardSpeed =
    state.forwardSpeed + (targetSpeed - state.forwardSpeed) * spdBlend;

  const x = state.x + vx * dt;
  const z = state.z - forwardSpeed * dt;

  // Bank/roll around Z axis proportional to lateral velocity
  const targetBank = Math.max(-0.56, Math.min(0.56, -vx * 0.032));
  const bankBlend = 1 - Math.exp(-13 * dt);
  const bankAngle = state.bankAngle + (targetBank - state.bankAngle) * bankBlend;

  // Pitch tilts gently nose-down on boost and nose-up when braking
  const speedRatio = Math.max(
    0,
    Math.min(
      1,
      (forwardSpeed - GAME_CONSTANTS.SPEED_SLOW) /
        (GAME_CONSTANTS.SPEED_FAST - GAME_CONSTANTS.SPEED_SLOW)
    )
  );
  const targetPitch = (0.5 - speedRatio) * 0.14;
  const pitchAngle =
    state.pitchAngle + (targetPitch - state.pitchAngle) * bankBlend;

  return {
    x,
    z,
    vx,
    forwardSpeed,
    bankAngle,
    pitchAngle,
    speedRatio,
  };
}

export class PlayerJet {
  public readonly root = new THREE.Group();
  public readonly meshGroup: THREE.Group;
  private readonly afterburner: THREE.Mesh;
  private readonly shadow: THREE.Mesh;

  public kinematics: PlayerKinematics;
  public alive = true;
  public invulnerableTimer = 0;
  private recoilZ = 0;
  private animTime = 0;

  constructor(factory: MeshFactory) {
    const built = factory.createPlayerJet();
    this.meshGroup = built.group;
    this.afterburner = built.afterburner;
    this.shadow = built.shadow;

    this.root.add(this.meshGroup);
    this.root.add(this.shadow);

    this.kinematics = {
      x: 0,
      z: -6,
      vx: 0,
      forwardSpeed: GAME_CONSTANTS.SPEED_CRUISE,
      bankAngle: 0,
      pitchAngle: 0,
      speedRatio: 0.5,
    };

    this.syncMeshTransform();
  }

  public reset(x: number, z: number, invulnerableSec = 1.4): void {
    this.kinematics = {
      x,
      z,
      vx: 0,
      forwardSpeed: GAME_CONSTANTS.SPEED_CRUISE,
      bankAngle: 0,
      pitchAngle: 0,
      speedRatio: 0.5,
    };
    this.alive = true;
    this.invulnerableTimer = invulnerableSec;
    this.recoilZ = 0;
    this.root.visible = true;
    this.meshGroup.visible = true;
    this.syncMeshTransform();
  }

  public triggerFireRecoil(): void {
    this.recoilZ = 0.24;
  }

  public setExploded(): void {
    this.alive = false;
    this.root.visible = false;
  }

  public updateIdleDemo(dt: number, riverCenterX: number): void {
    this.animTime += dt;
    const cruiseInput: InputState = {
      moveX: Math.max(-0.5, Math.min(0.5, (riverCenterX - this.kinematics.x) * 0.25)),
      throttleY: -0.15,
      fire: false,
    };
    this.kinematics = stepPlayerKinematics(this.kinematics, cruiseInput, dt);
    this.syncMeshTransform();
  }

  public update(input: InputState, dt: number): void {
    this.animTime += dt;
    if (this.invulnerableTimer > 0) {
      this.invulnerableTimer = Math.max(0, this.invulnerableTimer - dt);
    }

    this.kinematics = stepPlayerKinematics(this.kinematics, input, dt);

    // Decay subtle firing recoil
    this.recoilZ *= Math.exp(-16 * dt);

    // Blink during post-respawn invulnerability
    if (this.invulnerableTimer > 0) {
      this.meshGroup.visible = Math.floor(this.animTime * 18) % 2 === 0;
    } else {
      this.meshGroup.visible = true;
    }

    this.syncMeshTransform();
  }

  public getTargetFov(): number {
    // 52° slow -> 56° cruise -> 63° boost
    return 52 + this.kinematics.speedRatio * 11;
  }

  public getFuelBurnRate(): number {
    const r = this.kinematics.speedRatio;
    if (r >= 0.5) {
      const t = (r - 0.5) * 2;
      return (
        GAME_CONSTANTS.FUEL_BURN_CRUISE +
        t * (GAME_CONSTANTS.FUEL_BURN_FAST - GAME_CONSTANTS.FUEL_BURN_CRUISE)
      );
    }
    const t = r * 2;
    return (
      GAME_CONSTANTS.FUEL_BURN_SLOW +
      t * (GAME_CONSTANTS.FUEL_BURN_CRUISE - GAME_CONSTANTS.FUEL_BURN_SLOW)
    );
  }

  private syncMeshTransform(): void {
    const hoverBob = Math.sin(this.animTime * 5.2) * 0.08;
    const y = GAME_CONSTANTS.PLAYER_Y + hoverBob;

    this.root.position.set(this.kinematics.x, y, this.kinematics.z);
    this.meshGroup.position.set(0, 0, this.recoilZ);
    this.meshGroup.rotation.set(
      this.kinematics.pitchAngle,
      0,
      this.kinematics.bankAngle
    );

    // Keep contact shadow pinned to water surface
    this.shadow.position.set(0, -y + 0.05, 0);

    // Afterburner flame pulses with speed
    const flamePulse = 0.85 + Math.sin(this.animTime * 36) * 0.18;
    const flameLen = (0.55 + this.kinematics.speedRatio * 0.95) * flamePulse;
    this.afterburner.scale.set(
      0.8 + this.kinematics.speedRatio * 0.35,
      0.8 + this.kinematics.speedRatio * 0.35,
      flameLen
    );
  }
}
