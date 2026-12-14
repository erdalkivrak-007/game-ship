import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ATARI_PALETTE,
  GAME_CONSTANTS,
  GameState,
  HudState,
  InputState,
  MissileMode,
  TouchInputState,
} from '../types/game';
import { AudioEngine } from './AudioEngine';
import { CollisionSystem } from './CollisionSystem';
import { EntityManager } from './EntityManager';
import { ExplosionParticlePool, MeshFactory } from './MeshFactory';
import { MissileSystem } from './MissileSystem';
import { PlayerJet } from './PlayerJet';
import { RiverGenerator } from './RiverGenerator';
import { triggerAndroidHaptic } from '../utils/androidHaptics';

const HIGH_SCORE_STORAGE_KEY = 'river_raid_3d_highscore';

const _camTargetPos = new THREE.Vector3();
const _camLookPos = new THREE.Vector3();
const _currentLookPos = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function loadHighScore(): number {
  try {
    const raw = window.localStorage.getItem(HIGH_SCORE_STORAGE_KEY);
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function saveHighScore(score: number): void {
  try {
    window.localStorage.setItem(HIGH_SCORE_STORAGE_KEY, String(Math.floor(score)));
  } catch {
    // Ignore storage quota errors
  }
}

export class GameEngine {
  private readonly container: HTMLElement;
  private readonly onHudUpdate: (hud: HudState) => void;
  private readonly isSoftwareGl: boolean;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly envRT: THREE.WebGLRenderTarget;
  private readonly sunLight: THREE.DirectionalLight;

  private readonly factory: MeshFactory;
  private readonly river: RiverGenerator;
  private readonly player: PlayerJet;
  private readonly missiles: MissileSystem;
  private readonly entities: EntityManager;
  private readonly particles: ExplosionParticlePool;
  private readonly collisions: CollisionSystem;
  private readonly audio: AudioEngine;

  // Game State
  private gameState: GameState = 'START';
  private score = 0;
  private highScore = loadHighScore();
  private lives: number = GAME_CONSTANTS.INITIAL_LIVES;
  private fuel: number = GAME_CONSTANTS.FUEL_MAX;
  private bridgeNumber = 1;
  private checkpointZ = -6;
  private nextExtraLifeScore: number = GAME_CONSTANTS.EXTRA_LIFE_INTERVAL;
  private missileMode: MissileMode = 'A';
  private patchUnlocked = false;
  private patchBannerTimer = 0;
  private isRefueling = false;

  // Juice timers
  private hitstopTimer = 0;
  private shakeTrauma = 0;
  private explodeTimer = 0;
  private demoTime = 0;

  // Inputs
  private readonly keysPressed = new Set<string>();
  private fireQueued = false;
  private touchInput: TouchInputState = {
    active: false,
    moveX: 0,
    throttleY: 0,
    fire: false,
  };

  // Loop & HUD throttling
  private frameId = 0;
  private isTimerFrame = false;
  private lastTimestamp = 0;
  private lastHudPushTime = 0;
  private disposed = false;

  constructor(container: HTMLElement, onHudUpdate: (hud: HudState) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareWebGL();

    // 1. Renderer setup
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const initW = Math.max(1, container.clientWidth);
    const initH = Math.max(1, container.clientHeight);
    this.renderer.setSize(initW, initH, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.container.appendChild(this.renderer.domElement);

    // 2. Scene, Horizon Fog & Studio RoomEnvironment reflections
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(ATARI_PALETTE.SKY);
    this.scene.fog = new THREE.Fog(ATARI_PALETTE.FOG, 76, 196);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    // 3. Camera (3rd-person arcade chase angle)
    this.camera = new THREE.PerspectiveCamera(56, initW / initH, 0.5, 230);
    this.camera.position.set(0, 17, 15);
    _currentLookPos.set(0, 1, -24);
    this.camera.lookAt(_currentLookPos);

    // 4. Balanced Warm Key + Cool Hemisphere Fill Lighting
    const hemi = new THREE.HemisphereLight(0x9cd6ff, 0x2c6e2f, 0.82);
    hemi.position.set(0, 50, 0);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff1cc, 1.55);
    this.sunLight.position.set(22, 42, 16);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 135;
    this.sunLight.shadow.camera.left = -36;
    this.sunLight.shadow.camera.right = 36;
    this.sunLight.shadow.camera.top = 48;
    this.sunLight.shadow.camera.bottom = -48;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // 5. Game Subsystems
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.factory = new MeshFactory(maxAniso);
    this.river = new RiverGenerator(this.factory, 26001982);
    this.player = new PlayerJet(this.factory);
    this.missiles = new MissileSystem(this.factory);
    this.entities = new EntityManager(this.factory, this.river);
    this.particles = this.factory.createExplosionPool(220);
    this.collisions = new CollisionSystem();
    this.audio = new AudioEngine();

    this.scene.add(this.river.root);
    this.scene.add(this.entities.root);
    this.scene.add(this.player.root);
    this.scene.add(this.missiles.root);
    this.scene.add(this.particles.mesh);

    // Prime initial canyon view
    this.river.update(this.player.kinematics.z, 0);
    this.entities.resetFromZ(this.player.kinematics.z);
    this.entities.update(this.player.kinematics.z, 0);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind window events
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    window.addEventListener('pointerdown', this.handleFirstGesture, {
      passive: true,
    });
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    // Check ?autostart=1 for instant gameplay boot
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      this.startGame();
    } else {
      this.syncBodyState();
      this.pushHudState(true);
    }

    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  public resize(width: number, height: number): void {
    if (this.disposed) return;
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  public startGame(): void {
    this.audio.unlock();
    this.score = 0;
    this.lives = GAME_CONSTANTS.INITIAL_LIVES;
    this.fuel = GAME_CONSTANTS.FUEL_MAX;
    this.bridgeNumber = 1;
    this.checkpointZ = -6;
    this.nextExtraLifeScore = GAME_CONSTANTS.EXTRA_LIFE_INTERVAL;
    this.patchUnlocked = false;
    this.patchBannerTimer = 0;
    this.isRefueling = false;
    this.hitstopTimer = 0;
    this.shakeTrauma = 0;
    this.explodeTimer = 0;
    this.keysPressed.clear();
    this.fireQueued = false;

    this.missiles.clearAll();
    this.particles.clear();
    this.player.reset(0, this.checkpointZ, 0);
    this.river.clearVisuals();
    this.river.update(this.checkpointZ, 0);
    this.entities.resetFromZ(this.checkpointZ);
    this.entities.update(this.checkpointZ, 0);

    // Snap camera cleanly behind player jet on game start
    this.snapCameraToPlayer();

    this.gameState = 'PLAYING';
    this.syncBodyState();
    this.pushHudState(true);
  }

  public restartGame(): void {
    this.startGame();
  }

  public returnToTitle(): void {
    this.gameState = 'START';
    this.keysPressed.clear();
    this.audio.updateEngine(false, 0);
    this.syncBodyState();
    this.pushHudState(true);
  }

  public togglePause(): void {
    if (this.gameState === 'PLAYING') {
      this.gameState = 'PAUSED';
      this.keysPressed.clear();
      this.audio.updateEngine(false, 0);
      this.syncBodyState();
      this.pushHudState(true);
    } else if (this.gameState === 'PAUSED') {
      this.audio.unlock();
      this.gameState = 'PLAYING';
      this.lastTimestamp = performance.now();
      this.syncBodyState();
      this.pushHudState(true);
    }
  }

  public toggleMissileMode(): void {
    this.audio.unlock();
    this.missileMode = this.missileMode === 'A' ? 'B' : 'A';
    this.audio.playModeSwitch(this.missileMode);
    triggerAndroidHaptic('modeSwitch', !this.audio.isMuted());
    this.pushHudState(true);
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.isMuted());
    this.pushHudState(true);
  }

  /**
   * Direct high-frequency touch input bridge (bypasses React state).
   */
  public setTouchInput(update: Partial<TouchInputState>): void {
    this.audio.unlock();
    const prevFire = this.touchInput.fire;
    this.touchInput = {
      ...this.touchInput,
      ...update,
    };
    if (update.fire && !prevFire) {
      this.fireQueued = true;
    }
  }

  public getHudSnapshot(): HudState {
    return {
      gameState: this.gameState,
      score: Math.round(this.score),
      highScore: Math.round(this.highScore),
      lives: this.lives,
      fuel: Math.round(this.fuel),
      isLowFuel: this.fuel <= GAME_CONSTANTS.FUEL_LOW_THRESHOLD,
      isRefueling: this.isRefueling,
      bridgeNumber: this.bridgeNumber,
      missileMode: this.missileMode,
      muted: this.audio.isMuted(),
      patchUnlocked: this.patchUnlocked,
      showPatchBanner: this.patchBannerTimer > 0,
      speedRatio: this.player.kinematics.speedRatio,
    };
  }

  private syncBodyState(): void {
    const mapped =
      this.gameState === 'START'
        ? 'title'
        : this.gameState === 'PAUSED'
          ? 'paused'
          : this.gameState === 'GAME_OVER'
            ? 'gameover'
            : 'playing';
    document.body.dataset.state = mapped;
  }

  private pushHudState(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastHudPushTime < GAME_CONSTANTS.HUD_THROTTLE_MS) {
      return;
    }
    this.lastHudPushTime = now;
    this.onHudUpdate(this.getHudSnapshot());
  }

  private handleFirstGesture = (): void => {
    this.audio.unlock();
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.audio.unlock();

    const code = e.code;
    if (
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    if (this.gameState === 'START') {
      if (code === 'Enter' || code === 'Space') {
        this.startGame();
      }
      return;
    }

    if (this.gameState === 'GAME_OVER') {
      if (code === 'Enter' || code === 'Space') {
        this.startGame();
      }
      return;
    }

    if (!e.repeat) {
      if (code === 'KeyP' || code === 'Escape') {
        this.togglePause();
        return;
      }
      if (code === 'KeyM') {
        this.toggleMissileMode();
        return;
      }
      if (code === 'Space') {
        this.fireQueued = true;
      }
    }

    this.keysPressed.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysPressed.delete(e.code);
  };

  private handleWindowBlur = (): void => {
    this.keysPressed.clear();
    this.touchInput.active = false;
    this.touchInput.moveX = 0;
    this.touchInput.throttleY = 0;
    this.touchInput.fire = false;
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.handleWindowBlur();
    }
  };

  private readMergedInput(): InputState {
    let moveX = 0;
    let throttleY = 0;
    let fire = false;

    if (this.keysPressed.has('ArrowLeft') || this.keysPressed.has('KeyA')) {
      moveX -= 1;
    }
    if (this.keysPressed.has('ArrowRight') || this.keysPressed.has('KeyD')) {
      moveX += 1;
    }
    if (this.keysPressed.has('ArrowUp') || this.keysPressed.has('KeyW')) {
      throttleY += 1;
    }
    if (this.keysPressed.has('ArrowDown') || this.keysPressed.has('KeyS')) {
      throttleY -= 1;
    }
    if (this.keysPressed.has('Space')) {
      fire = true;
    }

    // Merge mobile multi-touch drag pad & fire button
    if (this.touchInput.active) {
      if (Math.abs(this.touchInput.moveX) > Math.abs(moveX)) {
        moveX = this.touchInput.moveX;
      }
      if (Math.abs(this.touchInput.throttleY) > Math.abs(throttleY)) {
        throttleY = this.touchInput.throttleY;
      }
    }
    if (this.touchInput.fire) {
      fire = true;
    }

    return { moveX, throttleY, fire };
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;

    if (this.isSoftwareGl) {
      this.isTimerFrame = true;
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync =
        typeof gl.fenceSync === 'function'
          ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
          : null;
      if (sync) {
        gl.flush();
        const poll = () => {
          if (this.disposed) {
            gl.deleteSync(sync);
            return;
          }
          const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            this.frameId = window.setTimeout(poll, 5);
          } else {
            gl.deleteSync(sync);
            this.frameId = window.setTimeout(this.tick, 80);
          }
        };
        this.frameId = window.setTimeout(poll, 5);
      } else {
        this.frameId = window.setTimeout(this.tick, 80);
      }
    } else {
      this.isTimerFrame = false;
      this.frameId = window.requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastTimestamp) / 1000);
    this.lastTimestamp = now;
    const dt = Math.min(rawDt, GAME_CONSTANTS.MAX_DELTA_TIME);

    this.stepFrame(dt);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  private stepFrame(dt: number): void {
    // Always decay visual timers in real dt (hitstop freezes physics, not shake/particles)
    if (this.shakeTrauma > 0) {
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 1.85);
    }

    if (this.patchBannerTimer > 0) {
      const prevShow = this.patchBannerTimer > 0;
      this.patchBannerTimer = Math.max(0, this.patchBannerTimer - dt);
      if (prevShow && this.patchBannerTimer <= 0) {
        this.pushHudState(true);
      }
    }

    if (this.gameState === 'START') {
      this.updateTitleFlyover(dt);
      this.particles.update(dt);
      return;
    }

    if (this.gameState === 'PAUSED' || this.gameState === 'GAME_OVER') {
      this.audio.updateEngine(false, 0);
      this.particles.update(dt * 0.35);
      return;
    }

    if (this.gameState === 'EXPLODING') {
      this.audio.updateEngine(false, 0);
      this.particles.update(dt);
      this.updateCamera(dt);
      this.explodeTimer -= dt;
      if (this.explodeTimer <= 0) {
        this.handlePostExplosion();
      }
      return;
    }

    // Active PLAYING state
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.particles.update(dt);
      this.updateCamera(dt);
      return;
    }

    const input = this.readMergedInput();
    const wantFire = input.fire || this.fireQueued;
    this.fireQueued = false;

    // 1. Update player physics & river/entities
    this.player.update(input, dt);
    const px = this.player.kinematics.x;
    const pz = this.player.kinematics.z;

    this.river.update(pz, dt);
    this.entities.update(pz, dt, () => this.audio.playJetFlyby());

    // 2. Fire missiles (Mod A straight or Mod B guided)
    if (wantFire) {
      if (this.missiles.tryFire(px, pz, this.missileMode)) {
        this.player.triggerFireRecoil();
        this.audio.playMissileFire(this.missileMode);
        triggerAndroidHaptic('fire', !this.audio.isMuted());
      }
    }
    this.missiles.update(dt, this.player.kinematics.vx);

    // 3. Missile collisions vs enemies / bridges / canyon walls
    const entityRecords = this.entities.getEntityRecords();
    const missileHits = this.collisions.checkMissileCollisions(
      this.missiles.getActiveBoxes(),
      this.river,
      entityRecords
    );

    let discreteHudDirty = false;

    for (let i = 0; i < missileHits.length; i++) {
      const hit = missileHits[i];
      const mPos = this.missiles.getMissilePosition(hit.missileIndex);
      this.missiles.deactivate(hit.missileIndex);

      if (hit.hitWall) {
        this.particles.burst(mPos.x, mPos.y, mPos.z, 6, 8, [0xffe44d, 0x9ca3af]);
        continue;
      }

      if (hit.entity) {
        const destroyed = this.entities.destroyEntity(hit.entity.id);
        if (destroyed) {
          this.handleEntityDestroyed(destroyed.type, destroyed.x, destroyed.z, destroyed.points);
          discreteHudDirty = true;
        }
      }
    }

    // 4. Player collisions vs canyon walls, enemies, and fuel depots
    const pCol = this.collisions.checkPlayerCollisions(
      px,
      pz,
      this.river,
      entityRecords
    );

    const prevRefueling = this.isRefueling;
    this.isRefueling = false;

    if (pCol.refuelingDepot) {
      this.isRefueling = true;
      this.fuel = Math.min(
        GAME_CONSTANTS.FUEL_MAX,
        this.fuel + GAME_CONSTANTS.FUEL_REFILL_RATE * dt
      );
      this.audio.playRefuelTick(this.fuel);
    } else {
      const burn = this.player.getFuelBurnRate();
      this.fuel = Math.max(0, this.fuel - burn * dt);
    }

    if (prevRefueling !== this.isRefueling) {
      discreteHudDirty = true;
    }

    // Low fuel audio warning (< 25%)
    const isLowFuel = this.fuel <= GAME_CONSTANTS.FUEL_LOW_THRESHOLD;
    if (isLowFuel && !this.isRefueling && this.fuel > 0) {
      this.audio.playLowFuelAlarm();
    }

    // Check crash or fuel exhaustion
    const crashed =
      pCol.crashedWall ||
      (pCol.crashedEntity !== null && this.player.invulnerableTimer <= 0) ||
      this.fuel <= 0;

    if (crashed) {
      if (pCol.crashedEntity && pCol.crashedEntity.type !== 'BRIDGE') {
        this.entities.destroyEntity(pCol.crashedEntity.id);
      }
      this.triggerPlayerDeath();
      return;
    }

    // 5. Update audio engine hum, particles, lighting frustum & camera
    this.audio.updateEngine(true, this.player.kinematics.speedRatio);
    this.particles.update(dt);
    this.updateSunFollow(pz);
    this.updateCamera(dt);

    this.pushHudState(discreteHudDirty);
  }

  private handleEntityDestroyed(
    type: string,
    x: number,
    z: number,
    points: number
  ): void {
    this.addScore(points);

    if (type === 'BRIDGE') {
      // Major bridge destruction: big explosion, hitstop, heavy shake & checkpoint!
      this.particles.burst(x, 2.2, z, 36, 17, [
        0xffe44d,
        0xff6a1a,
        0xd93829,
        0x525866,
      ]);
      this.particles.burst(x - 3.5, 2.5, z, 18, 13, [0xffb72b, 0x6b7280]);
      this.particles.burst(x + 3.5, 2.5, z, 18, 13, [0xffb72b, 0x6b7280]);
      this.audio.playExplosion('bridge');
      triggerAndroidHaptic('bridge', !this.audio.isMuted());
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.88);
      this.hitstopTimer = 0.07;

      // Advance section & save Checkpoint just beyond the shattered bridge
      this.bridgeNumber += 1;
      this.checkpointZ = z - 16;
    } else if (type === 'FUEL') {
      this.particles.burst(x, 1.5, z, 24, 13, [0xffe44d, 0xff451a, 0xffffff]);
      this.audio.playExplosion('medium');
      triggerAndroidHaptic('hit', !this.audio.isMuted());
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.42);
      this.hitstopTimer = 0.035;
    } else {
      this.particles.burst(x, 1.3, z, 18, 12, [0xffe44d, 0xff7b1c, 0x2a2f3a]);
      this.audio.playExplosion(type === 'JET' ? 'medium' : 'small');
      triggerAndroidHaptic('hit', !this.audio.isMuted());
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.25);
      this.hitstopTimer = 0.025;
    }
  }

  private addScore(points: number): void {
    this.score += points;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      saveHighScore(this.highScore);
    }

    // Classic River Raid bonus life every 10,000 points
    while (this.score >= this.nextExtraLifeScore) {
      this.nextExtraLifeScore += GAME_CONSTANTS.EXTRA_LIFE_INTERVAL;
      if (this.lives < GAME_CONSTANTS.MAX_LIVES) {
        this.lives += 1;
        this.audio.playExtraLife();
      }
    }

    // 15,000 Points Activision River Raiders Patch Achievement!
    if (
      !this.patchUnlocked &&
      this.score >= GAME_CONSTANTS.PATCH_SCORE_THRESHOLD
    ) {
      this.patchUnlocked = true;
      this.patchBannerTimer = 6.5;
      this.audio.playPatchFanfare();
      triggerAndroidHaptic('patch', !this.audio.isMuted());
    }
  }

  private triggerPlayerDeath(): void {
    const px = this.player.kinematics.x;
    const pz = this.player.kinematics.z;

    this.player.setExploded();
    this.missiles.clearAll();
    this.particles.burst(px, GAME_CONSTANTS.PLAYER_Y, pz, 34, 15, [
      0xffe44d,
      0xff5c1a,
      0xd92b2b,
      0xf4f5f0,
    ]);
    this.audio.playExplosion('player');
    triggerAndroidHaptic('crash', !this.audio.isMuted());
    this.audio.updateEngine(false, 0);
    this.shakeTrauma = 0.95;
    this.lives = Math.max(0, this.lives - 1);
    this.isRefueling = false;
    this.explodeTimer = 1.15;
    this.gameState = 'EXPLODING';
    this.pushHudState(true);
  }

  private handlePostExplosion(): void {
    if (this.lives <= 0) {
      this.gameState = 'GAME_OVER';
      this.syncBodyState();
      this.pushHudState(true);
      return;
    }

    // Respawn right after the most recent destroyed bridge checkpoint with full fuel!
    const safeX = this.river.getSafeCenterAtZ(this.checkpointZ);
    this.fuel = GAME_CONSTANTS.FUEL_MAX;
    this.player.reset(safeX, this.checkpointZ, 1.6);
    this.missiles.clearAll();
    this.river.update(this.checkpointZ, 0);
    this.entities.resetFromZ(this.checkpointZ);
    this.entities.update(this.checkpointZ, 0);
    this.snapCameraToPlayer();

    this.gameState = 'PLAYING';
    this.syncBodyState();
    this.pushHudState(true);
  }

  private updateTitleFlyover(dt: number): void {
    this.demoTime += dt;
    const safeCenter = this.river.getSafeCenterAtZ(this.player.kinematics.z - 12);
    this.player.updateIdleDemo(dt, safeCenter);

    // Loop title demo safely before first bridge so the backdrop stays scenic indefinitely
    if (this.player.kinematics.z < -250) {
      this.player.reset(0, -6, 0);
      this.river.clearVisuals();
      this.entities.resetFromZ(-6);
    }

    const pz = this.player.kinematics.z;
    this.river.update(pz, dt);
    this.entities.update(pz, dt);
    this.updateSunFollow(pz);

    // Sweeping panoramic camera above river with upper sky negative space for SVG Title Lockup
    const sway = Math.sin(this.demoTime * 0.42) * 3.8;
    _camTargetPos.set(this.player.kinematics.x * 0.35 + sway, 15.5, pz + 16.5);
    _camLookPos.set(this.player.kinematics.x * 0.25, 3.2, pz - 30);

    const k = 1 - Math.exp(-3.5 * dt);
    this.camera.position.lerp(_camTargetPos, k);
    _currentLookPos.lerp(_camLookPos, k);
    this.camera.lookAt(_currentLookPos);
  }

  private snapCameraToPlayer(): void {
    const px = this.player.kinematics.x;
    const pz = this.player.kinematics.z;
    const isPortrait = this.camera.aspect < 0.85;
    const camHeight = isPortrait ? 20.5 : 16.2;
    const camBack = isPortrait ? 19.5 : 15.5;

    this.camera.position.set(px * 0.38, camHeight, pz + camBack);
    _currentLookPos.set(px * 0.26, 0.8, pz - 20);
    this.camera.fov = 56;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(_currentLookPos);
  }

  private updateCamera(dt: number): void {
    const px = this.player.kinematics.x;
    const pz = this.player.kinematics.z;

    // Portrait mobile view pulls camera slightly higher/back so full river width stays legible
    const isPortrait = this.camera.aspect < 0.85;
    const camHeight = isPortrait ? 20.5 : 16.2;
    const camBack = isPortrait ? 19.5 : 15.5;

    _camTargetPos.set(px * 0.38, camHeight, pz + camBack);
    _camLookPos.set(px * 0.26, 0.8, pz - 20);

    const posBlend = 1 - Math.exp(-9.0 * dt);
    this.camera.position.lerp(_camTargetPos, posBlend);
    _currentLookPos.lerp(_camLookPos, posBlend);

    // Dynamic FOV expansion with speed boost
    const targetFov = this.player.getTargetFov();
    const fovBlend = 1 - Math.exp(-6.5 * dt);
    const nextFov = this.camera.fov + (targetFov - this.camera.fov) * fovBlend;
    if (Math.abs(nextFov - this.camera.fov) > 0.01) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }

    // Decaying trauma^2 camera shake on explosions
    if (this.shakeTrauma > 0.001) {
      const shake = this.shakeTrauma * this.shakeTrauma;
      const ox = (Math.random() * 2 - 1) * 1.45 * shake;
      const oy = (Math.random() * 2 - 1) * 1.05 * shake;
      this.camera.position.x += ox;
      this.camera.position.y += oy;
    }

    this.camera.lookAt(_currentLookPos);
  }

  private updateSunFollow(playerZ: number): void {
    this.sunLight.position.set(22, 42, playerZ + 18);
    this.sunLight.target.position.set(0, 0, playerZ - 26);
    this.sunLight.target.updateMatrixWorld();
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (this.isTimerFrame) {
      window.clearTimeout(this.frameId);
    } else {
      window.cancelAnimationFrame(this.frameId);
    }

    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    window.removeEventListener('pointerdown', this.handleFirstGesture);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    this.audio.dispose();
    this.entities.dispose();
    this.river.dispose();
    this.factory.dispose();
    this.envRT.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
