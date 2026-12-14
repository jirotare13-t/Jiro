import * as THREE from 'three';
import { CarSpec } from './types';

export interface LamborghiniCarRig {
  group: THREE.Group;
  chassisGroup: THREE.Group;
  wheels: THREE.Group[];
  frontWheelPivots: THREE.Group[];
  brakeLightMat: THREE.MeshStandardMaterial;
  nitroFlames: THREE.Mesh[];
  bodyMaterial: THREE.MeshPhysicalMaterial;
  setCarSpec: (spec: CarSpec) => void;
  dispose: () => void;
}

function buildLamboWheel(
  radius: number,
  width: number,
  caliperColor: number,
): THREE.Group {
  const wheelGroup = new THREE.Group();

  // Wide low-profile racing slick
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 24);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x121418,
    roughness: 0.86,
    metalness: 0.06,
  });
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  wheelGroup.add(tire);

  // Recessed satin black rim barrel
  const barrelGeo = new THREE.CylinderGeometry(radius * 0.72, radius * 0.72, width + 0.015, 20);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrelMat = new THREE.MeshStandardMaterial({
    color: 0x1e222a,
    roughness: 0.35,
    metalness: 0.85,
  });
  wheelGroup.add(new THREE.Mesh(barrelGeo, barrelMat));

  // Center-lock nut + Y-spoke forged alloy pattern
  const centerMat = new THREE.MeshStandardMaterial({
    color: caliperColor,
    roughness: 0.25,
    metalness: 0.8,
  });
  const lockGeo = new THREE.CylinderGeometry(radius * 0.14, radius * 0.14, width + 0.04, 8);
  lockGeo.rotateZ(Math.PI / 2);
  wheelGroup.add(new THREE.Mesh(lockGeo, centerMat));

  const spokeMat = new THREE.MeshStandardMaterial({
    color: 0x9ca3af,
    roughness: 0.22,
    metalness: 0.92,
  });
  const spokeGeo = new THREE.BoxGeometry(width + 0.025, radius * 1.32, radius * 0.09);
  for (let s = 0; s < 5; s++) {
    const spoke = new THREE.Mesh(spokeGeo, spokeMat);
    spoke.rotation.x = (s * Math.PI) / 5;
    wheelGroup.add(spoke);
  }

  // Painted brake caliper
  const caliperGeo = new THREE.BoxGeometry(width * 0.45, radius * 0.38, radius * 0.3);
  const caliper = new THREE.Mesh(caliperGeo, centerMat);
  caliper.position.set(0, radius * 0.28, radius * 0.28);
  wheelGroup.add(caliper);

  return wheelGroup;
}

function buildYSignLamp(
  material: THREE.MeshStandardMaterial,
  scale = 1,
): THREE.Group {
  const g = new THREE.Group();
  const stemGeo = new THREE.BoxGeometry(0.18 * scale, 0.045 * scale, 0.05);
  const branchGeo = new THREE.BoxGeometry(0.14 * scale, 0.04 * scale, 0.05);

  const stem = new THREE.Mesh(stemGeo, material);
  const topBranch = new THREE.Mesh(branchGeo, material);
  topBranch.position.set(0.11 * scale, 0.055 * scale, 0);
  topBranch.rotation.z = 0.58;

  const botBranch = new THREE.Mesh(branchGeo, material);
  botBranch.position.set(0.11 * scale, -0.055 * scale, 0);
  botBranch.rotation.z = -0.58;

  g.add(stem, topBranch, botBranch);
  return g;
}

