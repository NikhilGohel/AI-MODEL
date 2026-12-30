export type MaterialTextureType =
  | 'solid'
  | 'brushed_metal'
  | 'wood_grain'
  | 'leather'
  | 'ceramic'
  | 'fabric'
  | 'knurled_metal'
  | 'carbon'
  | 'matte_plastic'
  | 'glass'
  | 'stone';

export interface BlueprintMaterial {
  id: string;
  name: string;
  color: string; // Hex e.g. "#1E3A5F"
  roughness: number; // 0..1
  metalness: number; // 0..1
  clearcoat?: number; // 0..1
  clearcoatRoughness?: number; // 0..1
  transmission?: number; // 0..1
  ior?: number; // 1.0..2.4
  opacity?: number; // 0..1
  anisotropy?: number; // 0..1
  emissive?: string; // Hex
  emissiveIntensity?: number; // 0..3
  textureType: MaterialTextureType;
  bumpScale?: number; // 0..0.05
  textureScale?: number; // UV repeat scale
}

export type PartGeometryType =
  | 'box'
  | 'rounded_box'
  | 'cylinder'
  | 'sphere'
  | 'cone'
  | 'torus'
  | 'capsule'
  | 'lathe'
  | 'extrude'
  | 'tube'
  | 'ring';

export interface RadialRepeat {
  count: number;
  radius: number;
  axis?: 'x' | 'y' | 'z';
}

export interface BlueprintPart {
  id: string;
  name: string;
  group: string;
  type: PartGeometryType;
  materialId: string;
  position: [number, number, number];
  rotation: [number, number, number]; // degrees
  scale?: [number, number, number];
  // Geometry parameters (only the subset matching `type` is used)
  width?: number;
  height?: number;
  depth?: number;
  radius?: number;
  radiusTop?: number;
  radiusBottom?: number;
  innerRadius?: number;
  outerRadius?: number;
  tube?: number;
  length?: number;
  arc?: number; // radians
  phiStart?: number; // radians
  phiLength?: number; // radians
  thetaStart?: number; // radians
  thetaLength?: number; // radians
  radialSegments?: number;
  heightSegments?: number;
  bevelRadius?: number;
  bevelThickness?: number;
  bevelSize?: number;
  // Lathe: array of [radius, y] profile coordinates
  profile?: Array<[number, number]>;
  // Extrude: 2D polygon outline coordinates [x, y] and optional holes
  shape?: Array<[number, number]>;
  holes?: Array<Array<[number, number]>>;
  // Tube: 3D curve control points [x, y, z]
  path?: Array<[number, number, number]>;
  closed?: boolean;
  // Symmetry & instancing
  mirrorX?: boolean;
  repeatRadial?: RadialRepeat;
  // Exploded view offset vector
  explodeVector?: [number, number, number];
  // Shading hint
  flatShading?: boolean;
  hidden?: boolean;
}

export interface SceneBlueprint {
  id: string;
  name: string;
  category: string;
  description: string;
  dimensions: {
    width: number;
    height: number;
    depth: number;
    unit: 'cm' | 'mm' | 'm' | 'in';
  };
  symmetry: 'none' | 'bilateral_x' | 'radial';
  cameraPreset: {
    position: [number, number, number];
    target: [number, number, number];
    fov?: number;
  };
  materials: BlueprintMaterial[];
  parts: BlueprintPart[];
  reconstructionNotes: string[];
  sourcePreviewUrl?: string;
  sourceKind?: 'sample' | 'image' | 'video' | 'multi-image';
  createdAt: string;
}

export type ShadingMode = 'pbr' | 'clay' | 'wireframe' | 'normal';
export type BackdropMode = 'light' | 'dark';
export type CameraPresetName = 'hero' | 'front' | 'side' | 'back' | 'top';
export type DetailLevel = 'standard' | 'high' | 'ultra';

export interface MediaSourceItem {
  id: string;
  dataUrl: string; // Full base64 data URL (image/jpeg or image/png)
  mimeType: string;
  label: string;
  timestampSec?: number; // For extracted video frames
  selected: boolean;
  sourceType: 'image' | 'video-frame';
}

export interface MeshStats {
  partCount: number;
  meshCount: number;
  triangleCount: number;
  vertexCount: number;
  width: number;
  height: number;
  depth: number;
}
