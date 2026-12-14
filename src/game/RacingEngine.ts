import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  AI_RIVALS,
  CAR_SPECS,
  TOTAL_RACERS,
  TRACK_HALF_WIDTH,
  TRACK_THEMES,
} from './constants';
import { SoundEngine } from './sound';
import { createContactShadowTexture, createGroundTexture } from './textures';
import { CircuitTrack, createCircuitTrack } from './track';
import {
  CameraMode,
  CarSpec,
  GameState,
  MiniMapCar,
  MiniMapPoint,
  RaceLength,
  RacerStanding,
  RaceTelemetry,
  TrackThemeId,
} from './types';
import { createLamborghiniCar, LamborghiniCarRig } from './vehicles';

interface RacerState {
  id: string;
  name: string;
  carName: string;
  color: string;
  isPlayer: boolean;
  rig: LamborghiniCarRig;
  x: number;
  z: number;
  heading: number;
  speedMs: number;
  trackIdx: number;
  s: number;
  d: number;
  lap: number; // 0 before first gantry cross, 1..totalLaps during race
  lapStartTimeSec: number;
  bestLapSec: number | null;
  finishTimeSec: number | null;
  // AI fields
  targetD: number;
  basePace: number;
  laneChangeTimer: number;
}

interface SparkParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export interface EngineCallbacks {
  onTelemetry: (telemetry: RaceTelemetry) => void;
  onRaceFinish: (finalTelemetry: RaceTelemetry) => void;
  onWebGLContextLost: (lost: boolean) => void;
}

export interface TouchControlsState {
  left: boolean;
  right: boolean;
  gas: boolean;
  brake: boolean;
  nitro: boolean;
}

const _dummy = new THREE.Object3D();

