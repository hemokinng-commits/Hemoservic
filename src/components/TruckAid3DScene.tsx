import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, RotateCcw, Sun, Moon, Zap } from 'lucide-react';
import { FaultType, Language, VehicleType } from '../types/truckaid';
import { t } from '../utils/i18n';

interface TruckAid3DSceneProps {
  mode: 'compact' | 'full';
  vehicleType: VehicleType | 'all';
  faultType: FaultType | 'all';
  language: Language;
  onSelectVehicle?: (vehicle: VehicleType) => void;
  onSelectFault?: (fault: FaultType) => void;
}

interface CameraPreset {
  pos: THREE.Vector3;
  target: THREE.Vector3;
}

const CAMERA_PRESETS: Record<FaultType | 'hero' | 'rear' | 'top', CameraPreset> = {
  hero: { pos: new THREE.Vector3(10.5, 4.4, 11.2), target: new THREE.Vector3(-0.6, 1.5, 0) },
  rear: { pos: new THREE.Vector3(-11.2, 3.8, 9.2), target: new THREE.Vector3(-2.5, 1.6, 0) },
  top: { pos: new THREE.Vector3(0.5, 15.5, 6.2), target: new THREE.Vector3(-1.2, 0.8, 0) },
  tires: { pos: new THREE.Vector3(5.6, 1.8, 6.2), target: new THREE.Vector3(2.2, 0.6, 1.2) },
  mechanical: { pos: new THREE.Vector3(7.6, 2.7, 5.1), target: new THREE.Vector3(3.4, 1.4, 0) },
  electrical: { pos: new THREE.Vector3(6.8, 3.2, -5.2), target: new THREE.Vector3(2.6, 2.1, -0.4) },
  towing: { pos: new THREE.Vector3(-2.8, 3.2, 7.2), target: new THREE.Vector3(-0.4, 1.2, 0) },
  cooling: { pos: new THREE.Vector3(3.6, 3.7, 7.6), target: new THREE.Vector3(0.1, 2.9, 0) },
};

