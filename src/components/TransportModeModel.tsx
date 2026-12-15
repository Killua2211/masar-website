import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type {
  Group,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  Texture,
} from "three";

export type TransportMode = "metro" | "monorail" | "lrt" | "brt" | "enr";

type ThreeModule = typeof import("three");

type Livery = {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  stripeColor: string;
  ledText: string;
};

const liveries: Record<TransportMode, Livery> = {
  metro: {
    primaryColor: "#009E8E",
    secondaryColor: "#D0D6DC",
    accentColor: "#F4B41A",
    stripeColor: "#F4B41A",
    ledText: "ATTABA 001",
  },
  monorail: {
    primaryColor: "#F4F6F8",
    secondaryColor: "#161B22",
    accentColor: "#00A99D",
    stripeColor: "#F2D600",
    ledText: "EAST NILE",
  },
  lrt: {
    primaryColor: "#D7DADF",
    secondaryColor: "#ECEBE7",
    accentColor: "#C72D32",
    stripeColor: "#C72D32",
    ledText: "NEW CAPITAL",
  },
  brt: {
    primaryColor: "#229ED9",
    secondaryColor: "#F5F7FA",
    accentColor: "#1E88E5",
    stripeColor: "#E53935",
    ledText: "RING RD BRT",
  },
  enr: {
    primaryColor: "#B9BEC2",
    secondaryColor: "#D7D6D0",
    accentColor: "#33383D",
    stripeColor: "#D52B31",
    ledText: "EGYPT RAIL",
  },
};

type FleetScene = {
  renderer: import("three").WebGLRenderer;
  scene: import("three").Scene;
  camera: import("three").PerspectiveCamera;
  pivot: Group;
  ringMaterial: MeshBasicMaterial;
  accentLight: import("three").PointLight;
  currentVehicle: Group | null;
  transitionScale: number;
};

function standardMaterial(
  three: ThreeModule,
  color: string,
  roughness = 0.4,
  metalness = 0.12,
): MeshStandardMaterial {
  return new three.MeshStandardMaterial({
    color,
    metalness,
    roughness,
  });
}

function addBox(
  three: ThreeModule,
  parent: Group,
  size: [number, number, number],
  position: [number, number, number],
  surface: Material | Material[],
  castShadow = true,
): Mesh {
  const mesh = new three.Mesh(new three.BoxGeometry(...size), surface);
  mesh.position.set(...position);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function createCanvasTexture(three: ThreeModule, draw: (context: CanvasRenderingContext2D) => void): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 384;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Unable to create a transport livery texture");
  draw(context);
  const texture = new three.CanvasTexture(canvas);
  texture.colorSpace = three.SRGBColorSpace;
  return texture;
}

function createBusSideTexture(
  three: ThreeModule,
  livery: Livery,
  mirrored = false,
): Texture {
  return createCanvasTexture(three, (context) => {
    if (mirrored) {
      context.translate(1024, 0);
      context.scale(-1, 1);
    }

    context.fillStyle = livery.primaryColor;
    context.fillRect(0, 0, 1024, 384);
    context.fillStyle = livery.secondaryColor;
    context.beginPath();
    context.moveTo(0, 210);
    context.bezierCurveTo(220, 185, 520, 200, 740, 260);
    context.bezierCurveTo(850, 285, 940, 220, 1024, 155);
    context.lineTo(1024, 340);
    context.lineTo(0, 340);
    context.closePath();
    context.fill();

    context.fillStyle = livery.primaryColor;
    context.beginPath();
    context.moveTo(0, 250);
    context.lineTo(640, 355);
    context.lineTo(1024, 355);
    context.lineTo(1024, 384);
    context.lineTo(0, 384);
    context.closePath();
    context.fill();

    [0x1b9e4b, 0xf4c400, Number.parseInt(livery.stripeColor.slice(1), 16)].forEach(
      (color, index) => {
        context.strokeStyle = `#${color.toString(16).padStart(6, "0")}`;
        context.lineWidth = 13 - index;
        context.lineCap = "round";
        context.beginPath();
        context.moveTo(670 + index * 24, 305 + index * 12);
        context.quadraticCurveTo(
          830 + index * 18,
          285 + index * 8,
          965 + index * 14,
          175 + index * 18,
        );
        context.stroke();
      },
    );

    context.fillStyle = "#121820";
    context.fillRect(28, 52, 955, 132);
    context.fillStyle = "#090c10";
    for (let x = 28; x <= 983; x += 119) context.fillRect(x, 52, 8, 132);

    const glass = context.createLinearGradient(0, 52, 0, 184);
    glass.addColorStop(0, "rgba(255,255,255,0.16)");
    glass.addColorStop(0.5, "rgba(255,255,255,0.03)");
    glass.addColorStop(1, "rgba(0,0,0,0.2)");
    context.fillStyle = glass;
    context.fillRect(28, 52, 955, 132);

    context.fillStyle = "#ffffff";
    context.font = 'bold 20px "Space Grotesk", sans-serif';
    context.fillText("240141", 830, 36);
  });
}

