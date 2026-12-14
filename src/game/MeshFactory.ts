import * as THREE from 'three';
import { ATARI_PALETTE } from '../types/game';

export interface ParticleState {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  vrx: number;
  vry: number;
  scale: number;
  age: number;
  maxAge: number;
  gravity: number;
}

/**
 * Procedural Low-Poly 3D Mesh Factory & Pooled Explosion Particle System.
 * Zero external assets: all geometries and CanvasTextures are generated in code.
 */
export class MeshFactory {
  private readonly textures: THREE.Texture[] = [];
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private readonly maxAnisotropy: number;
  private contactShadowMat: THREE.MeshBasicMaterial;
  private contactShadowGeo: THREE.CircleGeometry;

  private fuelLabelTex: THREE.CanvasTexture;
  private roadTex: THREE.CanvasTexture;
  private waterTex: THREE.CanvasTexture;
  private grassTex: THREE.CanvasTexture;
  private cliffBumpTex: THREE.CanvasTexture;

  constructor(maxAnisotropy = 4) {
    this.maxAnisotropy = Math.max(1, maxAnisotropy);

    this.fuelLabelTex = this.createFuelCanvasTexture();
    this.roadTex = this.createRoadCanvasTexture();
    this.waterTex = this.createWaterCanvasTexture();
    this.grassTex = this.createGrassCanvasTexture();
    this.cliffBumpTex = this.createNoiseBumpTexture(128);

    const shadowTex = this.createRadialShadowTexture();
    this.contactShadowGeo = this.trackGeo(new THREE.CircleGeometry(1, 20));
    this.contactShadowGeo.rotateX(-Math.PI / 2);
    this.contactShadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
    );
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.geometries.push(geo);
    return geo;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.materials.push(mat);
    return mat;
  }

  private trackTex<T extends THREE.Texture>(tex: T): T {
    this.textures.push(tex);
    return tex;
  }

  public getWaterTexture(): THREE.CanvasTexture {
    return this.waterTex;
  }

  public getGrassTexture(): THREE.CanvasTexture {
    return this.grassTex;
  }

  public getCliffBumpTexture(): THREE.CanvasTexture {
    return this.cliffBumpTex;
  }

  public getRoadTexture(): THREE.CanvasTexture {
    return this.roadTex;
  }

  private createRadialShadowTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
      grad.addColorStop(0, 'rgba(6, 14, 36, 0.85)');
      grad.addColorStop(0.55, 'rgba(6, 14, 36, 0.35)');
      grad.addColorStop(1, 'rgba(6, 14, 36, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return this.trackTex(tex);
  }

  private createFuelCanvasTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Classic Atari 2600 red & white horizontal stripes with bold FUEL vertical blocks
      const bands = [
        { bg: '#e53935', fg: '#ffffff', letter: 'F' },
        { bg: '#f8fafc', fg: '#d92b2b', letter: 'U' },
        { bg: '#e53935', fg: '#ffffff', letter: 'E' },
        { bg: '#f8fafc', fg: '#d92b2b', letter: 'L' },
      ];
      const bandH = canvas.height / bands.length;
      bands.forEach((b, idx) => {
        const y = idx * bandH;
        ctx.fillStyle = b.bg;
        ctx.fillRect(0, y, canvas.width, bandH);

        // Dark retro seam border
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(0, y, canvas.width, 6);

        ctx.fillStyle = b.fg;
        ctx.font = '900 94px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.letter, canvas.width / 2, y + bandH / 2 + 4);
      });
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    tex.needsUpdate = true;
    return this.trackTex(tex);
  }

  private createRoadCanvasTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#3c4148';
      ctx.fillRect(0, 0, 256, 128);

      // Subtle asphalt speckle
      for (let i = 0; i < 450; i++) {
        const x = Math.random() * 256;
        const y = Math.random() * 128;
        ctx.fillStyle =
          Math.random() > 0.5
            ? 'rgba(255,255,255,0.06)'
            : 'rgba(0,0,0,0.12)';
        ctx.fillRect(x, y, 3, 3);
      }

      // White edge shoulders
      ctx.fillStyle = '#d4d8df';
      ctx.fillRect(0, 8, 256, 6);
      ctx.fillRect(0, 114, 256, 6);

      // Yellow dashed highway centerlines
      ctx.fillStyle = '#facc15';
      for (let x = 10; x < 256; x += 64) {
        ctx.fillRect(x, 58, 36, 12);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = this.maxAnisotropy;
    return this.trackTex(tex);
  }

  private createWaterCanvasTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#2049cc';
      ctx.fillRect(0, 0, 256, 256);

      // Retro horizontal scan/wave streaks matching Atari River Raid water shimmer
      for (let i = 0; i < 42; i++) {
        const x = Math.random() * 256;
        const y = Math.random() * 256;
        const w = 22 + Math.random() * 44;
        const h = 3 + Math.random() * 4;
        ctx.fillStyle =
          i % 3 === 0
            ? 'rgba(130, 195, 255, 0.28)'
            : 'rgba(24, 52, 165, 0.35)';
        ctx.fillRect(x, y, w, h);
        // Seamless horizontal wrap copy
        if (x + w > 256) {
          ctx.fillRect(x - 256, y, w, h);
        }
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 22);
    tex.anisotropy = this.maxAnisotropy;
    return this.trackTex(tex);
  }

  private createGrassCanvasTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#43a038';
      ctx.fillRect(0, 0, 256, 256);

      // Retro low-poly terrain bands & turf blocks
      for (let y = 0; y < 256; y += 32) {
        ctx.fillStyle =
          (y / 32) % 2 === 0
            ? 'rgba(255,255,255,0.04)'
            : 'rgba(0,0,0,0.06)';
        ctx.fillRect(0, y, 256, 16);
      }
      for (let i = 0; i < 180; i++) {
        const x = Math.random() * 256;
        const y = Math.random() * 256;
        ctx.fillStyle =
          Math.random() > 0.5
            ? 'rgba(120, 224, 88, 0.14)'
            : 'rgba(24, 96, 24, 0.14)';
        ctx.fillRect(x, y, 10, 6);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    tex.anisotropy = this.maxAnisotropy;
    return this.trackTex(tex);
  }

  private createNoiseBumpTexture(size: number): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const img = ctx.createImageData(size, size);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = 110 + Math.floor(Math.random() * 60);
        img.data[i] = v;
        img.data[i + 1] = v;
        img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return this.trackTex(tex);
  }

  private createContactShadow(radiusX: number, radiusZ: number, yOffset: number): THREE.Mesh {
    const shadow = new THREE.Mesh(this.contactShadowGeo, this.contactShadowMat);
    shadow.scale.set(radiusX, 1, radiusZ);
    shadow.position.y = yOffset;
    shadow.renderOrder = 1;
    return shadow;
  }

  /**
   * Composite 9-part Player Fighter Jet (Atari 2600 crisp white/yellow/red silhouette).
   * Faces -Z direction.
   */
  public createPlayerJet(): {
    group: THREE.Group;
    afterburner: THREE.Mesh;
    shadow: THREE.Mesh;
  } {
    const group = new THREE.Group();

    const hullMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: ATARI_PALETTE.JET_WHITE,
        roughness: 0.42,
        metalness: 0.25,
      })
    );
    const accentYellowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: ATARI_PALETTE.JET_YELLOW,
        roughness: 0.35,
        metalness: 0.35,
      })
    );
    const accentRedMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: ATARI_PALETTE.JET_RED,
        roughness: 0.45,
        metalness: 0.2,
      })
    );
    const canopyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: ATARI_PALETTE.JET_CANOPY,
        roughness: 0.1,
        metalness: 0.65,
      })
    );
    const metalMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b4252,
        roughness: 0.3,
        metalness: 0.78,
      })
    );
    const glowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffb72b,
      })
    );

    // 1. Central fuselage body
    const fuselageGeo = this.trackGeo(new THREE.BoxGeometry(0.64, 0.38, 2.05));
    const fuselage = new THREE.Mesh(fuselageGeo, hullMat);
    fuselage.position.set(0, 0, 0.12);
    fuselage.castShadow = true;
    group.add(fuselage);

    // 2. Tapered nose cone pointing -Z
    const noseGeo = this.trackGeo(new THREE.ConeGeometry(0.36, 1.05, 6));
    noseGeo.rotateX(-Math.PI / 2);
    const nose = new THREE.Mesh(noseGeo, accentYellowMat);
    nose.position.set(0, -0.02, -1.4);
    nose.castShadow = true;
    group.add(nose);

    // 3. Swept Delta Main Wings (ExtrudeGeometry with bevel)
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0.75);
    wingShape.lineTo(1.38, -0.45);
    wingShape.lineTo(1.32, -0.78);
    wingShape.lineTo(0, -0.45);
    wingShape.lineTo(-1.32, -0.78);
    wingShape.lineTo(-1.38, -0.45);
    wingShape.closePath();

    const wingGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(wingShape, {
        depth: 0.1,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.02,
        bevelSegments: 1,
      })
    );
    wingGeo.rotateX(-Math.PI / 2);
    const wings = new THREE.Mesh(wingGeo, hullMat);
    wings.position.set(0, -0.04, 0.12);
    wings.castShadow = true;
    group.add(wings);

    // 4. Wingtip red trim pods (left & right)
    const podGeo = this.trackGeo(new THREE.BoxGeometry(0.14, 0.16, 0.62));
    const leftPod = new THREE.Mesh(podGeo, accentRedMat);
    leftPod.position.set(-1.3, 0, 0.62);
    group.add(leftPod);

    const rightPod = new THREE.Mesh(podGeo, accentRedMat);
    rightPod.position.set(1.3, 0, 0.62);
    group.add(rightPod);

    // 5. Glossy fighter canopy bubble
    const canopyGeo = this.trackGeo(new THREE.BoxGeometry(0.38, 0.24, 0.92));
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.position.set(0, 0.24, -0.25);
    group.add(canopy);

    // 6. Twin angled vertical tail stabilizers
    const finGeo = this.trackGeo(new THREE.BoxGeometry(0.08, 0.56, 0.65));
    const leftFin = new THREE.Mesh(finGeo, accentRedMat);
    leftFin.position.set(-0.34, 0.34, 0.92);
    leftFin.rotation.z = 0.24;
    leftFin.castShadow = true;
    group.add(leftFin);

    const rightFin = new THREE.Mesh(finGeo, accentRedMat);
    rightFin.position.set(0.34, 0.34, 0.92);
    rightFin.rotation.z = -0.24;
    rightFin.castShadow = true;
    group.add(rightFin);

    // 7. Twin air intakes on fuselage flanks
    const intakeGeo = this.trackGeo(new THREE.BoxGeometry(0.22, 0.22, 0.72));
    const leftIntake = new THREE.Mesh(intakeGeo, accentYellowMat);
    leftIntake.position.set(-0.42, -0.02, -0.08);
    group.add(leftIntake);

    const rightIntake = new THREE.Mesh(intakeGeo, accentYellowMat);
    rightIntake.position.set(0.42, -0.02, -0.08);
    group.add(rightIntake);

    // 8. Rear metallic thruster nozzle
    const nozzleGeo = this.trackGeo(new THREE.CylinderGeometry(0.18, 0.24, 0.32, 8));
    nozzleGeo.rotateX(Math.PI / 2);
    const nozzle = new THREE.Mesh(nozzleGeo, metalMat);
    nozzle.position.set(0, 0, 1.24);
    group.add(nozzle);

    // 9. Animated afterburner flame cone
    const flameGeo = this.trackGeo(new THREE.ConeGeometry(0.17, 0.85, 6));
    flameGeo.rotateX(Math.PI / 2);
    const afterburner = new THREE.Mesh(flameGeo, glowMat);
    afterburner.position.set(0, 0, 1.72);
    group.add(afterburner);

    // Water-level contact shadow detached below jet
    const shadow = this.createContactShadow(1.5, 1.65, -1.25);

    return { group, afterburner, shadow };
  }

  /**
   * Composite 8-part Tanker Ship (30 pts). Bottom-centered at Y=0 (waterline).
   */
  public createTankerMesh(): THREE.Group {
    const group = new THREE.Group();

    const hullMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: ATARI_PALETTE.TANKER_HULL,
        roughness: 0.68,
        metalness: 0.15,
      })
    );
    const deckMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: ATARI_PALETTE.TANKER_DECK,
        roughness: 0.55,
        metalness: 0.25,
      })
    );
    const cabinMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: ATARI_PALETTE.TANKER_CABIN,
        roughness: 0.42,
        metalness: 0.12,
      })
    );
    const windowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x101828,
        roughness: 0.12,
        metalness: 0.7,
      })
    );
    const stripeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: ATARI_PALETTE.HELI_ACCENT,
        roughness: 0.35,
        metalness: 0.35,
      })
    );

    // 1. Main lower hull (oriented along X for horizontal river patrol)
    const lowerHull = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(3.8, 0.55, 1.35)),
      hullMat
    );
    lowerHull.position.set(0, 0.28, 0);
    lowerHull.castShadow = true;
    group.add(lowerHull);

    // 2. Pointed bow wedge (+X)
    const bowGeo = this.trackGeo(new THREE.ConeGeometry(0.76, 1.05, 4));
    bowGeo.rotateZ(-Math.PI / 2);
    bowGeo.rotateX(Math.PI / 4);
    const bow = new THREE.Mesh(bowGeo, hullMat);
    bow.position.set(2.38, 0.3, 0);
    bow.scale.set(1, 0.6, 1.15);
    group.add(bow);

    // 3. Upper naval deck plate
    const deck = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(3.55, 0.22, 1.2)),
      deckMat
    );
    deck.position.set(-0.05, 0.64, 0);
    group.add(deck);

    // 4. Cargo tank cylinders on foredeck
    const tankGeo = this.trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.9, 8));
    tankGeo.rotateZ(Math.PI / 2);
    const tank1 = new THREE.Mesh(tankGeo, stripeMat);
    tank1.position.set(0.95, 0.92, 0);
    group.add(tank1);

    // 5. Rear white bridge superstructure
    const bridge = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.15, 0.85, 1.02)),
      cabinMat
    );
    bridge.position.set(-0.82, 1.12, 0);
    bridge.castShadow = true;
    group.add(bridge);

    // 6. Dark glossy bridge windows
    const windows = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.2, 0.22, 0.88)),
      windowMat
    );
    windows.position.set(-0.82, 1.3, 0);
    group.add(windows);

    // 7. Smokestack with yellow collar
    const stack = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 0.72, 8)),
      hullMat
    );
    stack.position.set(-1.12, 1.75, 0);
    group.add(stack);

    // 8. Waterline foam wake shadow
    group.add(this.createContactShadow(2.8, 1.1, 0.03));

    return group;
  }

  /**
   * Composite 9-part Helicopter (60 pts) with animated main and tail rotors.
   */
  public createHelicopterMesh(): {
    group: THREE.Group;
    mainRotor: THREE.Object3D;
    tailRotor: THREE.Object3D;
  } {
    const group = new THREE.Group();

    const bodyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: ATARI_PALETTE.HELI_BODY,
        roughness: 0.45,
        metalness: 0.28,
      })
    );
    const accentMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: ATARI_PALETTE.HELI_ACCENT,
        roughness: 0.35,
        metalness: 0.35,
      })
    );
    const glassMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x132238,
        roughness: 0.1,
        metalness: 0.75,
      })
    );
    const darkMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: ATARI_PALETTE.HELI_ROTOR,
        roughness: 0.6,
        metalness: 0.55,
      })
    );

    const chassis = new THREE.Group();
    chassis.position.y = 1.45;
    group.add(chassis);

    // 1. Main fuselage pod
    const pod = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.75, 0.78, 0.92)),
      bodyMat
    );
    pod.castShadow = true;
    chassis.add(pod);

    // 2. Nose glass canopy
    const nose = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.68, 0.58, 0.82)),
      glassMat
    );
    nose.position.set(0.88, -0.04, 0);
    chassis.add(nose);

    // 3. Yellow military stripe
    const stripe = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.78, 0.18, 0.96)),
      accentMat
    );
    stripe.position.set(0, -0.06, 0);
    chassis.add(stripe);

    // 4. Tapered tail boom (-X)
    const boom = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.55, 0.24, 0.24)),
      bodyMat
    );
    boom.position.set(-1.55, 0.12, 0);
    chassis.add(boom);

    // 5. Tail vertical stabilizer
    const tailFin = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.32, 0.65, 0.1)),
      accentMat
    );
    tailFin.position.set(-2.22, 0.34, 0);
    chassis.add(tailFin);

    // 6. Spinning Tail Rotor
    const tailRotor = new THREE.Group();
    tailRotor.position.set(-2.24, 0.45, 0.12);
    const tailBlade = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.1, 0.62, 0.04)),
      darkMat
    );
    tailRotor.add(tailBlade);
    chassis.add(tailRotor);

    // 7. Twin Landing Skids
    const skidGeo = this.trackGeo(new THREE.BoxGeometry(1.9, 0.08, 0.09));
    const skidL = new THREE.Mesh(skidGeo, darkMat);
    skidL.position.set(0.1, -0.58, 0.44);
    chassis.add(skidL);
    const skidR = new THREE.Mesh(skidGeo, darkMat);
    skidR.position.set(0.1, -0.58, -0.44);
    chassis.add(skidR);

    // 8. Rotor Mast
    const mast = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.1, 0.12, 0.35, 8)),
      darkMat
    );
    mast.position.set(0.1, 0.52, 0);
    chassis.add(mast);

    // 9. Spinning Main Rotor Hub + Cross Blades
    const mainRotor = new THREE.Group();
    mainRotor.position.set(0.1, 0.7, 0);
    const blade1 = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(3.4, 0.05, 0.22)),
      darkMat
    );
    const blade2 = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.22, 0.05, 3.4)),
      darkMat
    );
    mainRotor.add(blade1, blade2);
    chassis.add(mainRotor);

    // Contact shadow on water
    group.add(this.createContactShadow(1.6, 1.3, 0.04));

    return { group, mainRotor, tailRotor };
  }

  /**
   * Composite 7-part Fuel Depot (80 pts if shot; refills fuel when flown over).
   * Features crisp CanvasTexture displaying vertical red/white FUEL lettering.
   */
  public createFuelDepotMesh(): THREE.Group {
    const group = new THREE.Group();

    const pontoonMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b4454,
        roughness: 0.65,
        metalness: 0.4,
      })
    );
    const fuelSiloMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.fuelLabelTex,
        roughness: 0.45,
        metalness: 0.12,
      })
    );
    const capMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: ATARI_PALETTE.FUEL_RED,
        roughness: 0.35,
        metalness: 0.3,
      })
    );
    const valveMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: ATARI_PALETTE.JET_YELLOW,
        roughness: 0.28,
        metalness: 0.55,
      })
    );
    const ringMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x5eead4,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );

    // 1. Floating dock pontoon base
    const base = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(2.3, 0.36, 3.3)),
      pontoonMat
    );
    base.position.set(0, 0.18, 0);
    base.castShadow = true;
    group.add(base);

    // 2. Main FUEL tank tower with CanvasTexture on sides & top visibility
    const silo = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.75, 2.55, 2.45)),
      fuelSiloMat
    );
    silo.position.set(0, 1.52, 0);
    silo.castShadow = true;
    group.add(silo);

    // 3. Top red beacon cap rim
    const topRim = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.9, 0.2, 2.6)),
      capMat
    );
    topRim.position.set(0, 2.86, 0);
    group.add(topRim);

    // 4 & 5. Twin yellow pressure domes on top
    const valveGeo = this.trackGeo(new THREE.CylinderGeometry(0.28, 0.32, 0.34, 10));
    const valve1 = new THREE.Mesh(valveGeo, valveMat);
    valve1.position.set(0, 3.1, -0.6);
    group.add(valve1);
    const valve2 = new THREE.Mesh(valveGeo, valveMat);
    valve2.position.set(0, 3.1, 0.6);
    group.add(valve2);

    // 6. Side bumper floats
    const floatGeo = this.trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 3.2, 8));
    floatGeo.rotateX(Math.PI / 2);
    const leftFloat = new THREE.Mesh(floatGeo, capMat);
    leftFloat.position.set(-1.18, 0.22, 0);
    group.add(leftFloat);
    const rightFloat = new THREE.Mesh(floatGeo, capMat);
    rightFloat.position.set(1.18, 0.22, 0);
    group.add(rightFloat);

    // 7. Refuel zone water halo indicator
    const haloGeo = this.trackGeo(new THREE.RingGeometry(1.85, 2.2, 24));
    haloGeo.rotateX(-Math.PI / 2);
    const halo = new THREE.Mesh(haloGeo, ringMat);
    halo.position.set(0, 0.05, 0);
    group.add(halo);

    return group;
  }

  /**
   * Composite 7-part High-Speed Enemy Jet (100 pts). Oriented along +X.
   */
  public createEnemyJetMesh(): THREE.Group {
    const group = new THREE.Group();

    const bodyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: ATARI_PALETTE.ENEMY_JET_MAIN,
        roughness: 0.38,
        metalness: 0.45,
      })
    );
    const trimMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: ATARI_PALETTE.ENEMY_JET_TRIM,
        roughness: 0.32,
        metalness: 0.3,
      })
    );
    const canopyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffe066,
        roughness: 0.15,
        metalness: 0.65,
      })
    );
    const flameMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: 0xff6a1a })
    );

    const chassis = new THREE.Group();
    chassis.position.y = 1.48;
    group.add(chassis);

    // 1. Sleek fuselage along X
    const fuselage = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(2.2, 0.34, 0.56)),
      bodyMat
    );
    fuselage.castShadow = true;
    chassis.add(fuselage);

    // 2. Sharp nose cone (+X)
    const noseGeo = this.trackGeo(new THREE.ConeGeometry(0.32, 0.95, 6));
    noseGeo.rotateZ(-Math.PI / 2);
    const nose = new THREE.Mesh(noseGeo, trimMat);
    nose.position.set(1.55, 0, 0);
    chassis.add(nose);

    // 3. Swept interceptor wings
    const wings = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.95, 0.08, 2.75)),
      bodyMat
    );
    wings.position.set(-0.15, -0.02, 0);
    wings.castShadow = true;
    chassis.add(wings);

    // 4. Wing orange racing stripes
    const wingStripe = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.28, 0.1, 2.78)),
      trimMat
    );
    wingStripe.position.set(0.08, -0.02, 0);
    chassis.add(wingStripe);

    // 5. Golden visor canopy
    const canopy = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.72, 0.24, 0.34)),
      canopyMat
    );
    canopy.position.set(0.35, 0.22, 0);
    chassis.add(canopy);

    // 6. Vertical tail fin
    const tail = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.55, 0.55, 0.08)),
      trimMat
    );
    tail.position.set(-0.92, 0.32, 0);
    chassis.add(tail);

    // 7. Afterburner glow (-X)
    const flameGeo = this.trackGeo(new THREE.ConeGeometry(0.18, 0.85, 6));
    flameGeo.rotateZ(Math.PI / 2);
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(-1.48, 0, 0);
    chassis.add(flame);

    group.add(this.createContactShadow(1.4, 1.35, 0.04));

    return group;
  }

  /**
   * Composite 3D Steel-Truss Highway Bridge (500 pts) + bank highway approaches.
   */
  public createBridgeMesh(spanWidth: number): {
    root: THREE.Group;
    destructibleSpan: THREE.Group;
  } {
    const root = new THREE.Group();
    const destructibleSpan = new THREE.Group();
    root.add(destructibleSpan);

    const roadMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.roadTex,
        roughness: 0.82,
        metalness: 0.05,
      })
    );
    const steelMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: ATARI_PALETTE.BRIDGE_STEEL,
        roughness: 0.38,
        metalness: 0.62,
      })
    );
    const pierMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: ATARI_PALETTE.BRIDGE_PIER,
        roughness: 0.82,
        metalness: 0.1,
      })
    );
    const hazardMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: ATARI_PALETTE.JET_RED,
        roughness: 0.45,
        metalness: 0.25,
      })
    );

    const deckY = 2.65;
    const roadDepth = 4.2;

    // Static highway roads extending out across both left & right canyon banks
    const outerRoadLen = 64;
    const sideRoadGeo = this.trackGeo(
      new THREE.BoxGeometry(outerRoadLen, 0.36, roadDepth)
    );
    const leftHighway = new THREE.Mesh(sideRoadGeo, roadMat);
    leftHighway.position.set(-(spanWidth / 2 + outerRoadLen / 2), deckY + 0.72, 0);
    leftHighway.receiveShadow = true;
    root.add(leftHighway);

    const rightHighway = new THREE.Mesh(sideRoadGeo, roadMat);
    rightHighway.position.set(spanWidth / 2 + outerRoadLen / 2, deckY + 0.72, 0);
    rightHighway.receiveShadow = true;
    root.add(rightHighway);

    // Concrete bank abutments (remain standing after bridge is blown up!)
    const abutmentGeo = this.trackGeo(new THREE.BoxGeometry(2.2, 3.6, roadDepth + 0.8));
    const leftAbut = new THREE.Mesh(abutmentGeo, pierMat);
    leftAbut.position.set(-spanWidth / 2 - 0.8, 1.8, 0);
    root.add(leftAbut);

    const rightAbut = new THREE.Mesh(abutmentGeo, pierMat);
    rightAbut.position.set(spanWidth / 2 + 0.8, 1.8, 0);
    root.add(rightAbut);

    // --- Destructible Center Span ---
    // 1. Center road deck
    const centerDeck = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(spanWidth + 0.8, 0.55, roadDepth)),
      roadMat
    );
    centerDeck.position.set(0, deckY, 0);
    centerDeck.castShadow = true;
    centerDeck.receiveShadow = true;
    destructibleSpan.add(centerDeck);

    // 2. Twin Steel Truss Side Girders + Overhead Crossbeams
    const beamGeo = this.trackGeo(new THREE.BoxGeometry(spanWidth + 0.4, 0.34, 0.34));
    const topFrontBeam = new THREE.Mesh(beamGeo, steelMat);
    topFrontBeam.position.set(0, deckY + 2.35, roadDepth / 2 - 0.2);
    destructibleSpan.add(topFrontBeam);

    const topBackBeam = new THREE.Mesh(beamGeo, steelMat);
    topBackBeam.position.set(0, deckY + 2.35, -roadDepth / 2 + 0.2);
    destructibleSpan.add(topBackBeam);

    const strutCount = Math.max(4, Math.floor(spanWidth / 2.2));
    const pillarGeo = this.trackGeo(new THREE.BoxGeometry(0.32, 2.35, 0.32));
    const crossGeo = this.trackGeo(new THREE.BoxGeometry(0.28, 0.28, roadDepth));
    for (let i = 0; i <= strutCount; i++) {
      const px = -spanWidth / 2 + (spanWidth * i) / strutCount;
      const pFront = new THREE.Mesh(pillarGeo, steelMat);
      pFront.position.set(px, deckY + 1.25, roadDepth / 2 - 0.2);
      destructibleSpan.add(pFront);

      const pBack = new THREE.Mesh(pillarGeo, steelMat);
      pBack.position.set(px, deckY + 1.25, -roadDepth / 2 + 0.2);
      destructibleSpan.add(pBack);

      const overhead = new THREE.Mesh(crossGeo, steelMat);
      overhead.position.set(px, deckY + 2.38, 0);
      destructibleSpan.add(overhead);
    }

    // 3. Red target warning bands & underwater support piers
    const pierGeo = this.trackGeo(new THREE.BoxGeometry(0.85, 2.6, roadDepth - 0.6));
    const leftPier = new THREE.Mesh(pierGeo, pierMat);
    leftPier.position.set(-spanWidth * 0.26, 1.3, 0);
    destructibleSpan.add(leftPier);

    const rightPier = new THREE.Mesh(pierGeo, pierMat);
    rightPier.position.set(spanWidth * 0.26, 1.3, 0);
    destructibleSpan.add(rightPier);

    const targetBand = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(spanWidth * 0.45, 0.62, roadDepth + 0.16)),
      hazardMat
    );
    targetBand.position.set(0, deckY, 0);
    destructibleSpan.add(targetBand);

    return { root, destructibleSpan };
  }

  /**
   * Composite 3-part Player Missile mesh.
   */
  public createMissileMesh(): THREE.Group {
    const group = new THREE.Group();

    const bodyMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: ATARI_PALETTE.MISSILE_CORE })
    );
    const tipMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: ATARI_PALETTE.MISSILE_TIP })
    );
    const finMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.4,
        metalness: 0.2,
      })
    );

    const body = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.22, 0.22, 1.25)),
      bodyMat
    );
    group.add(body);

    const tipGeo = this.trackGeo(new THREE.ConeGeometry(0.18, 0.48, 5));
    tipGeo.rotateX(-Math.PI / 2);
    const tip = new THREE.Mesh(tipGeo, tipMat);
    tip.position.set(0, 0, -0.82);
    group.add(tip);

    const fins = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.55, 0.08, 0.34)),
      finMat
    );
    fins.position.set(0, 0, 0.44);
    group.add(fins);

    return group;
  }

  /**
   * Composite 4-part Low-Poly Retro Pine Tree for canyon banks & islands.
   */
  public createPineTreeMesh(): THREE.Group {
    const group = new THREE.Group();

    const trunkMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x6b4423,
        roughness: 0.9,
        metalness: 0.02,
      })
    );
    const leafDark = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e6b24,
        roughness: 0.8,
        metalness: 0.05,
      })
    );
    const leafBright = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2f8f30,
        roughness: 0.78,
        metalness: 0.05,
      })
    );

    const trunk = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.22, 0.3, 1.1, 6)),
      trunkMat
    );
    trunk.position.y = 0.55;
    group.add(trunk);

    const tier1 = new THREE.Mesh(
      this.trackGeo(new THREE.ConeGeometry(1.35, 1.8, 6)),
      leafDark
    );
    tier1.position.y = 1.65;
    group.add(tier1);

    const tier2 = new THREE.Mesh(
      this.trackGeo(new THREE.ConeGeometry(1.05, 1.55, 6)),
      leafBright
    );
    tier2.position.y = 2.65;
    group.add(tier2);

    const tier3 = new THREE.Mesh(
      this.trackGeo(new THREE.ConeGeometry(0.68, 1.2, 6)),
      leafDark
    );
    tier3.position.y = 3.5;
    group.add(tier3);

    return group;
  }

  /**
   * Composite 5-part Retro Atari Canyon House for bank scenery.
   */
  public createHouseMesh(): THREE.Group {
    const group = new THREE.Group();

    const wallMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xefe6d5,
        roughness: 0.78,
        metalness: 0.05,
      })
    );
    const roofMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc2412d,
        roughness: 0.65,
        metalness: 0.1,
      })
    );
    const windowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2b3a55,
        roughness: 0.2,
        metalness: 0.4,
      })
    );

    const base = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(2.6, 1.65, 2.2)),
      wallMat
    );
    base.position.y = 0.825;
    group.add(base);

    const roofGeo = this.trackGeo(new THREE.ConeGeometry(2.15, 1.35, 4));
    roofGeo.rotateY(Math.PI / 4);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.y = 2.3;
    group.add(roof);

    const chimney = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.38, 0.9, 0.38)),
      roofMat
    );
    chimney.position.set(0.65, 2.45, -0.35);
    group.add(chimney);

    const win1 = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.45, 0.45, 2.26)),
      windowMat
    );
    win1.position.set(-0.55, 0.95, 0);
    group.add(win1);

    const win2 = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.45, 0.45, 2.26)),
      windowMat
    );
    win2.position.set(0.55, 0.95, 0);
    group.add(win2);

    return group;
  }

  /**
   * Zero-GC InstancedMesh 3D Explosion Particle System.
   */
  public createExplosionPool(capacity = 220): ExplosionParticlePool {
    const geo = this.trackGeo(new THREE.BoxGeometry(0.55, 0.55, 0.55));
    const mat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
      })
    );
    return new ExplosionParticlePool(geo, mat, capacity);
  }

  public dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
    this.geometries.length = 0;
    this.materials.length = 0;
    this.textures.length = 0;
  }
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

