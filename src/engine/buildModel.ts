import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type {
  BlueprintMaterial,
  BlueprintPart,
  MeshStats,
  SceneBlueprint,
  ShadingMode,
} from '../types/blueprint';
import { getProceduralTextures } from './textures';

const DEG2RAD = Math.PI / 180;

export interface BuiltModelResult {
  root: THREE.Group;
  stats: MeshStats;
  materialMap: Map<string, THREE.MeshPhysicalMaterial>;
  partGroups: Map<string, THREE.Object3D[]>;
  dispose: () => void;
}

export function createPartGeometry(part: BlueprintPart): THREE.BufferGeometry {
  const segs = Math.max(6, Math.round(part.radialSegments ?? 32));
  const hSegs = Math.max(1, Math.round(part.heightSegments ?? 1));

  switch (part.type) {
    case 'box':
      return new THREE.BoxGeometry(
        Math.max(0.005, part.width ?? 0.5),
        Math.max(0.005, part.height ?? 0.5),
        Math.max(0.005, part.depth ?? 0.5)
      );

    case 'rounded_box': {
      const w = Math.max(0.01, part.width ?? 0.5);
      const h = Math.max(0.01, part.height ?? 0.5);
      const d = Math.max(0.01, part.depth ?? 0.5);
      const maxR = Math.min(w, h, d) * 0.45;
      const r = Math.min(maxR, Math.max(0.002, part.bevelRadius ?? Math.min(w, h, d) * 0.1));
      const rSegs = Math.max(2, Math.min(6, Math.round(part.heightSegments ?? 3)));
      return new RoundedBoxGeometry(w, h, d, rSegs, r);
    }

    case 'cylinder':
      return new THREE.CylinderGeometry(
        Math.max(0.001, part.radiusTop ?? part.radius ?? 0.25),
        Math.max(0.001, part.radiusBottom ?? part.radius ?? 0.25),
        Math.max(0.005, part.height ?? 0.5),
        segs,
        hSegs
      );

    case 'cone':
      return new THREE.ConeGeometry(
        Math.max(0.005, part.radius ?? 0.25),
        Math.max(0.005, part.height ?? 0.5),
        segs,
        hSegs
      );

    case 'sphere':
      return new THREE.SphereGeometry(
        Math.max(0.005, part.radius ?? 0.25),
        Math.max(12, segs),
        Math.max(10, Math.round(part.heightSegments ?? 24)),
        part.phiStart ?? 0,
        part.phiLength ?? Math.PI * 2,
        part.thetaStart ?? 0,
        part.thetaLength ?? Math.PI
      );

    case 'torus':
      return new THREE.TorusGeometry(
        Math.max(0.01, part.radius ?? 0.3),
        Math.max(0.004, part.tube ?? 0.05),
        Math.max(8, hSegs > 1 ? hSegs : 16),
        Math.max(16, segs),
        part.arc ?? Math.PI * 2
      );

    case 'capsule':
      return new THREE.CapsuleGeometry(
        Math.max(0.005, part.radius ?? 0.15),
        Math.max(0.005, part.length ?? part.height ?? 0.4),
        6,
        Math.max(10, segs)
      );

    case 'ring': {
      const inner = Math.max(0.002, part.innerRadius ?? 0.15);
      const outer = Math.max(inner + 0.01, part.outerRadius ?? 0.3);
      return new THREE.RingGeometry(inner, outer, Math.max(12, segs));
    }

    case 'lathe': {
      const rawPts = part.profile && part.profile.length >= 2
        ? part.profile
        : [
            [0.002, 0],
            [0.25, 0],
            [0.25, 0.5],
            [0.002, 0.5],
          ];
      const pts = rawPts.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y));
      const geo = new THREE.LatheGeometry(
        pts,
        Math.max(6, segs),
        part.phiStart ?? 0,
        part.phiLength ?? Math.PI * 2
      );
      geo.computeVertexNormals();
      return geo;
    }

    case 'extrude': {
      const rawShape = part.shape && part.shape.length >= 3
        ? part.shape
        : [
            [-0.25, -0.25],
            [0.25, -0.25],
            [0.25, 0.25],
            [-0.25, 0.25],
          ];
      const shape = new THREE.Shape();
      shape.moveTo(rawShape[0][0], rawShape[0][1]);
      for (let i = 1; i < rawShape.length; i++) {
        shape.lineTo(rawShape[i][0], rawShape[i][1]);
      }
      shape.closePath();

      if (part.holes && part.holes.length > 0) {
        for (const holePts of part.holes) {
          if (holePts.length < 3) continue;
          const hole = new THREE.Path();
          hole.moveTo(holePts[0][0], holePts[0][1]);
          for (let i = 1; i < holePts.length; i++) {
            hole.lineTo(holePts[i][0], holePts[i][1]);
          }
          hole.closePath();
          shape.holes.push(hole);
        }
      }

      const depth = Math.max(0.005, part.depth ?? 0.2);
      const bevelT = Math.max(0, part.bevelThickness ?? 0.015);
      const bevelS = Math.max(0, part.bevelSize ?? 0.015);
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: bevelT > 0.001 || bevelS > 0.001,
        bevelThickness: bevelT,
        bevelSize: bevelS,
        bevelSegments: 3,
        curveSegments: 16,
      });
      // Center extrusion along Z so rotations and placement feel intuitive
      geo.translate(0, 0, -depth / 2);
      geo.computeVertexNormals();
      return geo;
    }

    case 'tube': {
      const rawPath = part.path && part.path.length >= 2
        ? part.path
        : [
            [-0.3, 0, 0],
            [0, 0.3, 0],
            [0.3, 0, 0],
          ];
      const curvePts = rawPath.map(([x, y, z]) => new THREE.Vector3(x, y, z));
      const curve = new THREE.CatmullRomCurve3(curvePts, Boolean(part.closed));
      const tubularSegments = Math.max(12, Math.min(64, curvePts.length * 10));
      const radius = Math.max(0.004, part.radius ?? 0.04);
      return new THREE.TubeGeometry(curve, tubularSegments, radius, Math.max(8, Math.min(24, segs)), Boolean(part.closed));
    }

    default:
      return new THREE.BoxGeometry(0.4, 0.4, 0.4);
  }
}