function createMonorailSideTexture(
  three: ThreeModule,
  livery: Livery,
  mirrored = false,
): Texture {
  return createCanvasTexture(three, (context) => {
    if (mirrored) {
      context.translate(1024, 0);
      context.scale(-1, 1);
    }

    context.fillStyle = livery.primaryColor;
    context.fillRect(0, 0, 1024, 384);
    context.fillStyle = "#11161d";
    context.fillRect(20, 48, 984, 130);
    context.fillStyle = "#202833";
    for (let x = 20; x <= 1004; x += 123) context.fillRect(x, 48, 6, 130);

    const markings = [
      { x: 180, y: 235, radius: 58, color: livery.accentColor, width: 14 },
      { x: 255, y: 215, radius: 50, color: livery.stripeColor, width: 12 },
      { x: 335, y: 250, radius: 44, color: "#1C9C65", width: 11 },
      { x: 640, y: 240, radius: 54, color: livery.accentColor, width: 13 },
      { x: 720, y: 220, radius: 46, color: livery.stripeColor, width: 11 },
      { x: 795, y: 252, radius: 40, color: "#1C9C65", width: 10 },
    ];
    for (const marking of markings) {
      context.strokeStyle = marking.color;
      context.lineWidth = marking.width;
      context.beginPath();
      for (let index = 0; index < 6; index += 1) {
        const angle = (Math.PI / 3) * index + Math.PI / 6;
        const x = marking.x + Math.cos(angle) * marking.radius;
        const y = marking.y + Math.sin(angle) * marking.radius;
        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.closePath();
      context.stroke();
    }
  });
}

function createLedTexture(
  three: ThreeModule,
  text: string,
  background = "#0e0b0e",
  foreground = "#ffb300",
): Texture {
  return createCanvasTexture(three, (context) => {
    context.fillStyle = background;
    context.fillRect(0, 0, 1024, 384);
    context.fillStyle = "rgba(255,255,255,0.04)";
    for (let x = 0; x < 1024; x += 8) {
      for (let y = 0; y < 384; y += 8) context.fillRect(x, y, 4, 4);
    }
    context.fillStyle = foreground;
    context.font = 'bold 120px "Space Grotesk", monospace';
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(text, 512, 194);
  });
}

function createBus(three: ThreeModule, livery: Livery): Group {
  const bus = new three.Group();
  const primary = standardMaterial(three, livery.primaryColor, 0.28, 0.25);
  const secondary = standardMaterial(three, livery.secondaryColor, 0.35, 0.1);
  const glass = standardMaterial(three, "#0e141b", 0.08, 0.85);
  const trim = standardMaterial(three, "#181a1f", 0.6, 0.2);
  const road = standardMaterial(three, "#1b1c22", 0.9, 0.05);
  const wheel = standardMaterial(three, "#17171a", 0.85, 0.05);
  const hub = standardMaterial(three, "#cfd6de", 0.25, 0.85);
  const sideA = createBusSideTexture(three, livery);
  const sideB = createBusSideTexture(three, livery, true);
  const sideMaterials = [
    primary,
    primary,
    secondary,
    trim,
    new three.MeshStandardMaterial({ map: sideA, roughness: 0.3, metalness: 0.15 }),
    new three.MeshStandardMaterial({ map: sideB, roughness: 0.3, metalness: 0.15 }),
  ];

  const body = addBox(three, bus, [7.4, 2.05, 1.9], [0, 1.38, 0], sideMaterials);
  body.receiveShadow = true;

  const front = addBox(three, bus, [0.12, 1.05, 1.72], [3.72, 1.62, 0], glass);
  front.rotation.z = -0.06;
  const ledMaterial = new three.MeshBasicMaterial({
    map: createLedTexture(three, livery.ledText),
  });
  addBox(three, bus, [0.08, 0.22, 1.3], [3.74, 2.25, 0], ledMaterial);
  addBox(three, bus, [0.08, 0.26, 0.85], [3.74, 0.62, 0], trim);

  const headlightMaterial = new three.MeshStandardMaterial({
    color: "#ffffff",
    emissive: "#e6f4ff",
    emissiveIntensity: 2.4,
  });
  for (const side of [-1, 1]) {
    addBox(three, bus, [0.1, 0.16, 0.3], [3.73, 0.72, side * 0.68], headlightMaterial);
    addBox(
      three,
      bus,
      [0.08, 0.42, 0.18],
      [-3.72, 0.92, side * 0.72],
      standardMaterial(three, "#ff2b2b", 0.6, 0.05),
    );
  }

  const roof = addBox(
    three,
    bus,
    [3.8, 0.24, 1.32],
    [-0.2, 2.52, 0],
    secondary,
  );
  roof.castShadow = true;

  const wheelGeometry = new three.CylinderGeometry(0.42, 0.42, 0.26, 28);
  const hubGeometry = new three.CylinderGeometry(0.24, 0.24, 0.28, 20);
  wheelGeometry.rotateX(Math.PI / 2);
  hubGeometry.rotateX(Math.PI / 2);
  for (const [x, z] of [
    [2.25, 0.91],
    [2.25, -0.91],
    [-2.15, 0.91],
    [-2.15, -0.91],
  ]) {
    const tire = new three.Mesh(wheelGeometry, wheel);
    tire.position.set(x, 0.42, z);
    tire.castShadow = true;
    const wheelHub = new three.Mesh(hubGeometry, hub);
    wheelHub.position.set(x, 0.42, z * 1.08);
    bus.add(tire, wheelHub);
  }

  addBox(three, bus, [9.6, 0.12, 3.1], [0, -0.06, 0], road, false);
  addBox(
    three,
    bus,
    [9.6, 0.16, 0.18],
    [0, 0.02, 1.55],
    standardMaterial(three, livery.primaryColor, 0.5),
  );
  return bus;
}

function addRailPlatform(
  three: ThreeModule,
  train: Group,
  length: number,
  railColor: string,
): void {
  addBox(
    three,
    train,
    [length, 0.12, 2.6],
    [0, -0.06, 0],
    standardMaterial(three, "#1b1a20", 0.95),
    false,
  );
  const railMaterial = standardMaterial(three, railColor, 0.2, 0.9);
  for (const side of [-0.62, 0.62]) {
    addBox(three, train, [length, 0.08, 0.08], [0, 0.04, side], railMaterial);
  }
}

function createMetro(three: ThreeModule, livery: Livery): Group {
  const train = new three.Group();
  const bodyMaterial = standardMaterial(three, livery.primaryColor, 0.22, 0.45);
  const roofMaterial = standardMaterial(three, livery.secondaryColor, 0.28, 0.72);
  const accentMaterial = standardMaterial(three, livery.accentColor, 0.25, 0.35);
  const glass = standardMaterial(three, "#0b1016", 0.08, 0.9);
  const undercarriage = standardMaterial(three, "#1b1d22", 0.6, 0.5);
  const endCars = [-2.25, 2.25];

  endCars.forEach((carPosition, index) => {
    const isFront = index === 1;
    const direction = isFront ? 1 : -1;
    const car = new three.Group();
    car.position.x = carPosition;

    addBox(three, car, [4.15, 1.72, 1.78], [0, 1.25, 0], roofMaterial);
    addBox(three, car, [4.18, 0.34, 1.8], [0, 2.15, 0], bodyMaterial);

    for (const side of [-1, 1]) {
      addBox(three, car, [4.16, 0.16, 0.04], [0, 0.95, side * 0.9], accentMaterial);
      for (let x = -1.5; x <= 1.5; x += 0.75) {
        addBox(three, car, [0.54, 0.64, 0.05], [x, 1.52, side * 0.9], glass);
      }
    }

    for (const x of [-1, 1]) {
      addBox(three, car, [1.1, 0.16, 1.15], [x, 0.28, 0], undercarriage);
    }

    addBox(
      three,
      car,
      [0.42, 1.82, 1.8],
      [direction * 2.15, 1.28, 0],
      bodyMaterial,
    ).rotation.z = direction * -0.08;
    addBox(
      three,
      car,
      [0.46, 0.18, 1.83],
      [direction * 2.18, 0.62, 0],
      accentMaterial,
    );
    addBox(
      three,
      car,
      [0.14, 0.96, 1.42],
      [direction * 2.34, 1.48, 0],
      glass,
    );

    if (isFront) {
      const led = new three.MeshBasicMaterial({
        map: createLedTexture(three, livery.ledText, "#090909", "#ff9f1c"),
      });
      addBox(three, car, [0.06, 0.18, 0.96], [2.4, 1.86, 0], led);
      const light = new three.MeshStandardMaterial({
        color: "#ffffff",
        emissive: "#fff5d6",
        emissiveIntensity: 2.6,
      });
      for (const side of [-0.45, 0.45]) {
        const lamp = new three.Mesh(new three.SphereGeometry(0.1, 16, 12), light);
        lamp.position.set(2.38, 0.88, side);
        car.add(lamp);
      }
    }

    train.add(car);
  });

  addBox(
    three,
    train,
    [0.45, 1.78, 1.56],
    [0, 1.26, 0],
    undercarriage,
  );
  addRailPlatform(three, train, 10.2, "#8e99a4");
  return train;
}

function createMonorail(three: ThreeModule, livery: Livery): Group {
  const train = new three.Group();
  const primary = standardMaterial(three, livery.primaryColor, 0.2, 0.2);
  const secondary = standardMaterial(three, livery.secondaryColor, 0.12, 0.8);
  const trim = standardMaterial(three, "#9aa0a6", 0.85, 0.05);
  const glass = standardMaterial(three, "#0b1016", 0.08, 0.9);
  const sideA = createMonorailSideTexture(three, livery);
  const sideB = createMonorailSideTexture(three, livery, true);
  const bodyMaterials = [
    primary,
    primary,
    primary,
    secondary,
    new three.MeshStandardMaterial({ map: sideA, roughness: 0.22, metalness: 0.18 }),
    new three.MeshStandardMaterial({ map: sideB, roughness: 0.22, metalness: 0.18 }),
  ];

  addBox(
    three,
    train,
    [10.8, 0.95, 0.78],
    [0, 0.62, 0],
    trim,
  ).receiveShadow = true;
  for (const x of [-3.4, 3.4]) {
    addBox(three, train, [0.65, 1.15, 0.65], [x, -0.3, 0], trim);
  }

  for (const center of [-2.25, 2.25]) {
    const isFront = center > 0;
    const direction = isFront ? 1 : -1;
    const car = new three.Group();
    car.position.x = center;
    addBox(three, car, [4.2, 1.65, 1.66], [0, 1.68, 0], bodyMaterials);

    for (const side of [-1, 1]) {
      addBox(three, car, [4.1, 0.42, 0.12], [0, 0.82, side * 0.78], primary);
    }

    addBox(
      three,
      car,
      [0.95, 1.28, 1.56],
      [direction * 2.38, 1.5, 0],
      primary,
    ).rotation.z = direction * -0.28;
    addBox(
      three,
      car,
      [0.75, 0.86, 1.38],
      [direction * 2.46, 1.72, 0],
      secondary,
    ).rotation.z = direction * -0.34;
    addBox(
      three,
      car,
      [0.08, 0.42, 0.92],
      [direction * 2.55, 1.83, 0],
      glass,
    ).rotation.z = direction * -0.34;

    if (isFront) {
      addBox(
        three,
        car,
        [0.06, 0.18, 0.72],
        [2.86, 1.56, 0],
        new three.MeshBasicMaterial({
          map: createLedTexture(three, livery.ledText, "#0c1015", "#ffffff"),
        }),
      ).rotation.z = -0.34;
      const light = new three.MeshStandardMaterial({
        color: "#ffffff",
        emissive: "#dff6ff",
        emissiveIntensity: 2.5,
      });
      for (const side of [-0.44, 0.44]) {
        const lamp = new three.Mesh(new three.SphereGeometry(0.1, 16, 12), light);
        lamp.position.set(2.85, 1.15, side);
        car.add(lamp);
      }
    }
    train.add(car);
  }

  addBox(
    three,
    train,
    [0.45, 1.62, 1.52],
    [0, 1.68, 0],
    secondary,
  );
  return train;
}

function addEnrWheel(
  three: ThreeModule,
  parent: Group,
  x: number,
  side: number,
  material: MeshStandardMaterial,
): void {
  const geometry = new three.CylinderGeometry(0.31, 0.31, 0.22, 20);
  geometry.rotateX(Math.PI / 2);
  const wheel = new three.Mesh(geometry, material);
  wheel.position.set(x, 0.34, side * 0.93);
  wheel.castShadow = true;
  parent.add(wheel);
}

function createEnrTrain(three: ThreeModule, livery: Livery): Group {
  const train = new three.Group();
  const silver = standardMaterial(three, livery.primaryColor, 0.32, 0.42);
  const coachColor = standardMaterial(three, livery.secondaryColor, 0.38, 0.18);
  const red = standardMaterial(three, livery.stripeColor, 0.3, 0.25);
  const glass = standardMaterial(three, "#111920", 0.08, 0.85);
  const detail = standardMaterial(three, "#555d63", 0.45, 0.5);
  const wheels = standardMaterial(three, "#17191d", 0.75, 0.15);

  addRailPlatform(three, train, 12.2, "#91979b");

  const locomotive = new three.Group();
  addBox(three, locomotive, [4.55, 1.05, 1.8], [-0.05, 0.98, 0], silver);
  addBox(three, locomotive, [1.45, 0.8, 1.8], [1.48, 1.76, 0], silver);
  addBox(three, locomotive, [4.45, 0.16, 0.05], [-0.05, 0.7, 0.92], red);
  addBox(three, locomotive, [4.45, 0.16, 0.05], [-0.05, 0.7, -0.92], red);
  addBox(three, locomotive, [0.18, 0.78, 1.84], [2.26, 0.92, 0], red);
  addBox(three, locomotive, [0.06, 0.42, 1.32], [2.25, 1.84, 0], glass);
  addBox(three, locomotive, [0.78, 0.12, 1.28], [1.35, 2.22, 0], detail);

  for (const side of [-1, 1]) {
    addBox(
      three,
      locomotive,
      [0.05, 0.38, 0.48],
      [1.53, 1.78, side * 0.93],
      glass,
    );
    for (let index = 0; index < 7; index += 1) {
      addBox(
        three,
        locomotive,
        [0.045, 0.44, 0.055],
        [-1.7 + index * 0.34, 1.0, side * 0.93],
        detail,
      );
    }
    for (const x of [-1.7, -1.25, -0.8, 0.75, 1.2, 1.65]) {
      addEnrWheel(three, locomotive, x, side, wheels);
    }
  }

  for (const side of [-0.48, 0.48]) {
    const lamp = new three.Mesh(
      new three.SphereGeometry(0.09, 14, 10),
      new three.MeshStandardMaterial({
        color: "#ffffff",
        emissive: "#fff0d0",
        emissiveIntensity: 2,
      }),
    );
    lamp.position.set(2.36, 0.75, side);
    locomotive.add(lamp);
  }
  train.add(locomotive);

  const coach = new three.Group();
  coach.position.x = -4.05;
  addBox(three, coach, [3.5, 1.7, 1.78], [0, 1.22, 0], coachColor);
  addBox(three, coach, [3.52, 0.13, 0.05], [0, 0.8, 0.91], red);
  addBox(three, coach, [3.52, 0.13, 0.05], [0, 0.8, -0.91], red);
  for (const side of [-1, 1]) {
    for (const x of [-1.2, -0.55, 0.1, 0.75, 1.3]) {
      addBox(three, coach, [0.46, 0.7, 0.05], [x, 1.42, side * 0.91], glass);
    }
    for (const x of [-1.25, -0.8, 0.8, 1.25]) {
      addEnrWheel(three, coach, x, side, wheels);
    }
  }
  train.add(coach);
  return train;
}

function createVehicle(three: ThreeModule, mode: TransportMode): Group {
  if (mode === "brt") return createBus(three, liveries.brt);
  if (mode === "metro") return createMetro(three, liveries.metro);
  if (mode === "monorail") return createMonorail(three, liveries.monorail);
  if (mode === "lrt") return createMetro(three, liveries.lrt);
  return createEnrTrain(three, liveries.enr);
}

function disposeVehicle(vehicle: Group): void {
  const disposedTextures = new Set<Texture>();
  vehicle.traverse((object) => {
    const mesh = object as Mesh & {
      geometry?: import("three").BufferGeometry;
      material?: Material | Material[];
      isMesh?: boolean;
    };
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    const materials = mesh.material
      ? Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material]
      : [];
    for (const currentMaterial of materials) {
      const texturedMaterial = currentMaterial as Material & { map?: Texture | null };
      if (texturedMaterial.map && !disposedTextures.has(texturedMaterial.map)) {
        disposedTextures.add(texturedMaterial.map);
        texturedMaterial.map.dispose();
      }
      currentMaterial.dispose();
    }
  });
}