export class ExplosionParticlePool {
  public readonly mesh: THREE.InstancedMesh;
  private readonly particles: ParticleState[] = [];
  private cursor = 0;
  private readonly capacity: number;

  constructor(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    capacity: number
  ) {
    this.capacity = capacity;
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.frustumCulled = false;

    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < capacity; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        vrx: 0,
        vry: 0,
        scale: 0,
        age: 0,
        maxAge: 0.5,
        gravity: 16,
      });
      this.mesh.setMatrixAt(i, zeroMat);
      this.mesh.setColorAt(i, _color.setHex(0xffaa00));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  public burst(
    x: number,
    y: number,
    z: number,
    count: number,
    speed: number,
    palette: readonly number[] = [0xffe44d, 0xff7b1c, 0xe63222, 0x3b3f4a]
  ): void {
    for (let i = 0; i < count; i++) {
      const idx = this.cursor;
      this.cursor = (this.cursor + 1) % this.capacity;
      const p = this.particles[idx];

      const angle = Math.random() * Math.PI * 2;
      const elev = 0.25 + Math.random() * 0.95;
      const spd = speed * (0.45 + Math.random() * 0.9);

      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.8;
      p.y = y + Math.random() * 0.5;
      p.z = z + (Math.random() - 0.5) * 0.8;
      p.vx = Math.cos(angle) * spd;
      p.vy = elev * spd * 0.85;
      p.vz = Math.sin(angle) * spd;
      p.rx = Math.random() * Math.PI;
      p.ry = Math.random() * Math.PI;
      p.vrx = (Math.random() - 0.5) * 10;
      p.vry = (Math.random() - 0.5) * 10;
      p.scale = 0.55 + Math.random() * 1.15;
      p.age = 0;
      p.maxAge = 0.35 + Math.random() * 0.48;
      p.gravity = 18 + Math.random() * 10;

      const hex = palette[i % palette.length];
      _color.setHex(hex);
      this.mesh.setColorAt(idx, _color);
    }
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  public update(dt: number): void {
    let dirty = false;
    for (let i = 0; i < this.capacity; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;

      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        _dummy.position.set(0, -100, 0);
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        this.mesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.1) {
        p.y = 0.1;
        p.vy *= -0.35;
      }

      p.rx += p.vrx * dt;
      p.ry += p.vry * dt;

      const t = 1 - p.age / p.maxAge;
      const curScale = p.scale * t;

      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.rx, p.ry, 0);
      _dummy.scale.set(curScale, curScale, curScale);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
    }

    if (dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  public clear(): void {
    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.capacity; i++) {
      this.particles[i].active = false;
      this.mesh.setMatrixAt(i, zeroMat);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
