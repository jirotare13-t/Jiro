import * as THREE from 'three';
import { TRACK_HALF_WIDTH, TRACK_WIDTH } from './constants';
import { createCheckeredTexture, createCircuitRoadTexture } from './textures';
import { MiniMapPoint, TrackTheme } from './types';

export interface TrackSample {
  pos: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  s: number;
  curvature: number;
}

export interface CircuitTrack {
  group: THREE.Group;
  samples: TrackSample[];
  totalLength: number;
  miniMapPoints: MiniMapPoint[];
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  gantryLights: THREE.Mesh[];
  setGantryLights: (litCount: number, isGo: boolean) => void;
  applyTheme: (theme: TrackTheme, maxAnisotropy: number) => void;
  projectToTrack: (
    x: number,
    z: number,
    hintIdx: number,
  ) => {
    idx: number;
    s: number;
    d: number;
    centerPos: THREE.Vector3;
    tangent: THREE.Vector3;
    right: THREE.Vector3;
    curvature: number;
  };
  sampleAtS: (s: number) => TrackSample;
  worldToMiniMap: (x: number, z: number) => MiniMapPoint;
  dispose: () => void;
}

const SAMPLE_COUNT = 640;

export function createCircuitTrack(
  initialTheme: TrackTheme,
  maxAnisotropy: number,
): CircuitTrack {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // Closed Grand Prix Circuit control points (flat Y=0 for crisp wheel grounding)
  const controlPoints = [
    new THREE.Vector3(0, 0, 140),   // Start/Finish straight entry
    new THREE.Vector3(0, 0, -45),   // Braking zone Turn 1
    new THREE.Vector3(48, 0, -175), // Sweeping Turn 1 apex
    new THREE.Vector3(175, 0, -215),// Turn 2 exit
    new THREE.Vector3(268, 0, -125),// Technical Chicane entry
    new THREE.Vector3(212, 0, -10), // Chicane left bend
    new THREE.Vector3(292, 0, 105), // Back straight
    new THREE.Vector3(255, 0, 235), // Parabolica entry
    new THREE.Vector3(122, 0, 272), // Final sweeping bend
    new THREE.Vector3(12, 0, 228),  // Straightening onto main grid
  ];

  const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.5);
  const rawPoints = curve.getSpacedPoints(SAMPLE_COUNT);
  // getSpacedPoints(N) returns N+1 points where last == first; use first N
  const pts = rawPoints.slice(0, SAMPLE_COUNT);

  const up = new THREE.Vector3(0, 1, 0);
  const samples: TrackSample[] = [];
  let accumS = 0;

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const curr = pts[i];
    const next = pts[(i + 1) % SAMPLE_COUNT];
    const prev = pts[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT];

    if (i > 0) {
      accumS += curr.distanceTo(pts[i - 1]);
    }

    const tangent = new THREE.Vector3().subVectors(next, prev).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, up).normalize();

    samples.push({
      pos: curr.clone(),
      tangent,
      right,
      s: accumS,
      curvature: 0,
    });

    if (curr.x < minX) minX = curr.x;
    if (curr.x > maxX) maxX = curr.x;
    if (curr.z < minZ) minZ = curr.z;
    if (curr.z > maxZ) maxZ = curr.z;
  }

  const totalLength = accumS + pts[0].distanceTo(pts[SAMPLE_COUNT - 1]);

  // Precompute lookahead corner curvature for AI braking
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const ahead = samples[(i + 18) % SAMPLE_COUNT];
    const dot = THREE.MathUtils.clamp(samples[i].tangent.dot(ahead.tangent), -1, 1);
    samples[i].curvature = 1 - dot; // 0 = straight, >0.15 = sharp corner
  }

  // Pad bounding box for minimap
  const pad = 28;
  minX -= pad;
  maxX += pad;
  minZ -= pad;
  maxZ += pad;
  const span = Math.max(maxX - minX, maxZ - minZ);
  const centerX = (minX + maxX) / 2;
  const centerZ = (minZ + maxZ) / 2;

  const worldToMiniMap = (x: number, z: number): MiniMapPoint => ({
    x: 0.5 + (x - centerX) / span,
    y: 0.5 + (z - centerZ) / span,
  });

  const miniMapPoints: MiniMapPoint[] = [];
  for (let i = 0; i < SAMPLE_COUNT; i += 5) {
    miniMapPoints.push(worldToMiniMap(samples[i].pos.x, samples[i].pos.z));
  }

  // Build Track Ribbon BufferGeometry (with closed wrap segment)
  const vertCount = (SAMPLE_COUNT + 1) * 2;
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  for (let i = 0; i <= SAMPLE_COUNT; i++) {
    const sample = samples[i % SAMPLE_COUNT];
    const sVal = i === SAMPLE_COUNT ? totalLength : sample.s;
    const vCoord = sVal / 16;

    const lx = sample.pos.x - sample.right.x * TRACK_HALF_WIDTH;
    const lz = sample.pos.z - sample.right.z * TRACK_HALF_WIDTH;
    const rx = sample.pos.x + sample.right.x * TRACK_HALF_WIDTH;
    const rz = sample.pos.z + sample.right.z * TRACK_HALF_WIDTH;

    const vi = i * 2;
    positions[vi * 3] = lx;
    positions[vi * 3 + 1] = 0.01;
    positions[vi * 3 + 2] = lz;

    positions[(vi + 1) * 3] = rx;
    positions[(vi + 1) * 3 + 1] = 0.01;
    positions[(vi + 1) * 3 + 2] = rz;

    normals[vi * 3 + 1] = 1;
    normals[(vi + 1) * 3 + 1] = 1;

    uvs[vi * 2] = 0;
    uvs[vi * 2 + 1] = vCoord;
    uvs[(vi + 1) * 2] = 1;
    uvs[(vi + 1) * 2 + 1] = vCoord;

    if (i < SAMPLE_COUNT) {
      const a = vi;
      const b = vi + 1;
      const c = vi + 2;
      const d = vi + 3;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  roadGeo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  roadGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  roadGeo.setIndex(indices);

  let roadTexture = createCircuitRoadTexture(maxAnisotropy, initialTheme);
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTexture,
    roughness: 0.78,
    metalness: 0.06,
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);
  disposables.push(roadGeo, roadMat);

  // Outer & Inner Racing Barrier Walls (Instanced along both edges)
  const barrierOffset = TRACK_HALF_WIDTH + 0.9;
  const barrierCount = SAMPLE_COUNT;
  const barrierGeo = new THREE.BoxGeometry(0.45, 0.75, 2.35);
  const barrierMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.5,
    metalness: 0.25,
  });
  const leftBarriers = new THREE.InstancedMesh(barrierGeo, barrierMat, barrierCount);
  const rightBarriers = new THREE.InstancedMesh(barrierGeo, barrierMat, barrierCount);
  const dummy = new THREE.Object3D();
  const cRed = new THREE.Color(0xdc2626);
  const cWhite = new THREE.Color(0xe2e8f0);
  const cDark = new THREE.Color(0x334155);

  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const s = samples[i];
    const yaw = Math.atan2(-s.tangent.x, -s.tangent.z);
    const isCorner = s.curvature > 0.04;
    const col = isCorner ? (i % 2 === 0 ? cRed : cWhite) : cDark;

    dummy.position.set(
      s.pos.x - s.right.x * barrierOffset,
      0.38,
      s.pos.z - s.right.z * barrierOffset,
    );
    dummy.rotation.set(0, yaw, 0);
    dummy.updateMatrix();
    leftBarriers.setMatrixAt(i, dummy.matrix);
    leftBarriers.setColorAt(i, col);

    dummy.position.set(
      s.pos.x + s.right.x * barrierOffset,
      0.38,
      s.pos.z + s.right.z * barrierOffset,
    );
    dummy.updateMatrix();
    rightBarriers.setMatrixAt(i, dummy.matrix);
    rightBarriers.setColorAt(i, col);
  }
  leftBarriers.instanceMatrix.needsUpdate = true;
  rightBarriers.instanceMatrix.needsUpdate = true;
  if (leftBarriers.instanceColor) leftBarriers.instanceColor.needsUpdate = true;
  if (rightBarriers.instanceColor) rightBarriers.instanceColor.needsUpdate = true;
  group.add(leftBarriers, rightBarriers);
  disposables.push(barrierGeo, barrierMat);

  // Start / Finish Checkered Strip & Overhead Gantry Arch at sample[0]
  const startSample = samples[0];
  const startYaw = Math.atan2(-startSample.tangent.x, -startSample.tangent.z);

  const checkeredTex = createCheckeredTexture(maxAnisotropy);
  const finishGeo = new THREE.PlaneGeometry(TRACK_WIDTH - 1.6, 4.0);
  finishGeo.rotateX(-Math.PI / 2);
  const finishMat = new THREE.MeshStandardMaterial({
    map: checkeredTex,
    roughness: 0.6,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const finishStrip = new THREE.Mesh(finishGeo, finishMat);
  finishStrip.position.set(startSample.pos.x, 0.025, startSample.pos.z);
  finishStrip.rotation.y = startYaw;
  group.add(finishStrip);
  disposables.push(checkeredTex, finishGeo, finishMat);

  // Start/Finish Gantry Arch
  const gantryGroup = new THREE.Group();
  gantryGroup.position.set(startSample.pos.x, 0, startSample.pos.z);
  gantryGroup.rotation.y = startYaw;

  const trussMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.75,
    roughness: 0.35,
  });
  const pillarGeo = new THREE.BoxGeometry(0.75, 7.2, 0.95);
  const leftPillar = new THREE.Mesh(pillarGeo, trussMat);
  leftPillar.position.set(-TRACK_HALF_WIDTH - 0.8, 3.6, 0);
  const rightPillar = new THREE.Mesh(pillarGeo, trussMat);
  rightPillar.position.set(TRACK_HALF_WIDTH + 0.8, 3.6, 0);

  const beamGeo = new THREE.BoxGeometry(TRACK_WIDTH + 2.6, 1.4, 1.1);
  const beam = new THREE.Mesh(beamGeo, trussMat);
  beam.position.set(0, 6.8, 0);

  const bannerGeo = new THREE.BoxGeometry(TRACK_WIDTH - 1.0, 0.85, 1.16);
  const bannerMat = new THREE.MeshStandardMaterial({
    map: checkeredTex,
    roughness: 0.4,
  });
  const banner = new THREE.Mesh(bannerGeo, bannerMat);
  banner.position.set(0, 6.8, 0);
  gantryGroup.add(leftPillar, rightPillar, beam, banner);
  disposables.push(trussMat, pillarGeo, beamGeo, bannerGeo, bannerMat);

  // 5 Gantry Starting Lights
  const gantryLights: THREE.Mesh[] = [];
  const lightGeo = new THREE.SphereGeometry(0.28, 12, 12);
  for (let i = 0; i < 5; i++) {
    const lMat = new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      emissive: 0x000000,
      emissiveIntensity: 0,
    });
    const bulb = new THREE.Mesh(lightGeo, lMat);
    bulb.position.set(-2.4 + i * 1.2, 5.85, 0.4);
    gantryGroup.add(bulb);
    gantryLights.push(bulb);
    disposables.push(lMat);
  }
  disposables.push(lightGeo);
  group.add(gantryGroup);

  // Roadside Streetlamps & Scenery Props along track perimeter
  const lampInterval = 8;
  const lampCount = Math.floor(SAMPLE_COUNT / lampInterval);
  const poleGeo = new THREE.CylinderGeometry(0.11, 0.15, 6.5, 8);
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.7,
    roughness: 0.35,
  });
  const headGeo = new THREE.BoxGeometry(1.3, 0.16, 0.4);
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 1.9,
  });
  const lampPoles = new THREE.InstancedMesh(poleGeo, poleMat, lampCount);
  const lampHeads = new THREE.InstancedMesh(headGeo, headMat, lampCount);

  for (let i = 0; i < lampCount; i++) {
    const s = samples[i * lampInterval];
    const side = i % 2 === 0 ? -1 : 1;
    const yaw = Math.atan2(-s.tangent.x, -s.tangent.z);
    const px = s.pos.x + s.right.x * side * (TRACK_HALF_WIDTH + 2.0);
    const pz = s.pos.z + s.right.z * side * (TRACK_HALF_WIDTH + 2.0);

    dummy.position.set(px, 3.25, pz);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lampPoles.setMatrixAt(i, dummy.matrix);

    dummy.position.set(
      px - s.right.x * side * 0.65,
      6.45,
      pz - s.right.z * side * 0.65,
    );
    dummy.updateMatrix();
    lampHeads.setMatrixAt(i, dummy.matrix);
  }
  lampPoles.instanceMatrix.needsUpdate = true;
  lampHeads.instanceMatrix.needsUpdate = true;
  group.add(lampPoles, lampHeads);
  disposables.push(poleGeo, poleMat, headGeo, headMat);

  // Outer landscape monuments / trees / towers (avoiding overlapping the circuit!)
  const envGeo = new THREE.ConeGeometry(3.2, 13.0, 6);
  const envMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.88,
    metalness: 0.08,
  });
  const envPositions: Array<{ x: number; z: number; scale: number; rotY: number }> = [];
  for (let i = 0; i < SAMPLE_COUNT; i += 10) {
    const s = samples[i];
    const side = (i / 10) % 2 === 0 ? -1 : 1;
    const distOut = TRACK_HALF_WIDTH + 14 + Math.random() * 24;
    const cx = s.pos.x + s.right.x * side * distOut;
    const cz = s.pos.z + s.right.z * side * distOut;
    // Verify it isn't too close to any other part of the closed loop
    let clear = true;
    for (let j = 0; j < SAMPLE_COUNT; j += 12) {
      const dx = cx - samples[j].pos.x;
      const dz = cz - samples[j].pos.z;
      if (dx * dx + dz * dz < (TRACK_HALF_WIDTH + 7) * (TRACK_HALF_WIDTH + 7)) {
        clear = false;
        break;
      }
    }
    if (clear) {
      envPositions.push({
        x: cx,
        z: cz,
        scale: 0.75 + Math.random() * 1.25,
        rotY: Math.random() * Math.PI * 2,
      });
    }
  }
  const envMesh = new THREE.InstancedMesh(envGeo, envMat, Math.max(1, envPositions.length));
  envPositions.forEach((p, idx) => {
    dummy.position.set(p.x, (13 * p.scale) / 2 - 0.1, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.set(p.scale, p.scale, p.scale);
    dummy.updateMatrix();
    envMesh.setMatrixAt(idx, dummy.matrix);
  });
  envMesh.instanceMatrix.needsUpdate = true;
  group.add(envMesh);
  disposables.push(envGeo, envMat);

  const setGantryLights = (litCount: number, isGo: boolean) => {
    for (let i = 0; i < gantryLights.length; i++) {
      const mat = gantryLights[i].material as THREE.MeshStandardMaterial;
      if (isGo) {
        mat.color.setHex(0x10b981);
        mat.emissive.setHex(0x10b981);
        mat.emissiveIntensity = 3.0;
      } else if (i < litCount) {
        mat.color.setHex(0xef4444);
        mat.emissive.setHex(0xef4444);
        mat.emissiveIntensity = 3.0;
      } else {
        mat.color.setHex(0x1f2937);
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      }
    }
  };

  const applyTheme = (theme: TrackTheme, anisotropy: number) => {
    const prev = roadTexture;
    roadTexture = createCircuitRoadTexture(anisotropy, theme);
    roadMat.map = roadTexture;
    roadMat.needsUpdate = true;
    prev.dispose();

    lampPoles.visible = theme.hasStreetLamps;
    lampHeads.visible = theme.hasStreetLamps;

    const c = new THREE.Color();
    for (let i = 0; i < envPositions.length; i++) {
      if (theme.sceneryKind === 'towers') {
        c.setHex(i % 2 === 0 ? 0x1e293b : 0x0f172a);
      } else if (theme.sceneryKind === 'mesas') {
        c.setHex(i % 2 === 0 ? 0x9a4a32 : 0x6b2f1f);
      } else {
        c.setHex(i % 2 === 0 ? 0x164e3f : 0x22382c);
      }
      envMesh.setColorAt(i, c);
    }
    if (envMesh.instanceColor) envMesh.instanceColor.needsUpdate = true;
  };
  applyTheme(initialTheme, maxAnisotropy);

  const projectToTrack = (x: number, z: number, hintIdx: number) => {
    let bestIdx = hintIdx;
    let bestDistSq = Infinity;

    const searchRadius = hintIdx < 0 ? SAMPLE_COUNT : 28;
    const start = hintIdx < 0 ? 0 : hintIdx - 16;
    const count = hintIdx < 0 ? SAMPLE_COUNT : searchRadius + 16;

    for (let offset = 0; offset < count; offset++) {
      const i = ((start + offset) % SAMPLE_COUNT + SAMPLE_COUNT) % SAMPLE_COUNT;
      const dx = x - samples[i].pos.x;
      const dz = z - samples[i].pos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }

    const s0 = samples[bestIdx];
    const relX = x - s0.pos.x;
    const relZ = z - s0.pos.z;
    const along = relX * s0.tangent.x + relZ * s0.tangent.z;
    const d = relX * s0.right.x + relZ * s0.right.z;
    const s = ((s0.s + along) % totalLength + totalLength) % totalLength;

    return {
      idx: bestIdx,
      s,
      d,
      centerPos: s0.pos,
      tangent: s0.tangent,
      right: s0.right,
      curvature: s0.curvature,
    };
  };

  const sampleAtS = (sInput: number): TrackSample => {
    const sWrapped = ((sInput % totalLength) + totalLength) % totalLength;
    const approxIdx = Math.floor((sWrapped / totalLength) * SAMPLE_COUNT) % SAMPLE_COUNT;
    return samples[approxIdx];
  };

  const dispose = () => {
    roadTexture.dispose();
    disposables.forEach((d) => d.dispose());
  };

  return {
    group,
    samples,
    totalLength,
    miniMapPoints,
    minX,
    maxX,
    minZ,
    maxZ,
    gantryLights,
    setGantryLights,
    applyTheme,
    projectToTrack,
    sampleAtS,
    worldToMiniMap,
    dispose,
  };
}