export default function TransportModeModel({
  mode,
  autoRotate,
}: {
  mode: TransportMode;
  autoRotate: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const threeRef = useRef<ThreeModule | null>(null);
  const fleetSceneRef = useRef<FleetScene | null>(null);
  const modeRef = useRef(mode);
  const autoRotateRef = useRef(autoRotate);
  const dragRef = useRef({ active: false, x: 0, y: 0 });
  const dragOffsetRef = useRef({ x: 0, y: 0 });
  const orbitAngleRef = useRef(0);
  const [unavailable, setUnavailable] = useState(false);
  const { t } = useTranslation();

  modeRef.current = mode;
  autoRotateRef.current = autoRotate;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let disposed = false;
    let animationFrame = 0;
    let lastFrameTime = performance.now();
    let resizeObserver: ResizeObserver | undefined;
    let themeObserver: MutationObserver | undefined;
    let cleanupCanvasListeners: (() => void) | undefined;
    let renderer: import("three").WebGLRenderer | undefined;
    let scene: import("three").Scene | undefined;

    const initialize = async () => {
      try {
        const three = await import("three");
        if (disposed) return;
        threeRef.current = three;

        const width = canvas.clientWidth || 640;
        const height = canvas.clientHeight || 520;
        const camera = new three.PerspectiveCamera(36, width / height, 0.1, 100);
        camera.zoom = camera.aspect / 1.2;
        camera.updateProjectionMatrix();
        camera.position.set(0, 3.3, 13.5);
        camera.lookAt(0, 1, 0);

        renderer = new three.WebGLRenderer({
          antialias: true,
          alpha: true,
          canvas,
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height, false);
        renderer.setClearColor(0x000000, 0);
        renderer.outputColorSpace = three.SRGBColorSpace;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = three.PCFShadowMap;

        scene = new three.Scene();
        const ambient = new three.AmbientLight("#f7efe2", 1.15);
        scene.add(ambient);
        const keyLight = new three.DirectionalLight("#fff8eb", 2.4);
        keyLight.position.set(7, 11, 8);
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(1024, 1024);
        scene.add(keyLight);
        const fillLight = new three.DirectionalLight("#62c4ff", 1.2);
        fillLight.position.set(-8, 5, -7);
        scene.add(fillLight);
        const accentLight = new three.PointLight(liveries[modeRef.current].primaryColor, 2.5, 18);
        accentLight.position.set(0, 0.5, 4);
        scene.add(accentLight);

        const isDarkTheme = () => document.documentElement.classList.contains("dark");
        const buildGrid = () => {
          const next = isDarkTheme()
            ? new three.GridHelper(18, 22, "#3d2838", "#241822")
            : new three.GridHelper(18, 22, "#cdbda4", "#e4d8c5");
          next.position.y = -0.15;
          return next;
        };
        let grid = buildGrid();
        scene.add(grid);
        const activeScene = scene;
        themeObserver = new MutationObserver(() => {
          activeScene.remove(grid);
          grid.geometry.dispose();
          (grid.material as Material).dispose();
          grid = buildGrid();
          activeScene.add(grid);
        });
        themeObserver.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ["class"],
        });

        const ringGeometry = new three.RingGeometry(5.1, 5.24, 72);
        ringGeometry.rotateX(-Math.PI / 2);
        const ringMaterial = new three.MeshBasicMaterial({
          color: liveries[modeRef.current].accentColor,
          transparent: true,
          opacity: 0.6,
          side: three.DoubleSide,
        });
        const ring = new three.Mesh(ringGeometry, ringMaterial);
        ring.position.y = -0.12;
        scene.add(ring);

        const pivot = new three.Group();
        scene.add(pivot);
        const currentVehicle = createVehicle(three, modeRef.current);
        pivot.add(currentVehicle);
        fleetSceneRef.current = {
          renderer,
          scene,
          camera,
          pivot,
          ringMaterial,
          accentLight,
          currentVehicle,
          transitionScale: 0.78,
        };

        const resize = () => {
          if (!renderer) return;
          const nextWidth = canvas.clientWidth || 640;
          const nextHeight = canvas.clientHeight || 520;
          camera.aspect = nextWidth / nextHeight;
          camera.zoom = camera.aspect / 1.2;
          camera.updateProjectionMatrix();
          renderer.setSize(nextWidth, nextHeight, false);
        };
        resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(canvas);
        window.addEventListener("resize", resize);

        const onPointerDown = (event: PointerEvent) => {
          dragRef.current = { active: true, x: event.clientX, y: event.clientY };
          canvas.setPointerCapture(event.pointerId);
        };
        const onPointerMove = (event: PointerEvent) => {
          if (!dragRef.current.active) return;
          const dx = event.clientX - dragRef.current.x;
          const dy = event.clientY - dragRef.current.y;
          dragRef.current.x = event.clientX;
          dragRef.current.y = event.clientY;
          dragOffsetRef.current.x += dx * 0.008;
          dragOffsetRef.current.y += dy * 0.004;
        };
        const stopDragging = (event: PointerEvent) => {
          dragRef.current.active = false;
          if (canvas.hasPointerCapture(event.pointerId)) {
            canvas.releasePointerCapture(event.pointerId);
          }
        };
        canvas.addEventListener("pointerdown", onPointerDown);
        canvas.addEventListener("pointermove", onPointerMove);
        canvas.addEventListener("pointerup", stopDragging);
        canvas.addEventListener("pointercancel", stopDragging);
        cleanupCanvasListeners = () => {
          canvas.removeEventListener("pointerdown", onPointerDown);
          canvas.removeEventListener("pointermove", onPointerMove);
          canvas.removeEventListener("pointerup", stopDragging);
          canvas.removeEventListener("pointercancel", stopDragging);
          window.removeEventListener("resize", resize);
        };

        const animate = (time: number) => {
          if (disposed || !renderer || !scene) return;
          const delta = Math.min((time - lastFrameTime) / 1000, 0.05);
          lastFrameTime = time;
          const handles = fleetSceneRef.current;
          if (handles) {
            if (autoRotateRef.current && !dragRef.current.active) {
              orbitAngleRef.current += delta * 0.06;
            }
            handles.pivot.rotation.y = three.MathUtils.lerp(
              handles.pivot.rotation.y,
              -0.58 + dragOffsetRef.current.x + orbitAngleRef.current,
              0.08,
            );
            handles.pivot.rotation.x = three.MathUtils.lerp(
              handles.pivot.rotation.x,
              three.MathUtils.clamp(0.04 + dragOffsetRef.current.y, -0.25, 0.35),
              0.08,
            );
            handles.transitionScale = three.MathUtils.lerp(
              handles.transitionScale,
              1,
              0.11,
            );
            handles.pivot.scale.setScalar(handles.transitionScale);
            handles.pivot.position.y = Math.sin(time * 0.0014) * 0.04;
          }
          renderer.render(scene, camera);
          animationFrame = window.requestAnimationFrame(animate);
        };
        animationFrame = window.requestAnimationFrame(animate);
      } catch (error) {
        if (!disposed) {
          console.error("Unable to initialize the 3D fleet viewer", error);
          setUnavailable(true);
          renderer?.dispose();
        }
      }
    };

    setUnavailable(false);
    void initialize();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(animationFrame);
      resizeObserver?.disconnect();
      themeObserver?.disconnect();
      cleanupCanvasListeners?.();
      const handles = fleetSceneRef.current;
      if (handles?.currentVehicle && threeRef.current) {
        disposeVehicle(handles.currentVehicle);
      }
      if (scene) {
        scene.traverse((object) => {
          const renderable = object as Object3D & {
            geometry?: import("three").BufferGeometry;
            material?: Material | Material[];
          };
          renderable.geometry?.dispose();
          const materials = renderable.material
            ? Array.isArray(renderable.material)
              ? renderable.material
              : [renderable.material]
            : [];
          for (const currentMaterial of materials) currentMaterial.dispose();
        });
      }
      renderer?.dispose();
      fleetSceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    const three = threeRef.current;
    const handles = fleetSceneRef.current;
    if (!three || !handles) return;

    if (handles.currentVehicle) {
      handles.pivot.remove(handles.currentVehicle);
      disposeVehicle(handles.currentVehicle);
    }
    orbitAngleRef.current = 0;
    dragOffsetRef.current = { x: 0, y: 0 };
    handles.pivot.rotation.set(0, -0.58, 0);
    const vehicle = createVehicle(three, mode);
    handles.pivot.add(vehicle);
    handles.currentVehicle = vehicle;
    handles.transitionScale = 0.78;
    handles.ringMaterial.color.set(liveries[mode].accentColor);
    handles.accentLight.color.set(liveries[mode].primaryColor);
  }, [mode]);

  return (
    <>
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full cursor-grab touch-pan-y active:cursor-grabbing"
        aria-hidden="true"
      />
      {unavailable && (
        <span className="pointer-events-none absolute inset-0 z-10 grid place-items-center text-xs text-white/75">
          {t("network.previewUnavailable")}
        </span>
      )}
    </>
  );
}