export class RacingEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private sound: SoundEngine;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private isSoftwareGl = false;
  private maxAnisotropy = 1;

  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;

  private track!: CircuitTrack;
  private groundMesh!: THREE.Mesh;
  private groundMaterial!: THREE.MeshStandardMaterial;
  private groundTexture!: THREE.CanvasTexture;
  private contactShadowTex!: THREE.CanvasTexture;

  private racers: RacerState[] = [];
  private playerRacer!: RacerState;

  private sparkMesh!: THREE.InstancedMesh;
  private sparks: SparkParticle[] = [];

  private currentSpec: CarSpec = CAR_SPECS[0];
  private currentThemeId: TrackThemeId = 'sunset';
  private totalLaps: RaceLength = 3;
  private cameraMode: CameraMode = 'chase';
  private gameState: GameState = 'TITLE_MENU';

  // Input
  private keys = new Set<string>();
  private touch: TouchControlsState = {
    left: false,
    right: false,
    gas: false,
    brake: false,
    nitro: false,
  };

  // Race state
  private countdownElapsed = 0;
  private lastCountdownStep = 4;
  private raceTimeSec = 0;
  private nitro = 100;
  private maxSpeedReached = 0;
  private overtakes = 0;
  private lastPlayerPos = TOTAL_RACERS;
  private lastGear = 1;
  private shakeIntensity = 0;
  private visualSteer = 0;
  private visualRoll = 0;
  private visualPitch = 0;
  private isDrafting = false;

  private calloutId = 0;
  private activeCallout: RaceTelemetry['callout'] = null;
  private calloutTimer = 0;

  // Camera smoothing
  private camPos = new THREE.Vector3(0, 3, 20);
  private camLook = new THREE.Vector3(0, 1, 0);
  private camFov = 64;
  private titleOrbitAngle = 0.55;

  // Loop
  private frameId = 0;
  private lastTime = 0;
  private hudEmitAccum = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    sound: SoundEngine,
    callbacks: EngineCallbacks,
    initialSpec: CarSpec,
    initialTheme: TrackThemeId,
    initialCamera: CameraMode,
  ) {
    this.container = container;
    this.sound = sound;
    this.callbacks = callbacks;
    this.currentSpec = initialSpec;
    this.currentThemeId = initialTheme;
    this.cameraMode = initialCamera;

    this.initRenderer();
    this.initScene();
    this.initTrackAndGround();
    this.initRacers();
    this.initSparks();
    this.applyTheme(initialTheme);
    this.placeGridPositions();

    this.bindEvents();
    this.lastTime = performance.now();
    this.tick();
  }

  public getMiniMapPoints(): MiniMapPoint[] {
    return this.track.miniMapPoints;
  }

  private detectSoftwareGl(): boolean {
    try {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return false;
    }
  }

  private initRenderer(): void {
    this.isSoftwareGl = this.detectSoftwareGl();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);
  }

  private initScene(): void {
    this.scene = new THREE.Scene();

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(
      new RoomEnvironment(),
      0.04,
    ).texture;
    pmremGenerator.dispose();

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(64, width / height, 0.2, 650);

    this.hemiLight = new THREE.HemisphereLight(0xf59e0b, 0x1e293b, 0.95);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffb36b, 2.3);
    this.keyLight.position.set(30, 45, 20);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
    const d = 30;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 110;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.75);
    this.rimLight.position.set(-25, 16, -28);
    this.scene.add(this.rimLight);
  }

  private initTrackAndGround(): void {
    const theme = TRACK_THEMES[this.currentThemeId];
    this.contactShadowTex = createContactShadowTexture();

    this.track = createCircuitTrack(theme, this.maxAnisotropy);
    this.scene.add(this.track.group);

    this.groundTexture = createGroundTexture(this.maxAnisotropy, theme);
    const groundGeo = new THREE.PlaneGeometry(1400, 1400);
    groundGeo.rotateX(-Math.PI / 2);
    this.groundMaterial = new THREE.MeshStandardMaterial({
      map: this.groundTexture,
      roughness: 0.96,
      metalness: 0.0,
    });
    this.groundMesh = new THREE.Mesh(groundGeo, this.groundMaterial);
    this.groundMesh.position.set(140, -0.04, 30);
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh);
  }

  private initRacers(): void {
    // 5 AI Rival Lamborghinis (P1..P5)
    AI_RIVALS.forEach((ai) => {
      const rig = createLamborghiniCar(
        ai.colorHex,
        0xf8fafc,
        this.contactShadowTex,
      );
      this.scene.add(rig.group);
      this.racers.push({
        id: ai.id,
        name: ai.name,
        carName: ai.carName,
        color: ai.cssColor,
        isPlayer: false,
        rig,
        x: 0,
        z: 0,
        heading: 0,
        speedMs: 0,
        trackIdx: 0,
        s: 0,
        d: 0,
        lap: 0,
        lapStartTimeSec: 0,
        bestLapSec: null,
        finishTimeSec: null,
        targetD: 0,
        basePace: ai.pace,
        laneChangeTimer: 0.5 + Math.random() * 1.5,
      });
    });

    // Player Lamborghini (P6)
    const playerRig = createLamborghiniCar(
      this.currentSpec.colorHex,
      this.currentSpec.accentHex,
      this.contactShadowTex,
    );
    this.scene.add(playerRig.group);
    this.playerRacer = {
      id: 'player',
      name: 'You',
      carName: this.currentSpec.name,
      color: this.currentSpec.cssColor,
      isPlayer: true,
      rig: playerRig,
      x: 0,
      z: 0,
      heading: 0,
      speedMs: 0,
      trackIdx: 0,
      s: 0,
      d: 0,
      lap: 0,
      lapStartTimeSec: 0,
      bestLapSec: null,
      finishTimeSec: null,
      targetD: 0,
      basePace: 1,
      laneChangeTimer: 0,
    };
    this.racers.push(this.playerRacer);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private initSparks(): void {
    const sparkGeo = new THREE.BoxGeometry(0.14, 0.14, 0.42);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, 40);
    this.sparkMesh.frustumCulled = false;
    for (let i = 0; i < 40; i++) {
      this.sparks.push({
        active: false,
        x: 0,
        y: -20,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.4,
      });
    }
    this.scene.add(this.sparkMesh);
  }

  private placeGridPositions(): void {
    const L = this.track.totalLength;
    // Place P1..P6 staggered behind the Start/Finish gantry (s = L - 8 .. L - 43)
    this.racers.forEach((r, idx) => {
      const gridDistBehind = 8 + idx * 7.2;
      const s = L - gridDistBehind;
      const d = idx % 2 === 0 ? -3.2 : 3.2;
      const sample = this.track.sampleAtS(s);
      const heading = Math.atan2(-sample.tangent.x, -sample.tangent.z);

      r.x = sample.pos.x + sample.right.x * d;
      r.z = sample.pos.z + sample.right.z * d;
      r.heading = heading;
      r.speedMs = 0;
      r.s = s;
      r.d = d;
      r.targetD = d;
      r.lap = 0;
      r.lapStartTimeSec = 0;
      r.bestLapSec = null;
      r.finishTimeSec = null;

      const proj = this.track.projectToTrack(r.x, r.z, -1);
      r.trackIdx = proj.idx;

      r.rig.group.position.set(r.x, 0, r.z);
      r.rig.group.rotation.set(0, r.heading, 0);
      r.rig.chassisGroup.rotation.set(0, 0, 0);
      for (const f of r.rig.nitroFlames) f.visible = false;
    });

    this.track.setGantryLights(0, false);
  }

  public applyTheme(themeId: TrackThemeId): void {
    this.currentThemeId = themeId;
    const theme = TRACK_THEMES[themeId];

    this.scene.background = new THREE.Color(theme.skyHex);
    this.scene.fog = new THREE.FogExp2(theme.fogHex, theme.fogDensity);

    this.hemiLight.color.setHex(theme.hemiSky);
    this.hemiLight.groundColor.setHex(theme.hemiGround);
    this.hemiLight.intensity = theme.hemiIntensity;

    this.keyLight.color.setHex(theme.sunColor);
    this.keyLight.intensity = theme.sunIntensity;

    this.track.applyTheme(theme, this.maxAnisotropy);

    const prevGround = this.groundTexture;
    this.groundTexture = createGroundTexture(this.maxAnisotropy, theme);
    this.groundMaterial.map = this.groundTexture;
    this.groundMaterial.needsUpdate = true;
    prevGround?.dispose();
  }

  public applyCarSpec(spec: CarSpec): void {
    this.currentSpec = spec;
    this.playerRacer.carName = spec.name;
    this.playerRacer.color = spec.cssColor;
    this.playerRacer.rig.setCarSpec(spec);
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
  }

  public setTouchInput(partial: Partial<TouchControlsState>): void {
    this.touch = { ...this.touch, ...partial };
  }

  public startRace(laps: RaceLength): void {
    this.totalLaps = laps;
    this.sound.unlock();
    this.placeGridPositions();

    this.gameState = 'COUNTDOWN';
    this.countdownElapsed = 0;
    this.lastCountdownStep = 4;
    this.raceTimeSec = 0;
    this.nitro = 100;
    this.maxSpeedReached = 0;
    this.overtakes = 0;
    this.lastPlayerPos = TOTAL_RACERS;
    this.lastGear = 1;
    this.shakeIntensity = 0;
    this.visualSteer = 0;
    this.visualRoll = 0;
    this.visualPitch = 0;
    this.isDrafting = false;
    this.activeCallout = null;
    this.calloutTimer = 0;

    // Snap camera behind player on starting grid
    const fwdX = -Math.sin(this.playerRacer.heading);
    const fwdZ = -Math.cos(this.playerRacer.heading);
    this.camPos.set(
      this.playerRacer.x - fwdX * 6.8,
      2.7,
      this.playerRacer.z - fwdZ * 6.8,
    );
    this.camLook.set(
      this.playerRacer.x + fwdX * 14,
      0.9,
      this.playerRacer.z + fwdZ * 14,
    );

    this.emitTelemetry(0, 0.25, 1, false, 3);
  }

  public setPaused(paused: boolean): void {
    if (this.gameState === 'PLAYING' && paused) {
      this.gameState = 'PAUSED';
      this.sound.updateEngine(0, false, false);
    } else if (this.gameState === 'PAUSED' && !paused) {
      this.gameState = 'PLAYING';
      this.lastTime = performance.now();
    }
  }

  public returnToTitle(): void {
    this.gameState = 'TITLE_MENU';
    this.sound.updateEngine(0, false, false);
    this.placeGridPositions();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private onResize = (): void => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onWebGLContextLost(true);
  };

  private onContextRestored = (): void => {
    this.callbacks.onWebGLContextLost(false);
  };

  private triggerCallout(
    label: string,
    detail: string,
    tone: 'amber' | 'cyan' | 'emerald' | 'red',
  ): void {
    this.calloutId += 1;
    this.activeCallout = { id: this.calloutId, label, detail, tone };
    this.calloutTimer = 1.9;
  }

  private emitSparks(x: number, y: number, z: number, count: number): void {
    let spawned = 0;
    for (const s of this.sparks) {
      if (!s.active) {
        s.active = true;
        s.x = x + (Math.random() - 0.5) * 0.5;
        s.y = y + Math.random() * 0.35;
        s.z = z + (Math.random() - 0.5) * 0.5;
        s.vx = (Math.random() - 0.5) * 12;
        s.vy = 2 + Math.random() * 6;
        s.vz = (Math.random() - 0.5) * 12;
        s.life = 0;
        s.maxLife = 0.28 + Math.random() * 0.22;
        spawned++;
        if (spawned >= count) break;
      }
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    this.stepSimulation(dt);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private stepSimulation(dt: number): void {
    if (this.gameState === 'TITLE_MENU') {
      // Smooth showcase orbit around the Lamborghini on the starting grid
      this.titleOrbitAngle += dt * 0.28;
      const p = this.playerRacer;
      const orbitR = 6.2;
      const targetX = p.x + Math.sin(this.titleOrbitAngle) * orbitR;
      const targetZ = p.z + Math.cos(this.titleOrbitAngle) * orbitR;
      this.camPos.x = THREE.MathUtils.damp(this.camPos.x, targetX, 4, dt);
      this.camPos.y = THREE.MathUtils.damp(this.camPos.y, 1.95, 4, dt);
      this.camPos.z = THREE.MathUtils.damp(this.camPos.z, targetZ, 4, dt);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(p.x, 0.65, p.z);
      this.keyLight.position.set(p.x + 25, 35, p.z + 18);
      this.keyLight.target.position.set(p.x, 0, p.z);
      return;
    }

    if (this.gameState === 'COUNTDOWN') {
      this.countdownElapsed += dt;
      const remaining = Math.ceil(3 - this.countdownElapsed);
      const step = Math.max(0, remaining);

      if (step < this.lastCountdownStep) {
        this.lastCountdownStep = step;
        if (step === 3) {
          this.track.setGantryLights(2, false);
          this.sound.playCountdownBeep(false);
        } else if (step === 2) {
          this.track.setGantryLights(4, false);
          this.sound.playCountdownBeep(false);
        } else if (step === 1) {
          this.track.setGantryLights(5, false);
          this.sound.playCountdownBeep(false);
        } else {
          this.track.setGantryLights(5, true);
          this.sound.playCountdownBeep(true);
          this.gameState = 'PLAYING';
          this.triggerCallout('LIGHTS OUT', 'GO! RACE STARTED', 'emerald');
        }
      }

      // Allow grid revving audio
      const gasHeld = this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touch.gas;
      const revRpm = gasHeld ? 0.82 + Math.sin(this.countdownElapsed * 28) * 0.08 : 0.24;
      this.sound.updateEngine(revRpm, true, false);
      this.updateCamera(dt, 0, false, 0);
      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.033) {
        this.hudEmitAccum = 0;
        this.emitTelemetry(0, revRpm, 1, false, step);
      }
      return;
    }

    if (this.gameState !== 'PLAYING') {
      return;
    }

    this.raceTimeSec += dt;
    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) this.activeCallout = null;
    }

    // 1. Update Player Car
    const { speedKmh, rpmNormalized, gear, isBoosting, steerInput } =
      this.stepPlayer(dt);

    // 2. Update 5 AI Rivals
    for (const r of this.racers) {
      if (!r.isPlayer) {
        this.stepAI(r, dt);
      }
    }

    // 3. Car-to-Car Rubbing Collisions
    this.resolveCarCollisions();

    // 4. Compute Live Standings & Overtakes
    const sorted = this.computeSortedStandings();
    const playerPos = sorted.find((s) => s.isPlayer)?.position ?? TOTAL_RACERS;
    if (playerPos < this.lastPlayerPos && this.raceTimeSec > 1.5) {
      this.overtakes += this.lastPlayerPos - playerPos;
      this.sound.playOvertake();
      this.triggerCallout(`OVERTAKE · P${playerPos}`, 'POSITION GAINED', 'amber');
    }
    this.lastPlayerPos = playerPos;

    // 5. Update Sparks & Camera
    this.updateSparks(dt);
    const speedRatio = THREE.MathUtils.clamp(
      speedKmh / (this.currentSpec.topSpeedKmh * 1.15),
      0,
      1,
    );
    this.updateCamera(dt, speedRatio, isBoosting, steerInput);

    // 6. Check Race Finish
    if (this.playerRacer.lap > this.totalLaps) {
      this.finishRace(sorted);
      return;
    }

    // 7. Throttled Telemetry
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.033) {
      this.hudEmitAccum = 0;
      this.emitTelemetry(speedKmh, rpmNormalized, gear, isBoosting, 0, sorted);
    }
  }

  private stepPlayer(dt: number): {
    speedKmh: number;
    rpmNormalized: number;
    gear: number;
    isBoosting: boolean;
    steerInput: number;
  } {
    const p = this.playerRacer;
    const steerLeft = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touch.left;
    const steerRight = this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touch.right;
    const gas = this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touch.gas;
    const brake = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touch.brake;
    const wantsNitro =
      this.keys.has('Space') ||
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.touch.nitro;

    // Check Slipstream / Drafting behind any rival
    this.isDrafting = false;
    for (const r of this.racers) {
      if (r.isPlayer) continue;
      let ds = r.s - p.s;
      if (ds < 0) ds += this.track.totalLength;
      if (ds > 3 && ds < 22 && Math.abs(r.d - p.d) < 2.1 && p.speedMs > 28) {
        this.isDrafting = true;
        break;
      }
    }

    const isBoosting = wantsNitro && this.nitro > 1.5 && !brake;
    if (isBoosting) {
      this.nitro = Math.max(0, this.nitro - this.currentSpec.nitroBurnRate * dt);
    } else {
      const regen = this.isDrafting ? 7.5 : 2.6;
      this.nitro = Math.min(100, this.nitro + regen * dt);
    }

    const topSpeedMs =
      (this.currentSpec.topSpeedKmh / 3.6) *
      (isBoosting ? 1.18 : this.isDrafting ? 1.07 : 1.0);

    if (isBoosting) {
      p.speedMs += 40 * this.currentSpec.accelMultiplier * dt;
    } else if (gas) {
      const accelCurve = Math.max(0.22, 1 - (p.speedMs / topSpeedMs) * 0.74);
      p.speedMs += 31 * this.currentSpec.accelMultiplier * accelCurve * dt;
    } else if (brake) {
      p.speedMs -= 52 * dt;
    } else {
      p.speedMs -= 11 * dt;
    }

    p.speedMs = THREE.MathUtils.clamp(p.speedMs, 0, topSpeedMs);
    const speedKmh = p.speedMs * 3.6;
    if (speedKmh > this.maxSpeedReached) {
      this.maxSpeedReached = speedKmh;
    }

    // Steering
    const steerInput = (steerLeft ? 1 : 0) - (steerRight ? 1 : 0);
    this.visualSteer = THREE.MathUtils.damp(this.visualSteer, steerInput, 14, dt);
    const speedSteerFactor = THREE.MathUtils.clamp(p.speedMs / 18, 0.25, 1.0);
    const turnRate =
      1.68 * this.currentSpec.handlingMultiplier * speedSteerFactor * this.visualSteer;
    p.heading += turnRate * dt;

    // Move in world space
    const fwdX = -Math.sin(p.heading);
    const fwdZ = -Math.cos(p.heading);
    p.x += fwdX * p.speedMs * dt;
    p.z += fwdZ * p.speedMs * dt;

    // Project onto circuit & check barrier bounds + lap wrap
    const prevS = p.s;
    const proj = this.track.projectToTrack(p.x, p.z, p.trackIdx);
    p.trackIdx = proj.idx;

    const maxD = TRACK_HALF_WIDTH - 1.1;
    let clampedD = proj.d;
    if (Math.abs(proj.d) > maxD) {
      clampedD = Math.sign(proj.d) * maxD;
      p.x = proj.centerPos.x + proj.right.x * clampedD + proj.tangent.x * (proj.s - this.track.samples[proj.idx].s);
      p.z = proj.centerPos.z + proj.right.z * clampedD + proj.tangent.z * (proj.s - this.track.samples[proj.idx].s);
      // Gently align heading along track barrier so car slides instead of getting stuck
      const trackHeading = Math.atan2(-proj.tangent.x, -proj.tangent.z);
      const diff = Math.atan2(Math.sin(trackHeading - p.heading), Math.cos(trackHeading - p.heading));
      p.heading += diff * 0.28;
      if (p.speedMs > 18) {
        p.speedMs *= 0.965;
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.16);
        this.emitSparks(p.x, 0.35, p.z, 3);
      }
    }
    p.s = proj.s;
    p.d = clampedD;

    // Lap crossing check
    const L = this.track.totalLength;
    if (prevS > L * 0.8 && p.s < L * 0.2) {
      p.lap += 1;
      if (p.lap >= 2) {
        const lapTime = this.raceTimeSec - p.lapStartTimeSec;
        if (p.bestLapSec === null || lapTime < p.bestLapSec) {
          p.bestLapSec = lapTime;
        }
        p.lapStartTimeSec = this.raceTimeSec;
        const isFinal = p.lap > this.totalLaps;
        this.sound.playLapComplete(isFinal);
        if (!isFinal) {
          this.triggerCallout(
            `LAP ${p.lap - 1} COMPLETE`,
            `${lapTime.toFixed(2)}s`,
            'cyan',
          );
        }
      } else {
        p.lapStartTimeSec = this.raceTimeSec;
      }
    } else if (prevS < L * 0.2 && p.s > L * 0.8) {
      p.lap -= 1;
    }

    // Update car mesh transforms & animations
    p.rig.group.position.set(p.x, 0, p.z);
    p.rig.group.rotation.set(0, p.heading, 0);

    this.visualRoll = THREE.MathUtils.damp(this.visualRoll, -steerInput * 0.055 * speedSteerFactor, 10, dt);
    this.visualPitch = THREE.MathUtils.damp(
      this.visualPitch,
      isBoosting ? 0.032 : brake ? -0.042 : gas ? 0.014 : 0,
      10,
      dt,
    );
    p.rig.chassisGroup.rotation.set(this.visualPitch, steerInput * 0.04, this.visualRoll);

    p.rig.brakeLightMat.emissiveIntensity = brake ? 4.4 : 1.9;
    for (const f of p.rig.nitroFlames) {
      f.visible = isBoosting;
      if (isBoosting) f.scale.set(1, 1, 0.85 + Math.random() * 0.55);
    }

    const wheelRot = (p.speedMs * dt) / 0.36;
    for (const w of p.rig.wheels) w.rotation.x -= wheelRot;
    for (const pivot of p.rig.frontWheelPivots) {
      pivot.rotation.y = THREE.MathUtils.damp(pivot.rotation.y, steerInput * 0.32, 14, dt);
    }

    // Gearbox & Sound
    const speedRatio = THREE.MathUtils.clamp(speedKmh / (this.currentSpec.topSpeedKmh * 1.12), 0, 1);
    const gear = Math.min(6, Math.max(1, Math.floor(speedRatio * 5.99) + 1));
    if (gear > this.lastGear && (gas || isBoosting)) {
      this.sound.playShift();
    }
    this.lastGear = gear;
    const gearFloor = (gear - 1) / 6;
    const gearCeil = gear / 6;
    const rpmNormalized = THREE.MathUtils.clamp(
      0.26 + ((speedRatio - gearFloor) / (gearCeil - gearFloor)) * 0.72,
      0.2,
      1.0,
    );
    this.sound.updateEngine(rpmNormalized, true, isBoosting);

    return { speedKmh, rpmNormalized, gear, isBoosting, steerInput };
  }

  private stepAI(r: RacerState, dt: number): void {
    const L = this.track.totalLength;
    const currentSample = this.track.samples[r.trackIdx];

    // Shift racing line occasionally or when blocked ahead
    r.laneChangeTimer -= dt;
    let blockedAhead = false;
    for (const other of this.racers) {
      if (other === r) continue;
      let ds = other.s - r.s;
      if (ds < 0) ds += L;
      if (ds > 2 && ds < 16 && Math.abs(other.d - r.d) < 2.4) {
        blockedAhead = true;
        break;
      }
    }
    if (blockedAhead || r.laneChangeTimer <= 0) {
      r.laneChangeTimer = 1.6 + Math.random() * 2.2;
      r.targetD = THREE.MathUtils.clamp(
        blockedAhead ? (r.d > 0 ? -3.4 : 3.4) : (Math.random() - 0.5) * 9.5,
        -5.6,
        5.6,
      );
    }

    // Look ahead along track spline
    const lookAheadS = (r.s + 22) % L;
    const targetSample = this.track.sampleAtS(lookAheadS);
    const tx = targetSample.pos.x + targetSample.right.x * r.targetD;
    const tz = targetSample.pos.z + targetSample.right.z * r.targetD;

    const desiredHeading = Math.atan2(-(tx - r.x), -(tz - r.z));
    const headingErr = Math.atan2(
      Math.sin(desiredHeading - r.heading),
      Math.cos(desiredHeading - r.heading),
    );
    r.heading += THREE.MathUtils.clamp(headingErr * 4.8, -2.4, 2.4) * dt;

    // Corner speed modulation + subtle rubber-banding so races stay exciting
    const cornerSlowdown = currentSample.curvature > 0.08 ? 0.76 : currentSample.curvature > 0.03 ? 0.89 : 1.0;
    const baseTopMs = (322 / 3.6) * r.basePace * cornerSlowdown;
    const targetSpeed = Math.max(24, baseTopMs);

    if (r.speedMs < targetSpeed) {
      r.speedMs += 26 * dt;
    } else {
      r.speedMs -= 28 * dt;
    }
    r.speedMs = Math.max(0, r.speedMs);

    const fwdX = -Math.sin(r.heading);
    const fwdZ = -Math.cos(r.heading);
    r.x += fwdX * r.speedMs * dt;
    r.z += fwdZ * r.speedMs * dt;

    const prevS = r.s;
    const proj = this.track.projectToTrack(r.x, r.z, r.trackIdx);
    r.trackIdx = proj.idx;
    r.s = proj.s;
    r.d = THREE.MathUtils.clamp(proj.d, -(TRACK_HALF_WIDTH - 1.2), TRACK_HALF_WIDTH - 1.2);

    if (prevS > L * 0.8 && r.s < L * 0.2) {
      r.lap += 1;
      if (r.lap >= 2) {
        const lapTime = this.raceTimeSec - r.lapStartTimeSec;
        if (r.bestLapSec === null || lapTime < r.bestLapSec) {
          r.bestLapSec = lapTime;
        }
        r.lapStartTimeSec = this.raceTimeSec;
        if (r.lap > this.totalLaps && r.finishTimeSec === null) {
          r.finishTimeSec = this.raceTimeSec;
        }
      } else {
        r.lapStartTimeSec = this.raceTimeSec;
      }
    }

    r.rig.group.position.set(r.x, 0, r.z);
    r.rig.group.rotation.set(0, r.heading, 0);
    const wheelRot = (r.speedMs * dt) / 0.36;
    for (const w of r.rig.wheels) w.rotation.x -= wheelRot;
  }

  private resolveCarCollisions(): void {
    const minSepX = 2.05;
    const minSepZ = 4.25;

    for (let i = 0; i < this.racers.length; i++) {
      for (let j = i + 1; j < this.racers.length; j++) {
        const a = this.racers[i];
        const b = this.racers[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const distSq = dx * dx + dz * dz;
        const minR = 2.65;
        if (distSq < minR * minR && distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const overlap = (minR - dist) * 0.5;
          const nx = dx / dist;
          const nz = dz / dist;
          a.x -= nx * overlap;
          a.z -= nz * overlap;
          b.x += nx * overlap;
          b.z += nz * overlap;

          if (a.isPlayer || b.isPlayer) {
            const relSpeed = Math.abs(a.speedMs - b.speedMs);
            if (relSpeed > 4) {
              this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
              this.emitSparks((a.x + b.x) / 2, 0.5, (a.z + b.z) / 2, 6);
              this.sound.playCollision(relSpeed > 18);
            }
            a.speedMs *= 0.96;
            b.speedMs *= 0.96;
          }
        } else if (Math.abs(dx) < minSepX && Math.abs(dz) < minSepZ) {
          // Keep longitudinal spacing tidy on start
        }
      }
    }
  }

  private computeSortedStandings(): RacerStanding[] {
    const L = this.track.totalLength;
    const list: RacerStanding[] = this.racers.map((r) => ({
      id: r.id,
      name: r.name,
      carName: r.carName,
      color: r.color,
      isPlayer: r.isPlayer,
      position: 1,
      lap: Math.min(this.totalLaps, Math.max(1, r.lap)),
      totalProgress: r.lap * L + r.s,
      finishTimeSec: r.finishTimeSec,
      bestLapSec: r.bestLapSec,
    }));

    list.sort((a, b) => {
      if (a.finishTimeSec !== null && b.finishTimeSec !== null) {
        return a.finishTimeSec - b.finishTimeSec;
      }
      if (a.finishTimeSec !== null) return -1;
      if (b.finishTimeSec !== null) return 1;
      return b.totalProgress - a.totalProgress;
    });

    list.forEach((item, idx) => {
      item.position = idx + 1;
    });
    return list;
  }

  private updateSparks(dt: number): void {
    for (let i = 0; i < this.sparks.length; i++) {
      const s = this.sparks[i];
      if (!s.active) {
        _dummy.position.set(0, -50, 0);
        _dummy.scale.set(0.001, 0.001, 0.001);
        _dummy.updateMatrix();
        this.sparkMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        continue;
      }
      s.vy -= 18 * dt;
      s.x += s.vx * dt;
      s.y = Math.max(0.05, s.y + s.vy * dt);
      s.z += s.vz * dt;
      const fade = 1 - s.life / s.maxLife;
      _dummy.position.set(s.x, s.y, s.z);
      _dummy.scale.set(fade, fade, fade * 1.5);
      _dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;
  }

  private updateCamera(
    dt: number,
    speedRatio: number,
    isBoosting: boolean,
    steerInput: number,
  ): void {
    const p = this.playerRacer;
    const fwdX = -Math.sin(p.heading);
    const fwdZ = -Math.cos(p.heading);

    if (this.shakeIntensity > 0) {
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.0);
    }
    const shakeX = (Math.random() - 0.5) * this.shakeIntensity;
    const shakeY = (Math.random() - 0.5) * this.shakeIntensity * 0.7;

    let targetPosX = p.x;
    let targetPosY = 2.6;
    let targetPosZ = p.z;
    let targetLookX = p.x + fwdX * 18;
    let targetLookY = 0.85;
    let targetLookZ = p.z + fwdZ * 18;
    let targetFov = 62 + speedRatio * 18 + (isBoosting ? 7 : 0);

    if (this.cameraMode === 'chase') {
      const distBack = 6.2 + (isBoosting ? 0.55 : 0);
      targetPosX = p.x - fwdX * distBack;
      targetPosY = 2.55 + speedRatio * 0.25;
      targetPosZ = p.z - fwdZ * distBack;
    } else if (this.cameraMode === 'hood') {
      targetPosX = p.x + fwdX * 0.35;
      targetPosY = 1.15;
      targetPosZ = p.z + fwdZ * 0.35;
      targetLookX = p.x + fwdX * 26;
      targetLookZ = p.z + fwdZ * 26;
      targetFov += 4;
    } else {
      targetPosX = p.x + fwdX * 2.25;
      targetPosY = 0.65;
      targetPosZ = p.z + fwdZ * 2.25;
      targetLookX = p.x + fwdX * 30;
      targetLookZ = p.z + fwdZ * 30;
      targetFov += 8;
    }

    const dampLambda = this.cameraMode === 'chase' ? 12 : 30;
    this.camPos.x = THREE.MathUtils.damp(this.camPos.x, targetPosX, dampLambda, dt);
    this.camPos.y = THREE.MathUtils.damp(this.camPos.y, targetPosY, dampLambda, dt);
    this.camPos.z = THREE.MathUtils.damp(this.camPos.z, targetPosZ, dampLambda, dt);

    this.camLook.x = THREE.MathUtils.damp(this.camLook.x, targetLookX, 16, dt);
    this.camLook.y = THREE.MathUtils.damp(this.camLook.y, targetLookY, 16, dt);
    this.camLook.z = THREE.MathUtils.damp(this.camLook.z, targetLookZ, 16, dt);

    this.camFov = THREE.MathUtils.damp(this.camFov, targetFov, 7, dt);
    if (Math.abs(this.camera.fov - this.camFov) > 0.05) {
      this.camera.fov = this.camFov;
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.set(
      this.camPos.x + shakeX,
      this.camPos.y + shakeY,
      this.camPos.z,
    );
    this.camera.lookAt(this.camLook);
    this.camera.rotation.z += steerInput * 0.025 * speedRatio;

    this.keyLight.position.set(p.x + 28, 40, p.z + 20);
    this.keyLight.target.position.set(p.x, 0, p.z);
  }

  private finishRace(sorted: RacerStanding[]): void {
    this.gameState = 'GAME_OVER';
    this.playerRacer.finishTimeSec = this.raceTimeSec;
    this.sound.updateEngine(0, false, false);

    // Estimate remaining finish times for AI drivers who haven't finished yet
    const L = this.track.totalLength;
    const totalRaceDist = this.totalLaps * L;
    sorted.forEach((s) => {
      if (s.isPlayer) {
        s.finishTimeSec = this.raceTimeSec;
      } else if (s.finishTimeSec === null) {
        const remainingMeters = Math.max(5, totalRaceDist - s.totalProgress);
        s.finishTimeSec = this.raceTimeSec + remainingMeters / 72;
      }
    });

    const snapshot = this.buildTelemetry(
      this.playerRacer.speedMs * 3.6,
      0,
      this.lastGear,
      false,
      0,
      sorted,
    );
    this.callbacks.onTelemetry(snapshot);
    this.callbacks.onRaceFinish(snapshot);
  }

  private buildTelemetry(
    speedKmh: number,
    rpmNormalized: number,
    gear: number,
    isBoosting: boolean,
    countdownValue: number,
    sortedArg?: RacerStanding[],
  ): RaceTelemetry {
    const standings = sortedArg ?? this.computeSortedStandings();
    const playerStanding = standings.find((s) => s.isPlayer);

    const miniMapCars: MiniMapCar[] = this.racers.map((r) => {
      const pt = this.track.worldToMiniMap(r.x, r.z);
      return {
        id: r.id,
        isPlayer: r.isPlayer,
        color: r.color,
        x: pt.x,
        y: pt.y,
      };
    });

    return {
      speedKmh: Math.round(speedKmh),
      rpmNormalized,
      gear,
      position: playerStanding?.position ?? TOTAL_RACERS,
      totalRacers: TOTAL_RACERS,
      lap: Math.min(this.totalLaps, Math.max(1, this.playerRacer.lap)),
      totalLaps: this.totalLaps,
      countdownValue,
      raceTimeSec: this.raceTimeSec,
      currentLapSec:
        this.playerRacer.lap >= 1
          ? Math.max(0, this.raceTimeSec - this.playerRacer.lapStartTimeSec)
          : 0,
      bestLapSec: this.playerRacer.bestLapSec,
      nitro: Math.round(this.nitro),
      isBoosting,
      isDrafting: this.isDrafting,
      overtakes: this.overtakes,
      maxSpeedReached: Math.round(this.maxSpeedReached),
      miniMapCars,
      standings,
      callout: this.activeCallout,
    };
  }

  private emitTelemetry(
    speedKmh: number,
    rpmNormalized: number,
    gear: number,
    isBoosting: boolean,
    countdownValue: number,
    sorted?: RacerStanding[],
  ): void {
    this.callbacks.onTelemetry(
      this.buildTelemetry(
        speedKmh,
        rpmNormalized,
        gear,
        isBoosting,
        countdownValue,
        sorted,
      ),
    );
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);

    for (const r of this.racers) r.rig.dispose();
    this.track.dispose();
    this.groundTexture?.dispose();
    this.contactShadowTex?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