export function createLamborghiniCar(
  colorHex: number,
  accentHex: number,
  shadowTexture: THREE.Texture,
): LamborghiniCarRig {
  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const disposables: Array<{ dispose: () => void }> = [];

  // Grounding contact shadow
  const shadowGeo = new THREE.PlaneGeometry(2.85, 5.3);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.position.set(0, 0.02, 0);
  root.add(shadowPlane);
  disposables.push(shadowGeo, shadowMat);

  // Materials
  const bodyMaterial = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    metalness: 0.72,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x12151c,
    roughness: 0.72,
    metalness: 0.25,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x070d18,
    metalness: 0.18,
    roughness: 0.05,
    clearcoat: 1.0,
  });
  const engineMetalMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.9,
    roughness: 0.25,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: 2.6,
    roughness: 0.1,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.9,
    roughness: 0.15,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.28,
    metalness: 0.65,
  });
  disposables.push(
    bodyMaterial,
    carbonMat,
    glassMat,
    engineMetalMat,
    headlightMat,
    brakeLightMat,
    accentMat,
  );

  // 1. Sharp Lamborghini Wedge Silhouette (ExtrudeGeometry)
  // Low razor nose -> continuous wedge hood -> sharp roof -> long muscular engine deck
  const wedgeShape = new THREE.Shape();
  wedgeShape.moveTo(-2.22, 0.20); // Rear diffuser lip
  wedgeShape.lineTo(2.26, 0.18);  // Razor front nose splitter
  wedgeShape.lineTo(2.30, 0.34);  // Sharp wedge front point
  wedgeShape.lineTo(1.52, 0.58);  // Low flat hood
  wedgeShape.lineTo(0.86, 0.66);  // Base of raked windshield
  wedgeShape.lineTo(0.18, 0.78);  // Beltline crease
  wedgeShape.lineTo(-1.45, 0.80); // Rear haunch shoulder
  wedgeShape.lineTo(-2.18, 0.72); // Rear tail edge
  wedgeShape.lineTo(-2.24, 0.36); // Rear fascia
  wedgeShape.closePath();

  const hullWidth = 1.92;
  const hullGeo = new THREE.ExtrudeGeometry(wedgeShape, {
    depth: hullWidth,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  hullGeo.translate(0, 0, -hullWidth / 2);
  hullGeo.rotateY(Math.PI / 2);
  const hullMesh = new THREE.Mesh(hullGeo, bodyMaterial);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  chassisGroup.add(hullMesh);
  disposables.push(hullGeo);

  // 2. Angular Fighter-Jet Cockpit Canopy
  const canopyShape = new THREE.Shape();
  canopyShape.moveTo(-1.12, 0.72);
  canopyShape.lineTo(0.92, 0.62);  // Extreme raked front windshield
  canopyShape.lineTo(0.24, 1.03);  // Angular roof peak
  canopyShape.lineTo(-0.46, 1.03); // Flat hexagonal roof
  canopyShape.closePath();

  const canopyWidth = 1.34;
  const canopyGeo = new THREE.ExtrudeGeometry(canopyShape, {
    depth: canopyWidth,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  canopyGeo.translate(0, 0, -canopyWidth / 2);
  canopyGeo.rotateY(Math.PI / 2);
  const canopyMesh = new THREE.Mesh(canopyGeo, glassMat);
  canopyMesh.castShadow = true;
  chassisGroup.add(canopyMesh);
  disposables.push(canopyGeo);

  // 3. Aggressive Front Carbon Splitter + Side Canards
  const splitterGeo = new THREE.BoxGeometry(2.12, 0.06, 0.64);
  const splitter = new THREE.Mesh(splitterGeo, carbonMat);
  splitter.position.set(0, 0.16, -2.08);
  chassisGroup.add(splitter);

  const canardGeo = new THREE.BoxGeometry(0.05, 0.16, 0.36);
  const leftCanard = new THREE.Mesh(canardGeo, accentMat);
  leftCanard.position.set(-1.04, 0.24, -2.10);
  const rightCanard = new THREE.Mesh(canardGeo, accentMat);
  rightCanard.position.set(1.04, 0.24, -2.10);
  chassisGroup.add(leftCanard, rightCanard);
  disposables.push(splitterGeo, canardGeo);

  // 4. Sculpted Side Carbon Air Intakes & Flared Side Skirts
  const intakeGeo = new THREE.BoxGeometry(0.14, 0.34, 0.85);
  const leftIntake = new THREE.Mesh(intakeGeo, carbonMat);
  leftIntake.position.set(-0.98, 0.56, 0.45);
  const rightIntake = new THREE.Mesh(intakeGeo, carbonMat);
  rightIntake.position.set(0.98, 0.56, 0.45);

  const skirtGeo = new THREE.BoxGeometry(2.08, 0.08, 2.55);
  const skirt = new THREE.Mesh(skirtGeo, carbonMat);
  skirt.position.set(0, 0.18, 0.02);
  chassisGroup.add(leftIntake, rightIntake, skirt);
  disposables.push(intakeGeo, skirtGeo);

  // 5. Mid-Rear V12 Engine Bay + Slatted Aventador-Style Louvers
  const engineBlockGeo = new THREE.BoxGeometry(0.86, 0.12, 1.05);
  const engineBlock = new THREE.Mesh(engineBlockGeo, engineMetalMat);
  engineBlock.position.set(0, 0.78, 1.12);
  chassisGroup.add(engineBlock);

  const louverGeo = new THREE.BoxGeometry(1.16, 0.04, 0.16);
  for (let i = 0; i < 4; i++) {
    const louver = new THREE.Mesh(louverGeo, carbonMat);
    louver.position.set(0, 0.85 - i * 0.015, 0.72 + i * 0.28);
    louver.rotation.x = -0.18;
    chassisGroup.add(louver);
  }
  disposables.push(engineBlockGeo, louverGeo);

  // 6. Signature Y-Shape LED Headlights
  const leftHL = buildYSignLamp(headlightMat, 1.0);
  leftHL.position.set(-0.74, 0.43, -2.22);
  leftHL.rotation.y = Math.PI; // Flip Y inward
  const rightHL = buildYSignLamp(headlightMat, 1.0);
  rightHL.position.set(0.74, 0.43, -2.22);
  chassisGroup.add(leftHL, rightHL);

  // 7. Signature Y-Shape LED Taillights + Rear Grille Fascia
  const rearGrilleGeo = new THREE.BoxGeometry(1.94, 0.28, 0.08);
  const rearGrille = new THREE.Mesh(rearGrilleGeo, carbonMat);
  rearGrille.position.set(0, 0.58, 2.22);
  chassisGroup.add(rearGrille);
  disposables.push(rearGrilleGeo);

  const leftTL = buildYSignLamp(brakeLightMat, 1.25);
  leftTL.position.set(-0.76, 0.61, 2.26);
  leftTL.rotation.y = Math.PI;
  const rightTL = buildYSignLamp(brakeLightMat, 1.25);
  rightTL.position.set(0.76, 0.61, 2.26);
  chassisGroup.add(leftTL, rightTL);

  // 8. Rear Diffuser + Vertical Strakes + Central Hex Exhaust
  const diffuserGeo = new THREE.BoxGeometry(1.94, 0.22, 0.28);
  const diffuser = new THREE.Mesh(diffuserGeo, carbonMat);
  diffuser.position.set(0, 0.24, 2.18);
  chassisGroup.add(diffuser);

  const finGeo = new THREE.BoxGeometry(0.04, 0.22, 0.34);
  [-0.68, -0.34, 0.34, 0.68].forEach((fx) => {
    const fin = new THREE.Mesh(finGeo, accentMat);
    fin.position.set(fx, 0.24, 2.22);
    chassisGroup.add(fin);
  });

  const hexExhaustGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.20, 6);
  hexExhaustGeo.rotateX(Math.PI / 2);
  const hexExhaust = new THREE.Mesh(hexExhaustGeo, engineMetalMat);
  hexExhaust.position.set(0, 0.42, 2.26);
  chassisGroup.add(hexExhaust);
  disposables.push(diffuserGeo, finGeo, hexExhaustGeo);

  // 9. Swan-Neck Carbon GT Wing
  const pylonGeo = new THREE.BoxGeometry(0.06, 0.38, 0.24);
  const leftPylon = new THREE.Mesh(pylonGeo, carbonMat);
  leftPylon.position.set(-0.56, 0.94, 1.98);
  const rightPylon = new THREE.Mesh(pylonGeo, carbonMat);
  rightPylon.position.set(0.56, 0.94, 1.98);

  const wingGeo = new THREE.BoxGeometry(1.98, 0.055, 0.36);
  const wing = new THREE.Mesh(wingGeo, carbonMat);
  wing.position.set(0, 1.14, 2.04);
  wing.rotation.x = 0.14;
  wing.castShadow = true;

  const plateGeo = new THREE.BoxGeometry(0.04, 0.20, 0.40);
  const leftPlate = new THREE.Mesh(plateGeo, accentMat);
  leftPlate.position.set(-0.99, 1.12, 2.04);
  const rightPlate = new THREE.Mesh(plateGeo, accentMat);
  rightPlate.position.set(0.99, 1.12, 2.04);
  chassisGroup.add(leftPylon, rightPylon, wing, leftPlate, rightPlate);
  disposables.push(pylonGeo, wingGeo, plateGeo);

  // 10. Dual Central Afterburner Nitro Flames
  const flameGeo = new THREE.ConeGeometry(0.13, 1.05, 10);
  flameGeo.rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, 0.52);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const nitroFlames: THREE.Mesh[] = [];
  [-0.08, 0.08].forEach((fx) => {
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(fx, 0.42, 2.32);
    flame.visible = false;
    chassisGroup.add(flame);
    nitroFlames.push(flame);
  });
  disposables.push(flameGeo, flameMat);

  // 11. Four Wide Center-Lock Racing Wheels
  const wheelRadius = 0.36;
  const wheelWidth = 0.32;
  const wheels: THREE.Group[] = [];
  const frontWheelPivots: THREE.Group[] = [];

  const wheelCoords = [
    { x: -0.96, z: -1.40, isFront: true },
    { x: 0.96, z: -1.40, isFront: true },
    { x: -0.98, z: 1.38, isFront: false },
    { x: 0.98, z: 1.38, isFront: false },
  ];

  wheelCoords.forEach((wc) => {
    const wheel = buildLamboWheel(wheelRadius, wheelWidth, accentHex);
    if (wc.isFront) {
      const pivot = new THREE.Group();
      pivot.position.set(wc.x, wheelRadius, wc.z);
      pivot.add(wheel);
      root.add(pivot);
      frontWheelPivots.push(pivot);
    } else {
      wheel.position.set(wc.x, wheelRadius, wc.z);
      root.add(wheel);
    }
    wheels.push(wheel);
  });

  const setCarSpec = (spec: CarSpec) => {
    bodyMaterial.color.setHex(spec.colorHex);
    accentMat.color.setHex(spec.accentHex);
  };

  const dispose = () => {
    disposables.forEach((d) => d.dispose());
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material?.dispose();
        }
      }
    });
  };

  return {
    group: root,
    chassisGroup,
    wheels,
    frontWheelPivots,
    brakeLightMat,
    nitroFlames,
    bodyMaterial,
    setCarSpec,
    dispose,
  };
}