export function createPhysicalMaterial(
  mat: BlueprintMaterial,
  isSoftwareGl: boolean,
  maxAnisotropy: number
): THREE.MeshPhysicalMaterial {
  const isGlass = mat.textureType === 'glass' || (mat.transmission ?? 0) > 0.2;
  const textures = getProceduralTextures(mat.textureType, mat.textureScale ?? 1, maxAnisotropy);

  const physMat = new THREE.MeshPhysicalMaterial({
    name: mat.name,
    color: new THREE.Color(mat.color),
    roughness: mat.roughness,
    metalness: mat.metalness,
    clearcoat: mat.clearcoat ?? (mat.textureType === 'ceramic' || mat.textureType === 'carbon' ? 0.65 : 0),
    clearcoatRoughness: mat.clearcoatRoughness ?? 0.12,
    ior: mat.ior ?? 1.5,
    anisotropy: !isSoftwareGl ? (mat.anisotropy ?? (mat.textureType === 'brushed_metal' ? 0.45 : 0)) : 0,
    emissive: mat.emissive ? new THREE.Color(mat.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: mat.emissiveIntensity ?? 0,
    bumpMap: textures.bumpMap,
    bumpScale: mat.bumpScale ?? defaultBumpScale(mat.textureType),
    roughnessMap: textures.roughnessMap,
    map: textures.colorVariationMap,
    side: THREE.FrontSide,
  });

  if (isGlass) {
    physMat.transmission = isSoftwareGl ? 0 : (mat.transmission ?? 0.88);
    physMat.thickness = 0.35;
    physMat.transparent = true;
    physMat.opacity = isSoftwareGl ? Math.min(0.42, mat.opacity ?? 0.38) : (mat.opacity ?? 0.96);
    physMat.depthWrite = false;
    physMat.roughness = Math.min(0.16, mat.roughness);
    physMat.clearcoat = 1.0;
    physMat.clearcoatRoughness = 0.04;
  } else if ((mat.opacity ?? 1) < 0.99) {
    physMat.transparent = true;
    physMat.opacity = mat.opacity ?? 1;
  }

  return physMat;
}

function defaultBumpScale(type: BlueprintMaterial['textureType']): number {
  switch (type) {
    case 'knurled_metal':
      return 0.018;
    case 'leather':
      return 0.012;
    case 'fabric':
      return 0.008;
    case 'wood_grain':
      return 0.006;
    case 'stone':
      return 0.012;
    case 'carbon':
      return 0.005;
    case 'brushed_metal':
      return 0.003;
    case 'matte_plastic':
      return 0.003;
    default:
      return 0.0;
  }
}

export function buildModelFromBlueprint(
  blueprint: SceneBlueprint,
  options: { isSoftwareGl: boolean; maxAnisotropy: number }
): BuiltModelResult {
  const root = new THREE.Group();
  root.name = blueprint.name;

  const materialMap = new Map<string, THREE.MeshPhysicalMaterial>();
  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const partGroups = new Map<string, THREE.Object3D[]>();

  for (const matDef of blueprint.materials) {
    const mat = createPhysicalMaterial(matDef, options.isSoftwareGl, options.maxAnisotropy);
    materialMap.set(matDef.id, mat);
  }

  const fallbackMat = new THREE.MeshPhysicalMaterial({
    color: 0x9aa3b0,
    roughness: 0.4,
    metalness: 0.5,
  });

  let meshCount = 0;
  let triangleCount = 0;
  let vertexCount = 0;

  for (const part of blueprint.parts) {
    if (part.hidden) continue;

    const baseGeo = createPartGeometry(part);
    geometriesToDispose.push(baseGeo);

    const baseMat = materialMap.get(part.materialId) ?? fallbackMat;
    let partMat: THREE.MeshPhysicalMaterial = baseMat;
    if (part.flatShading && !baseMat.flatShading) {
      partMat = baseMat.clone();
      partMat.flatShading = true;
      partMat.needsUpdate = true;
    }

    const triForOne = baseGeo.index
      ? baseGeo.index.count / 3
      : (baseGeo.attributes.position?.count ?? 0) / 3;
    const vertForOne = baseGeo.attributes.position?.count ?? 0;

    const createInstanceMesh = (instanceName: string, mirrored: boolean): THREE.Mesh => {
      const mesh = new THREE.Mesh(baseGeo, partMat);
      mesh.name = instanceName;
      mesh.castShadow = !partMat.transparent || partMat.opacity > 0.7;
      mesh.receiveShadow = true;
      mesh.layers.enable(1); // interactive picking layer

      const px = mirrored ? -part.position[0] : part.position[0];
      const py = part.position[1];
      const pz = part.position[2];
      mesh.position.set(px, py, pz);

      const rx = part.rotation[0] * DEG2RAD;
      const ry = (mirrored ? -part.rotation[1] : part.rotation[1]) * DEG2RAD;
      const rz = (mirrored ? -part.rotation[2] : part.rotation[2]) * DEG2RAD;
      mesh.rotation.set(rx, ry, rz);

      const s = part.scale ?? [1, 1, 1];
      mesh.scale.set(mirrored ? -s[0] : s[0], s[1], s[2]);

      if (part.type === 'extrude' || part.type === 'lathe') {
        if (partMat.flatShading) {
          baseGeo.computeVertexNormals();
        }
      }

      if (partMat.transparent) {
        mesh.renderOrder = 2;
      }

      const exp = part.explodeVector ?? [
        px * 0.55,
        Math.max(0, (py - 0.8) * 0.4),
        pz * 0.55,
      ];
      const ex = mirrored ? -exp[0] : exp[0];

      mesh.userData = {
        partId: part.id,
        partName: part.name,
        partGroup: part.group,
        materialId: part.materialId,
        geometryType: part.type,
        basePosition: mesh.position.clone(),
        explodeOffset: new THREE.Vector3(ex, exp[1], exp[2]),
        originalMaterial: partMat,
      };

      meshCount += 1;
      triangleCount += Math.round(triForOne);
      vertexCount += Math.round(vertForOne);
      return mesh;
    };

    const instances: THREE.Object3D[] = [];

    if (part.repeatRadial && part.repeatRadial.count >= 2) {
      const { count, radius, axis = 'y' } = part.repeatRadial;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2;
        const m = createInstanceMesh(`${part.name} #${i + 1}`, false);
        if (axis === 'y') {
          m.position.x = part.position[0] + Math.cos(angle) * radius;
          m.position.z = part.position[2] + Math.sin(angle) * radius;
          m.rotation.y += -angle;
          m.userData.explodeOffset = new THREE.Vector3(
            Math.cos(angle) * 0.5,
            (part.explodeVector?.[1] ?? 0.2),
            Math.sin(angle) * 0.5
          );
        } else if (axis === 'z') {
          m.position.x = part.position[0] + Math.cos(angle) * radius;
          m.position.y = part.position[1] + Math.sin(angle) * radius;
          m.rotation.z += angle;
          m.userData.explodeOffset = new THREE.Vector3(
            Math.cos(angle) * 0.45,
            Math.sin(angle) * 0.45,
            part.explodeVector?.[2] ?? 0.2
          );
        } else {
          m.position.y = part.position[1] + Math.cos(angle) * radius;
          m.position.z = part.position[2] + Math.sin(angle) * radius;
          m.rotation.x += angle;
          m.userData.explodeOffset = new THREE.Vector3(
            part.explodeVector?.[0] ?? 0.2,
            Math.cos(angle) * 0.45,
            Math.sin(angle) * 0.45
          );
        }
        m.userData.basePosition = m.position.clone();
        root.add(m);
        instances.push(m);
      }
    } else {
      const primary = createInstanceMesh(part.name, false);
      root.add(primary);
      instances.push(primary);

      if (part.mirrorX && Math.abs(part.position[0]) > 0.005) {
        const mirrored = createInstanceMesh(`${part.name} (Mirrored)`, true);
        // Flip winding compensation using negative scale handled via DoubleSide so backfaces never disappear
        if (!mirrored.material || !(mirrored.material instanceof THREE.MeshPhysicalMaterial)) {
          // noop
        } else {
          mirrored.material.side = THREE.DoubleSide;
        }
        root.add(mirrored);
        instances.push(mirrored);
      }
    }

    partGroups.set(part.id, instances);
  }

  // Seat flush on Y = 0 and center horizontally on X/Z
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  if (!box.isEmpty()) {
    box.getSize(size);
    box.getCenter(center);
    root.position.set(-center.x, -box.min.y, -center.z);
  }

  const stats: MeshStats = {
    partCount: blueprint.parts.filter((p) => !p.hidden).length,
    meshCount,
    triangleCount,
    vertexCount,
    width: size.x,
    height: size.y,
    depth: size.z,
  };

  const dispose = () => {
    geometriesToDispose.forEach((g) => g.dispose());
    materialMap.forEach((m) => m.dispose());
    fallbackMat.dispose();
  };

  return { root, stats, materialMap, partGroups, dispose };
}

export function applyShadingMode(
  model: THREE.Group,
  mode: ShadingMode,
  clayMat: THREE.MeshStandardMaterial,
  normalMat: THREE.MeshNormalMaterial
) {
  model.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const orig = obj.userData.originalMaterial as THREE.MeshPhysicalMaterial | undefined;
    if (!orig) return;

    if (mode === 'pbr') {
      orig.wireframe = false;
      obj.material = orig;
    } else if (mode === 'clay') {
      obj.material = clayMat;
    } else if (mode === 'wireframe') {
      const wf = orig.clone();
      wf.wireframe = true;
      wf.transparent = false;
      wf.opacity = 1;
      obj.material = wf;
    } else if (mode === 'normal') {
      obj.material = normalMat;
    }
  });
}