const _scratchTarget = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createAsphaltTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#14171D';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle mineral aggregate noise
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const s = 1 + Math.random() * 2;
    const v = 18 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ctx.fillRect(x, y, s, s);
  }

  // Amber industrial shoulder stripes
  ctx.fillStyle = '#C99600';
  ctx.fillRect(0, 26, 512, 8);
  ctx.fillRect(0, 478, 512, 8);

  // Dashed center highway line
  ctx.fillStyle = '#E5B214';
  for (let x = 20; x < 512; x += 96) {
    ctx.fillRect(x, 252, 52, 8);
  }

  // Subtle bay parking tick marks
  ctx.fillStyle = 'rgba(245, 184, 0, 0.25)';
  ctx.fillRect(0, 128, 512, 2);
  ctx.fillRect(0, 382, 512, 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 64, 12, 128, 64, 118);
  grad.addColorStop(0, 'rgba(0,0,0,0.72)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.34)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

function createWheel(
  rubberMat: THREE.Material,
  rimMat: THREE.Material,
  hubMat: THREE.Material,
  radius = 0.56,
  width = 0.36
): THREE.Group {
  const group = new THREE.Group();
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 24);
  tireGeo.rotateX(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, rubberMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  group.add(tire);

  const rimGeo = new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width + 0.03, 18);
  rimGeo.rotateX(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  group.add(rim);

  const hubGeo = new THREE.CylinderGeometry(radius * 0.24, radius * 0.24, width + 0.07, 12);
  hubGeo.rotateX(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, hubMat);
  group.add(hub);

  return group;
}

export function TruckAid3DScene({
  mode,
  vehicleType,
  faultType,
  language,
  onSelectVehicle,
  onSelectFault,
}: TruckAid3DSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const copy = t(language);

  const [dockOpen, setDockOpen] = useState(true);
  const [beaconsOn, setBeaconsOn] = useState(true);
  const [dayMode, setDayMode] = useState(false);
  const [cameraView, setCameraView] = useState<'hero' | 'rear' | 'top'>('hero');
  const [webglError, setWebglError] = useState(false);

  const effectiveVehicle: VehicleType = vehicleType === 'all' ? 'reefer' : vehicleType;

  const stateRef = useRef({
    vehicle: effectiveVehicle,
    fault: faultType,
    beaconsOn,
    dayMode,
    targetPos: CAMERA_PRESETS.hero.pos.clone(),
    targetLook: CAMERA_PRESETS.hero.target.clone(),
    transitioning: false,
    triggerRender: () => {},
  });

  useEffect(() => {
    stateRef.current.vehicle = effectiveVehicle;
    stateRef.current.fault = faultType;
    stateRef.current.beaconsOn = beaconsOn;
    stateRef.current.dayMode = dayMode;

    const preset =
      faultType !== 'all' ? CAMERA_PRESETS[faultType] : CAMERA_PRESETS[cameraView];
    stateRef.current.targetPos.copy(preset.pos);
    stateRef.current.targetLook.copy(preset.target);
    stateRef.current.transitioning = true;
    stateRef.current.triggerRender();
  }, [effectiveVehicle, faultType, beaconsOn, dayMode, cameraView]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(220, container.clientHeight);
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0C0F14');
    scene.fog = new THREE.FogExp2('#0C0F14', 0.022);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.2, 160);
    camera.position.copy(CAMERA_PRESETS.hero.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(CAMERA_PRESETS.hero.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 4.2;
    controls.maxDistance = 28;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.update();

    const onControlsStart = () => {
      stateRef.current.transitioning = false;
    };
    controls.addEventListener('start', onControlsStart);

    // Three-point warm/cool industrial lighting
    const hemiLight = new THREE.HemisphereLight('#B8D0F5', '#232730', 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFE5BC', 2.4);
    keyLight.position.set(12, 18, 14);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -16;
    keyLight.shadow.camera.right = 16;
    keyLight.shadow.camera.top = 12;
    keyLight.shadow.camera.bottom = -12;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#86B6FF', 1.1);
    rimLight.position.set(-14, 10, -10);
    scene.add(rimLight);

    // Ground & highway road surface
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const asphaltTex = createAsphaltTexture(maxAniso);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x0f1218,
      roughness: 0.92,
      metalness: 0.05,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const roadMat = new THREE.MeshStandardMaterial({
      map: asphaltTex,
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const road = new THREE.Mesh(new THREE.PlaneGeometry(88, 11.5), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0.02;
    road.receiveShadow = true;
    scene.add(road);

    // Highway guardrails (industrial perimeter framing)
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x707b8d,
      metalness: 0.78,
      roughness: 0.34,
    });
    const postGeo = new THREE.BoxGeometry(0.14, 0.95, 0.14);
    const beamGeo = new THREE.BoxGeometry(48, 0.24, 0.1);
    [-6.1, 6.1].forEach((z) => {
      const beam = new THREE.Mesh(beamGeo, railMat);
      beam.position.set(0, 0.62, z);
      scene.add(beam);
      for (let x = -22; x <= 22; x += 4.4) {
        const post = new THREE.Mesh(postGeo, railMat);
        post.position.set(x, 0.475, z);
        scene.add(post);
      }
    });

    // Shared PBR Materials (clear roughness/metalness contrast)
    const cabPaintMat = new THREE.MeshStandardMaterial({
      color: 0xf5b800,
      roughness: 0.34,
      metalness: 0.28,
    });
    const charcoalSteelMat = new THREE.MeshStandardMaterial({
      color: 0x1d222b,
      roughness: 0.56,
      metalness: 0.52,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xd9e1ee,
      roughness: 0.16,
      metalness: 0.94,
    });
    const rubberMat = new THREE.MeshStandardMaterial({
      color: 0x16181c,
      roughness: 0.92,
      metalness: 0.02,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x111a26,
      roughness: 0.08,
      metalness: 0.1,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.72,
    });
    const trailerWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xdde2ea,
      roughness: 0.48,
      metalness: 0.18,
    });
    const reeferAccentMat = new THREE.MeshStandardMaterial({
      color: 0x228be6,
      roughness: 0.4,
      metalness: 0.22,
    });
    const headlightMat = new THREE.MeshStandardMaterial({
      color: 0xfff8dc,
      emissive: 0xffe49e,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0xffb703,
      emissive: 0xff9f00,
      emissiveIntensity: 2.8,
      roughness: 0.15,
    });
    const brakeMat = new THREE.MeshStandardMaterial({
      color: 0xe02424,
      emissive: 0xc91d1d,
      emissiveIntensity: 1.4,
      roughness: 0.3,
    });
    const highlightRingMat = new THREE.MeshBasicMaterial({
      color: 0xff4d4d,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    });

    // Contact shadow plane directly under rig
    const shadowTex = createContactShadowTexture();
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.75,
    });
    const rigShadow = new THREE.Mesh(new THREE.PlaneGeometry(14.5, 4.6), shadowPlaneMat);
    rigShadow.rotation.x = -Math.PI / 2;
    rigShadow.position.set(-0.6, 0.035, 0);
    scene.add(rigShadow);

    // === HERO SEMI TRACTOR GROUP ===
    const tractor = new THREE.Group();
    scene.add(tractor);

    // Frame chassis rails
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.34, 1.35), charcoalSteelMat);
    chassis.position.set(1.3, 0.78, 0);
    chassis.castShadow = true;
    tractor.add(chassis);

    // Fifth-wheel hitch plate
    const hitch = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.18, 20), charcoalSteelMat);
    hitch.position.set(-0.55, 1.04, 0);
    tractor.add(hitch);

    // Heavy armored front bumper
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.56, 2.52), charcoalSteelMat);
    bumper.position.set(4.62, 0.82, 0);
    bumper.castShadow = true;
    tractor.add(bumper);

    // Cab primary silhouette (lower hood + sculpted cab + aero sleeper)
    const cabHood = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.18, 2.16), cabPaintMat);
    cabHood.position.set(3.52, 1.62, 0);
    cabHood.castShadow = true;
    cabHood.receiveShadow = true;
    tractor.add(cabHood);

    const cabMain = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.98, 2.36), cabPaintMat);
    cabMain.position.set(1.92, 2.02, 0);
    cabMain.castShadow = true;
    cabMain.receiveShadow = true;
    tractor.add(cabMain);

    // Charcoal lower side trim & mudguard fenders
    [-1.16, 1.16].forEach((z) => {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.65, 18), chromeMat);
      tank.rotation.z = Math.PI / 2;
      tank.position.set(1.42, 0.72, z * 0.94);
      tank.castShadow = true;
      tractor.add(tank);

      const frontFender = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.16, 0.56), charcoalSteelMat);
      frontFender.position.set(3.45, 1.18, z * 0.98);
      tractor.add(frontFender);

      const step = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.08, 0.36), chromeMat);
      step.position.set(2.38, 0.72, z * 1.06);
      tractor.add(step);
    });

    // Aerodynamic roof wind deflector fairing
    const roofFairing = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.72, 2.24), cabPaintMat);
    roofFairing.position.set(1.62, 3.3, 0);
    roofFairing.rotation.z = 0.22;
    roofFairing.castShadow = true;
    tractor.add(roofFairing);

    // Crisp sun visor above windshield
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 2.28), charcoalSteelMat);
    visor.position.set(3.04, 2.86, 0);
    tractor.add(visor);

    // Clearly visible tinted windshield & side cab glass (flush outside cab face)
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 2.08), glassMat);
    windshield.position.set(3.01, 2.46, 0);
    windshield.rotation.z = -0.1;
    tractor.add(windshield);

    [-1.2, 1.2].forEach((z) => {
      const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, 0.06), glassMat);
      sideWin.position.set(2.32, 2.44, z);
      tractor.add(sideWin);
    });

    // Recessed charcoal radiator grille + bright chrome slats
    const grilleFrame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.92, 1.48), charcoalSteelMat);
    grilleFrame.position.set(4.42, 1.56, 0);
    tractor.add(grilleFrame);
    for (let i = 0; i < 5; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.065, 1.34), chromeMat);
      slat.position.set(4.44, 1.22 + i * 0.17, 0);
      tractor.add(slat);
    }

    // Twin vertical chrome exhaust stacks (positioned clear of trailer)
    [-1.26, 1.26].forEach((z) => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 2.85, 16), chromeMat);
      pipe.position.set(0.95, 2.52, z);
      pipe.castShadow = true;
      tractor.add(pipe);
    });

    // Side mirrors on sleek brackets
    [-1.4, 1.4].forEach((z) => {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.54, 0.24), charcoalSteelMat);
      arm.position.set(2.86, 2.38, z);
      tractor.add(arm);
    });

    // Headlights & amber roof beacon bar
    [-0.86, 0.86].forEach((z) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.2, 0.36), headlightMat);
      hl.position.set(4.46, 1.18, z);
      tractor.add(hl);
    });

    const beaconBar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 1.58), beaconMat);
    beaconBar.position.set(2.05, 3.68, 0);
    tractor.add(beaconBar);

    // Subtle TruckAid amber door stripe
    [-1.19, 1.19].forEach((z) => {
      const doorStripe = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.18, 0.02), charcoalSteelMat);
      doorStripe.position.set(1.92, 1.48, z);
      tractor.add(doorStripe);
    });

    // Tractor wheels (1 steer axle + 2 drive axles)
    const wheelXs = [3.45, 0.15, -1.1];
    wheelXs.forEach((x) => {
      [-1.14, 1.14].forEach((z) => {
        const w = createWheel(rubberMat, chromeMat, charcoalSteelMat);
        w.position.set(x, 0.56, z);
        tractor.add(w);
      });
    });

    // Rear tail lights on chassis
    [-0.6, 0.6].forEach((z) => {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.32), brakeMat);
      tl.position.set(-2.12, 0.78, z);
      tractor.add(tl);
    });

    // === SWITCHABLE CONFIG 1: HEAVY TOW BOOM (when vehicle === 'truck') ===
    const towBoomGroup = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.24, 2.38), charcoalSteelMat);
    deck.position.set(-0.35, 1.08, 0);
    deck.castShadow = true;
    towBoomGroup.add(deck);

    const boomBase = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.05, 1.15), cabPaintMat);
    boomBase.position.set(-0.85, 1.7, 0);
    boomBase.castShadow = true;
    towBoomGroup.add(boomBase);

    const boomArm = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.36, 0.44), cabPaintMat);
    boomArm.position.set(-2.2, 2.38, 0);
    boomArm.rotation.z = -0.34;
    boomArm.castShadow = true;
    towBoomGroup.add(boomArm);

    const towWinch = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.68, 14), chromeMat);
    towWinch.rotation.x = Math.PI / 2;
    towWinch.position.set(-3.45, 2.86, 0);
    towBoomGroup.add(towWinch);

    scene.add(towBoomGroup);

    // === SWITCHABLE CONFIG 2: DRY BOX TRAILER & REEFER ===
    const trailerGroup = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(8.8, 2.85, 2.48), trailerWhiteMat);
    box.position.set(-3.95, 2.66, 0);
    box.castShadow = true;
    box.receiveShadow = true;
    trailerGroup.add(box);

    // Industrial yellow TruckAid side stripe
    [-1.255, 1.255].forEach((z) => {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.22, 0.03), cabPaintMat);
      stripe.position.set(-3.95, 1.72, z);
      trailerGroup.add(stripe);
    });

    // Trailer chassis + rear underrun bumper
    const trChassis = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.22, 1.7), charcoalSteelMat);
    trChassis.position.set(-3.95, 1.12, 0);
    trailerGroup.add(trChassis);

    const trRearBumper = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 2.4), chromeMat);
    trRearBumper.position.set(-8.36, 0.72, 0);
    trailerGroup.add(trRearBumper);

    // Trailer landing legs
    [-0.78, 0.78].forEach((z) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.9, 0.14), charcoalSteelMat);
      leg.position.set(-1.95, 0.62, z);
      trailerGroup.add(leg);
    });

    // Rear trailer dual axles
    [-6.1, -7.35].forEach((x) => {
      [-1.14, 1.14].forEach((z) => {
        const w = createWheel(rubberMat, chromeMat, charcoalSteelMat);
        w.position.set(x, 0.56, z);
        trailerGroup.add(w);
      });
    });

    // Reefer front cooling unit (visible only when vehicle === 'reefer')
    const reeferUnit = new THREE.Group();
    const unitHousing = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.72, 1.98), trailerWhiteMat);
    unitHousing.position.set(0.74, 2.86, 0);
    unitHousing.castShadow = true;
    reeferUnit.add(unitHousing);

    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.95, 1.56), charcoalSteelMat);
    grille.position.set(1.04, 2.95, 0);
    reeferUnit.add(grille);

    const coldBand = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.22, 2.02), reeferAccentMat);
    coldBand.position.set(0.74, 2.15, 0);
    reeferUnit.add(coldBand);

    [-1.26, 1.26].forEach((z) => {
      const coldStripe = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.16, 0.03), reeferAccentMat);
      coldStripe.position.set(-3.95, 2.05, z);
      reeferUnit.add(coldStripe);
    });
    trailerGroup.add(reeferUnit);

    scene.add(trailerGroup);

    // Fault Zone Highlight Ring (3D animated reticle synced with fault filter)
    const ringGeo = new THREE.RingGeometry(0.72, 0.92, 32);
    const faultRing = new THREE.Mesh(ringGeo, highlightRingMat);
    faultRing.visible = false;
    scene.add(faultRing);

    const faultPositions: Record<FaultType, { pos: THREE.Vector3; rot: THREE.Euler }> = {
      tires: { pos: new THREE.Vector3(3.45, 0.58, 1.48), rot: new THREE.Euler(0, 0, 0) },
      mechanical: { pos: new THREE.Vector3(3.6, 1.65, 1.38), rot: new THREE.Euler(0, 0, 0) },
      electrical: { pos: new THREE.Vector3(3.2, 2.55, -1.42), rot: new THREE.Euler(0, 0, 0) },
      towing: { pos: new THREE.Vector3(-0.65, 1.05, 1.42), rot: new THREE.Euler(0, 0, 0) },
      cooling: { pos: new THREE.Vector3(0.74, 2.86, 1.18), rot: new THREE.Euler(0, 0, 0) },
    };

    // Subtle roadside safety cones
    const coneGeo = new THREE.ConeGeometry(0.18, 0.54, 12);
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 });
    [
      { x: 5.9, z: 2.35 },
      { x: 4.5, z: 2.95 },
      { x: -8.9, z: 2.35 },
    ].forEach(({ x, z }) => {
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(x, 0.29, z);
      cone.castShadow = true;
      scene.add(cone);
    });

    // Render scheduling with software-WebGL pacing
    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let startTime = performance.now();
    let lastTime = startTime;

    function syncVisualState(nowMs: number) {
      const s = stateRef.current;
      const isTrailer = s.vehicle === 'trailer' || s.vehicle === 'reefer';
      trailerGroup.visible = isTrailer;
      reeferUnit.visible = s.vehicle === 'reefer';
      towBoomGroup.visible = s.vehicle === 'truck';

      rigShadow.scale.x = isTrailer ? 1.08 : 0.62;
      rigShadow.position.x = isTrailer ? -1.4 : 1.1;

      if (s.dayMode) {
        scene.background = new THREE.Color('#242E3D');
        scene.fog = new THREE.FogExp2('#242E3D', 0.018);
        keyLight.intensity = 3.0;
        hemiLight.intensity = 1.35;
      } else {
        scene.background = new THREE.Color('#0C0F14');
        scene.fog = new THREE.FogExp2('#0C0F14', 0.022);
        keyLight.intensity = 2.4;
        hemiLight.intensity = 0.9;
      }

      const elapsed = (nowMs - startTime) * 0.001;
      const pulse = s.beaconsOn ? 1.6 + Math.abs(Math.sin(elapsed * 4.5)) * 2.4 : 0.15;
      beaconMat.emissiveIntensity = pulse;

      if (s.fault !== 'all') {
        const fp = faultPositions[s.fault];
        faultRing.visible = true;
        faultRing.position.copy(fp.pos);
        faultRing.quaternion.copy(camera.quaternion);
        const scale = 1 + Math.sin(elapsed * 4.0) * 0.1;
        faultRing.scale.setScalar(scale);
      } else {
        faultRing.visible = false;
      }
    }

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (st === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 120);
      }
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        if (disposed) return;
        renderDirty = false;
        const dt = Math.min(0.08, (now - lastTime) * 0.001);
        lastTime = now;

        const s = stateRef.current;
        if (s.transitioning) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, s.targetPos.x, 5.2, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, s.targetPos.y, 5.2, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, s.targetPos.z, 5.2, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, s.targetLook.x, 5.2, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, s.targetLook.y, 5.2, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, s.targetLook.z, 5.2, dt);

          const dist = _scratchTarget.subVectors(camera.position, s.targetPos).length();
          if (dist < 0.04) {
            s.transitioning = false;
          } else {
            renderDirty = true;
          }
        }

        syncVisualState(now);
        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty && !disposed) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    stateRef.current.triggerRender = requestRender;
    controls.addEventListener('change', requestRender);

    // Light ambient beacon pulse timer only when not software WebGL
    const pulseInterval = isSoftwareGl
      ? null
      : window.setInterval(() => {
          if (stateRef.current.beaconsOn || stateRef.current.fault !== 'all') {
            requestRender();
          }
        }, 120);

    const onResize = () => {
      if (!container || disposed) return;
      const w = Math.max(300, container.clientWidth);
      const h = Math.max(200, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    syncVisualState(performance.now());
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      if (pulseInterval) clearInterval(pulseInterval);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('start', onControlsStart);
      controls.removeEventListener('change', requestRender);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      asphaltTex.dispose();
      shadowTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglError) {
    return (
      <div className="flex h-full min-h-[260px] w-full flex-col items-center justify-center rounded-xl border border-[#282E3A] bg-[#12151B] p-6 text-center">
        <p className="text-base font-semibold text-[#F5B800]">TruckAid 3D Rig Preview</p>
        <p className="mt-2 max-w-md text-xs text-[#9AA4B5]">
          {language === 'ar'
            ? 'تعذر تشغيل العرض ثلاثي الأبعاد WebGL على هذا المتصفح.'
            : 'WebGL 3D rendering is unavailable on this browser context.'}
        </p>
      </div>
    );
  }

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl border border-[#282E3A] bg-[#0C0F14] ${
        mode === 'full' ? 'h-[calc(100vh-140px)] min-h-[540px]' : 'h-[310px] lg:h-[360px]'
      }`}
      data-testid="truckaid-3d-viewport"
      data-vehicle={effectiveVehicle}
      data-fault={faultType}
    >
      {/* Isolated WebGL canvas mount — zero React siblings inside */}
      <div ref={mountRef} className="h-full w-full" />

      {/* Top minimal overlay (solid rgba, NO backdrop-blur over WebGL) */}
      <div className="pointer-events-none absolute top-3 right-3 left-3 flex items-start justify-between gap-3">
        <div className="rounded-lg border border-white/10 bg-[#0D1015]/88 px-3 py-1.5 text-xs">
          <span className="font-semibold text-[#F5B800]">{copy.vehicles[effectiveVehicle]}</span>
          <span className="mx-2 text-[#6B768A]">·</span>
          <span className="text-[#E2E8F0]">
            {faultType === 'all'
              ? language === 'ar'
                ? 'اسحب للتدوير 360°'
                : 'Drag to orbit 360°'
              : copy.faults[faultType]}
          </span>
        </div>

        {mode === 'compact' && (
          <button
            type="button"
            onClick={() => {
              setCameraView('hero');
              stateRef.current.targetPos.copy(CAMERA_PRESETS.hero.pos);
              stateRef.current.targetLook.copy(CAMERA_PRESETS.hero.target);
              stateRef.current.transitioning = true;
              stateRef.current.triggerRender();
            }}
            className="pointer-events-auto flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0D1015]/90 px-2.5 py-1.5 text-xs font-medium text-[#E2E8F0] hover:border-[#F5B800]/60 hover:text-[#F5B800]"
            aria-label={language === 'ar' ? 'إعادة ضبط الكاميرا' : 'Reset 3D camera'}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="whitespace-nowrap">{language === 'ar' ? 'إعادة' : 'Reset'}</span>
          </button>
        )}
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="pointer-events-none absolute right-3 bottom-3 left-3 flex flex-col items-center">
        {mode === 'full' && (
          <button
            type="button"
            onClick={() => setDockOpen((prev) => !prev)}
            className="pointer-events-auto mb-1.5 flex items-center gap-1.5 rounded-md border border-[#303746] bg-[#12161E]/95 px-3 py-1 text-xs font-medium text-[#CFD6E3] hover:text-[#F5B800]"
          >
            {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            <span>
              {dockOpen
                ? language === 'ar'
                  ? 'إخفاء أدوات التحكم'
                  : 'Hide Controls'
                : language === 'ar'
                  ? 'إظهار أدوات التحكم'
                  : 'Show Controls'}
            </span>
          </button>
        )}

        {(dockOpen || mode === 'compact') && (
          <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-xl border border-[#2B3342] bg-[#0F131A]/94 p-2">
            {/* Vehicle Config Switcher */}
            {onSelectVehicle && (
              <div className="flex items-center gap-1 rounded-lg bg-[#090B0F] p-1">
                {(['truck', 'trailer', 'reefer'] as VehicleType[]).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => onSelectVehicle(v)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                      effectiveVehicle === v
                        ? 'bg-[#F5B800] text-[#0B0D10]'
                        : 'text-[#B2BAC9] hover:text-white'
                    }`}
                  >
                    {copy.vehicles[v]}
                  </button>
                ))}
              </div>
            )}

            {/* Fault Zone Quick Focus */}
            {mode === 'full' && onSelectFault && (
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#090B0F] p-1">
                {(['tires', 'mechanical', 'electrical', 'towing', 'cooling'] as FaultType[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => onSelectFault(f)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                      faultType === f
                        ? 'bg-[#E02424] text-white'
                        : 'text-[#B2BAC9] hover:text-white'
                    }`}
                  >
                    {copy.faults[f]}
                  </button>
                ))}
              </div>
            )}

            {/* Camera & Environment Controls */}
            {mode === 'full' && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setCameraView((prev) => (prev === 'hero' ? 'rear' : prev === 'rear' ? 'top' : 'hero'))}
                  className="btn-3d-steel rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap"
                >
                  {language === 'ar' ? 'زاوية أخرى' : 'Camera'}
                </button>
                <button
                  type="button"
                  onClick={() => setBeaconsOn((prev) => !prev)}
                  className={`flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                    beaconsOn
                      ? 'border-[#F5B800]/60 bg-[#F5B800]/15 text-[#F5B800]'
                      : 'border-[#303746] bg-[#161B24] text-[#9AA4B5]'
                  }`}
                >
                  <Zap className="h-3.5 w-3.5" />
                  <span>{language === 'ar' ? 'إضاءة الطوارئ' : 'Beacons'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDayMode((prev) => !prev)}
                  className="btn-3d-steel flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap"
                  aria-label={language === 'ar' ? 'تبديل إضاءة المشهد' : 'Toggle scene lighting'}
                >
                  {dayMode ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
                  <span>{dayMode ? (language === 'ar' ? 'ليلي' : 'Night') : language === 'ar' ? 'نهاري' : 'Day'}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
