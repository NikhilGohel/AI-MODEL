import express, { type Request, type Response } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Shared Gemini client initialized exclusively on the server
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const MODEL_NAME = 'gemini-helium';

const TEXTURE_TYPES = [
  'solid',
  'brushed_metal',
  'wood_grain',
  'leather',
  'ceramic',
  'fabric',
  'knurled_metal',
  'carbon',
  'matte_plastic',
  'glass',
  'stone',
] as const;

const PART_TYPES = [
  'box',
  'rounded_box',
  'cylinder',
  'sphere',
  'cone',
  'torus',
  'capsule',
  'lathe',
  'extrude',
  'tube',
  'ring',
] as const;

const BLUEPRINT_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string', description: 'Concise object name.' },
    category: { type: 'string', description: 'Object category (e.g. Industrial Design, Furniture, Electronics, Architecture, Character, Vehicle).' },
    description: { type: 'string', description: 'One-sentence physical description of the reconstructed object.' },
    dimensions: {
      type: 'object',
      properties: {
        width: { type: 'number' },
        height: { type: 'number' },
        depth: { type: 'number' },
        unit: { type: 'string', enum: ['cm', 'mm', 'm', 'in'] },
      },
      required: ['width', 'height', 'depth', 'unit'],
    },
    symmetry: { type: 'string', enum: ['none', 'bilateral_x', 'radial'] },
    cameraPreset: {
      type: 'object',
      properties: {
        position: { type: 'array', items: { type: 'number' } },
        target: { type: 'array', items: { type: 'number' } },
        fov: { type: 'number' },
      },
      required: ['position', 'target'],
    },
    materials: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          color: { type: 'string', description: 'Exact sampled hex color e.g. #1F4E8C' },
          roughness: { type: 'number', description: '0.0 (mirror) to 1.0 (matte)' },
          metalness: { type: 'number', description: '0.0 (dielectric) to 1.0 (bare metal)' },
          clearcoat: { type: 'number' },
          clearcoatRoughness: { type: 'number' },
          transmission: { type: 'number' },
          ior: { type: 'number' },
          opacity: { type: 'number' },
          anisotropy: { type: 'number' },
          emissive: { type: 'string' },
          emissiveIntensity: { type: 'number' },
          textureType: { type: 'string', enum: [...TEXTURE_TYPES] },
          bumpScale: { type: 'number' },
          textureScale: { type: 'number' },
        },
        required: ['id', 'name', 'color', 'roughness', 'metalness', 'textureType'],
      },
    },
    parts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          group: { type: 'string' },
          type: { type: 'string', enum: [...PART_TYPES] },
          materialId: { type: 'string' },
          position: { type: 'array', items: { type: 'number' }, description: '[x, y, z] center offset in scene units' },
          rotation: { type: 'array', items: { type: 'number' }, description: '[rx, ry, rz] Euler rotation in degrees' },
          scale: { type: 'array', items: { type: 'number' } },
          width: { type: 'number' },
          height: { type: 'number' },
          depth: { type: 'number' },
          radius: { type: 'number' },
          radiusTop: { type: 'number' },
          radiusBottom: { type: 'number' },
          innerRadius: { type: 'number' },
          outerRadius: { type: 'number' },
          tube: { type: 'number' },
          length: { type: 'number' },
          arc: { type: 'number' },
          phiStart: { type: 'number' },
          phiLength: { type: 'number' },
          thetaStart: { type: 'number' },
          thetaLength: { type: 'number' },
          radialSegments: { type: 'number' },
          heightSegments: { type: 'number' },
          bevelRadius: { type: 'number' },
          bevelThickness: { type: 'number' },
          bevelSize: { type: 'number' },
          profile: {
            type: 'array',
            items: { type: 'array', items: { type: 'number' } },
            description: 'For lathe: array of [radius, y] profile points from bottom to top.',
          },
          shape: {
            type: 'array',
            items: { type: 'array', items: { type: 'number' } },
            description: 'For extrude: closed 2D polygon outline [[x, y], ...].',
          },
          holes: {
            type: 'array',
            items: {
              type: 'array',
              items: { type: 'array', items: { type: 'number' } },
            },
          },
          path: {
            type: 'array',
            items: { type: 'array', items: { type: 'number' } },
            description: 'For tube: 3D Catmull-Rom control points [[x, y, z], ...].',
          },
          closed: { type: 'boolean' },
          mirrorX: { type: 'boolean' },
          repeatRadial: {
            type: 'object',
            properties: {
              count: { type: 'number' },
              radius: { type: 'number' },
              axis: { type: 'string', enum: ['x', 'y', 'z'] },
            },
            required: ['count', 'radius'],
          },
          explodeVector: { type: 'array', items: { type: 'number' } },
          flatShading: { type: 'boolean' },
        },
        required: ['id', 'name', 'group', 'type', 'materialId', 'position', 'rotation'],
      },
    },
    reconstructionNotes: {
      type: 'array',
      items: { type: 'string' },
      description: 'Short factual observations about reconstructed geometry, proportions, and materials.',
    },
  },
  required: ['name', 'category', 'description', 'dimensions', 'symmetry', 'cameraPreset', 'materials', 'parts', 'reconstructionNotes'],
};

const SYSTEM_INSTRUCTION = `You are a precision CAD and 3D reconstruction engineer. Given one or more photographs or extracted video keyframes of a real-world object, reconstruct an exact, watertight, high-detail procedural 3D model blueprint as JSON.

Engineering Rules:
1. Coordinate System & Scale: Right-handed Y-up (+Y up, +Z faces the viewer/front, +X is viewer's right). Normalize the object so its largest dimension is between 2.2 and 3.4 units. Seat the lowest point flush at y = 0. Center horizontally around x = 0, z = 0.
2. Exact Proportions & Alignment: Carefully measure silhouette ratios (height:width:depth) from all provided frames. Ensure every sub-part touches, nests into, or joins its parent cleanly—NO floating or accidentally detached parts.
3. Choose the Best Geometry Type for Each Part:
   - "lathe": Any rotationally symmetric shape (bottles, cups, pots, vases, lamp shades, knobs, lenses, wheels, stems, pedestals, bowls, collars). Provide 6-18 smooth [radius, y] points from bottom to top. Keep radius >= 0.002 to avoid zero normals. Set radialSegments to 8 for octagonal facets (with flatShading: true) or 32-64 for smooth curves.
   - "extrude": Custom 2D contoured silhouettes (handles, brackets, car bodies, camera top plates, fins, blades, armrests, wings, spouts, housings, pedals, logos). Provide 6-24 [x, y] points centered near [0,0], plus depth, bevelThickness, and bevelSize for realistic machined edges. Remember ExtrudeGeometry extends along +Z from 0 to depth (center it via position.z or rotations).
   - "tube": Continuous curved tubes, cables, straps, spouts, pipes, arched legs, chair frames, bicycle forks, handles. Provide 3-10 3D [x, y, z] control points and radius.
   - "rounded_box": Chamfered enclosures, cushions, blocks, tabletops, electronics housings, screens, seats. Specify width, height, depth, bevelRadius.
   - "cylinder" / "cone" / "sphere" / "torus" / "capsule" / "ring": Use accurately for shafts, buttons, lenses, bezels, gaskets, trim rings, bolts, finials, eyes, rivets, dials, and structural rods.
4. Symmetry & Pattern Accuracy:
   - Set mirrorX: true ONLY for paired bilateral parts positioned on one side (e.g., x > 0) so the renderer automatically mirrors them across X = 0. Never duplicate a part manually AND set mirrorX: true.
   - Use repeatRadial for circular arrays (gear teeth, spokes, bolts, vents, petals, studs).
5. Material Calibration:
   - Sample exact RGB/Hex colors visible in the images—do not oversaturate or wash out.
   - Set physically accurate roughness and metalness. Vary roughness by >= 0.2 between adjacent distinct materials (e.g., matte anodized aluminum vs brushed brass vs glossy lens glass vs matte phenolic rubber).
   - Pick the closest procedural textureType: brushed_metal, wood_grain, leather, ceramic, fabric, knurled_metal, carbon, matte_plastic, glass, stone, or solid.
   - For glass/optical elements, use transmission: 0.75-0.95, ior: 1.5-1.7, roughness: 0.04-0.12, metalness: 0.
6. Multi-Scale Decomposition: Build across 3 scales:
   - Primary silhouette (main body, hull, frame, chassis)
   - Secondary assemblies (legs, handle, spout, cushions, lens barrel, lid, screen, base)
   - Fine accent details (valves, buttons, screws, trim collars, dials, bezels, feet, seams, rivets)
7. Exploded View: Give every part a clean explodeVector [x, y, z] pointing radially/axially outward from the core so exploded inspection separates assemblies clearly without overlapping.
8. Camera Preset: Choose an appealing 3/4 hero camera position (distance roughly 4.5-6.5 units) looking at the object's vertical center [0, height*0.48, 0].`;

function stripDataUrl(input: string): { mimeType: string; data: string } | null {
  if (!input || typeof input !== 'string') return null;
  const match = input.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (match) {
    return { mimeType: match[1], data: match[2] };
  }
  return null;
}

function clamp(n: unknown, min: number, max: number, fallback: number): number {
  const num = typeof n === 'number' && Number.isFinite(n) ? n : fallback;
  return Math.max(min, Math.min(max, num));
}

function sanitizeVec3(v: unknown, fallback: [number, number, number]): [number, number, number] {
  if (!Array.isArray(v) || v.length < 3) return fallback;
  return [
    typeof v[0] === 'number' && Number.isFinite(v[0]) ? v[0] : fallback[0],
    typeof v[1] === 'number' && Number.isFinite(v[1]) ? v[1] : fallback[1],
    typeof v[2] === 'number' && Number.isFinite(v[2]) ? v[2] : fallback[2],
  ];
}

function sanitizeHex(hex: unknown, fallback = '#8892A0'): string {
  if (typeof hex !== 'string') return fallback;
  const cleaned = hex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) return cleaned;
  if (/^#[0-9a-fA-F]{3}$/.test(cleaned)) {
    return `#${cleaned[1]}${cleaned[1]}${cleaned[2]}${cleaned[2]}${cleaned[3]}${cleaned[3]}`;
  }
  return fallback;
}

function sanitizeBlueprint(raw: Record<string, unknown>, sourceKind?: string) {
  const rawMats = Array.isArray(raw.materials) ? raw.materials : [];
  const materials = rawMats.map((m: Record<string, unknown>, idx: number) => ({
    id: typeof m.id === 'string' && m.id.trim() ? m.id.trim() : `mat_${idx}`,
    name: typeof m.name === 'string' && m.name.trim() ? m.name.trim() : `Material ${idx + 1}`,
    color: sanitizeHex(m.color, '#7D8794'),
    roughness: clamp(m.roughness, 0.02, 1.0, 0.5),
    metalness: clamp(m.metalness, 0.0, 1.0, 0.0),
    clearcoat: m.clearcoat !== undefined ? clamp(m.clearcoat, 0, 1, 0) : undefined,
    clearcoatRoughness: m.clearcoatRoughness !== undefined ? clamp(m.clearcoatRoughness, 0.01, 1, 0.1) : undefined,
    transmission: m.transmission !== undefined ? clamp(m.transmission, 0, 1, 0) : undefined,
    ior: m.ior !== undefined ? clamp(m.ior, 1.0, 2.4, 1.5) : undefined,
    opacity: m.opacity !== undefined ? clamp(m.opacity, 0.05, 1, 1) : undefined,
    anisotropy: m.anisotropy !== undefined ? clamp(m.anisotropy, 0, 1, 0) : undefined,
    emissive: m.emissive ? sanitizeHex(m.emissive, '#000000') : undefined,
    emissiveIntensity: m.emissiveIntensity !== undefined ? clamp(m.emissiveIntensity, 0, 3, 0) : undefined,
    textureType: TEXTURE_TYPES.includes(m.textureType as typeof TEXTURE_TYPES[number])
      ? (m.textureType as typeof TEXTURE_TYPES[number])
      : 'solid',
    bumpScale: m.bumpScale !== undefined ? clamp(m.bumpScale, 0, 0.06, 0.008) : undefined,
    textureScale: m.textureScale !== undefined ? clamp(m.textureScale, 0.25, 12, 1) : undefined,
  }));

  if (materials.length === 0) {
    materials.push({
      id: 'default_mat',
      name: 'Studio Aluminum',
      color: '#9AA3B0',
      roughness: 0.35,
      metalness: 0.75,
      clearcoat: 0,
      clearcoatRoughness: 0.1,
      transmission: 0,
      ior: 1.5,
      opacity: 1,
      anisotropy: 0,
      emissive: undefined,
      emissiveIntensity: undefined,
      textureType: 'brushed_metal',
      bumpScale: 0.004,
      textureScale: 1,
    });
  }

  const matIds = new Set(materials.map((m) => m.id));
  const rawParts = Array.isArray(raw.parts) ? raw.parts : [];
  const parts = rawParts
    .map((p: Record<string, unknown>, idx: number) => {
      const type = PART_TYPES.includes(p.type as typeof PART_TYPES[number])
        ? (p.type as typeof PART_TYPES[number])
        : 'rounded_box';
      const materialId = typeof p.materialId === 'string' && matIds.has(p.materialId)
        ? p.materialId
        : materials[0].id;

      const part: Record<string, unknown> = {
        id: typeof p.id === 'string' && p.id.trim() ? p.id.trim() : `part_${idx}`,
        name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : `Part ${idx + 1}`,
        group: typeof p.group === 'string' && p.group.trim() ? p.group.trim() : 'Main Assembly',
        type,
        materialId,
        position: sanitizeVec3(p.position, [0, 0, 0]),
        rotation: sanitizeVec3(p.rotation, [0, 0, 0]),
        scale: p.scale ? sanitizeVec3(p.scale, [1, 1, 1]) : [1, 1, 1],
      };

      const numFields = [
        'width', 'height', 'depth', 'radius', 'radiusTop', 'radiusBottom',
        'innerRadius', 'outerRadius', 'tube', 'length', 'arc',
        'phiStart', 'phiLength', 'thetaStart', 'thetaLength',
        'radialSegments', 'heightSegments', 'bevelRadius', 'bevelThickness', 'bevelSize',
      ];
      for (const f of numFields) {
        if (typeof p[f] === 'number' && Number.isFinite(p[f] as number)) {
          part[f] = p[f];
        }
      }

      if (Array.isArray(p.profile)) {
        const cleanProfile = p.profile
          .filter((pt): pt is [number, number] => Array.isArray(pt) && pt.length >= 2 && Number.isFinite(pt[0]) && Number.isFinite(pt[1]))
          .map((pt) => [Math.max(0.002, Math.abs(pt[0])), pt[1]] as [number, number]);
        if (cleanProfile.length >= 2) part.profile = cleanProfile;
      }

      if (Array.isArray(p.shape)) {
        const cleanShape = p.shape
          .filter((pt): pt is [number, number] => Array.isArray(pt) && pt.length >= 2 && Number.isFinite(pt[0]) && Number.isFinite(pt[1]))
          .map((pt) => [pt[0], pt[1]] as [number, number]);
        if (cleanShape.length >= 3) part.shape = cleanShape;
      }

      if (Array.isArray(p.holes)) {
        const cleanHoles = p.holes
          .filter((h) => Array.isArray(h))
          .map((h) =>
            (h as unknown[])
              .filter((pt): pt is [number, number] => Array.isArray(pt) && pt.length >= 2 && Number.isFinite(pt[0]) && Number.isFinite(pt[1]))
              .map((pt) => [pt[0], pt[1]] as [number, number])
          )
          .filter((h) => h.length >= 3);
        if (cleanHoles.length > 0) part.holes = cleanHoles;
      }

      if (Array.isArray(p.path)) {
        const cleanPath = p.path
          .filter((pt): pt is [number, number, number] =>
            Array.isArray(pt) && pt.length >= 3 && Number.isFinite(pt[0]) && Number.isFinite(pt[1]) && Number.isFinite(pt[2])
          )
          .map((pt) => [pt[0], pt[1], pt[2]] as [number, number, number]);
        if (cleanPath.length >= 2) part.path = cleanPath;
      }

      if (typeof p.closed === 'boolean') part.closed = p.closed;
      if (typeof p.mirrorX === 'boolean') part.mirrorX = p.mirrorX;
      if (typeof p.flatShading === 'boolean') part.flatShading = p.flatShading;
      if (p.explodeVector) part.explodeVector = sanitizeVec3(p.explodeVector, [0, 0, 0]);
      if (p.repeatRadial && typeof p.repeatRadial === 'object') {
        const rr = p.repeatRadial as Record<string, unknown>;
        part.repeatRadial = {
          count: Math.round(clamp(rr.count, 2, 64, 8)),
          radius: clamp(rr.radius, 0.01, 5, 0.5),
          axis: rr.axis === 'x' || rr.axis === 'z' ? rr.axis : 'y',
        };
      }

      return part;
    })
    .filter((p) => {
      // Remove malformed complex parts that would produce empty geometries
      if (p.type === 'lathe' && !Array.isArray(p.profile)) return false;
      if (p.type === 'extrude' && !Array.isArray(p.shape)) return false;
      if (p.type === 'tube' && !Array.isArray(p.path)) return false;
      return true;
    });

  const dims = (raw.dimensions && typeof raw.dimensions === 'object')
    ? raw.dimensions as Record<string, unknown>
    : {};
  const cam = (raw.cameraPreset && typeof raw.cameraPreset === 'object')
    ? raw.cameraPreset as Record<string, unknown>
    : {};
  const validUnits = ['cm', 'mm', 'm', 'in'];
  const unit = validUnits.includes(dims.unit as string) ? dims.unit : 'cm';

  return {
    id: `model_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'Reconstructed Object',
    category: typeof raw.category === 'string' && raw.category.trim() ? raw.category.trim() : '3D Reconstruction',
    description: typeof raw.description === 'string' && raw.description.trim()
      ? raw.description.trim()
      : 'Parametric 3D model reconstructed from visual reference input.',
    dimensions: {
      width: clamp(dims.width, 0.1, 10000, 18),
      height: clamp(dims.height, 0.1, 10000, 22),
      depth: clamp(dims.depth, 0.1, 10000, 18),
      unit,
    },
    symmetry: raw.symmetry === 'bilateral_x' || raw.symmetry === 'radial' ? raw.symmetry : 'none',
    cameraPreset: {
      position: sanitizeVec3(cam.position, [3.8, 2.5, 4.4]),
      target: sanitizeVec3(cam.target, [0, 1.0, 0]),
      fov: clamp(cam.fov, 24, 65, 36),
    },
    materials,
    parts,
    reconstructionNotes: Array.isArray(raw.reconstructionNotes)
      ? raw.reconstructionNotes.filter((n): n is string => typeof n === 'string' && n.trim().length > 0).slice(0, 6)
      : [],
    sourceKind: sourceKind || 'image',
    createdAt: new Date().toISOString(),
  };
}

function parseModelJson(text: string | undefined): Record<string, unknown> {
  if (!text || !text.trim()) {
    throw new Error('Model returned an empty reconstruction response.');
  }
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    const fenced = trimmed.match(/```json\s*([\s\S]*?)\s*```/i) || trimmed.match(/(\{[\s\S]*\})/);
    if (fenced) {
      return JSON.parse(fenced[1]) as Record<string, unknown>;
    }
    throw new Error('Could not parse structured 3D geometry data from model response.');
  }
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const e = err as { status?: number; code?: number; message?: string };
  const msg = e?.message || 'Unexpected reconstruction error.';
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || e?.status === 403) {
    return { status: 403, message: 'API key is invalid or missing permissions. Check Settings > Secrets.' };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || e?.status === 429) {
    return { status: 429, message: 'API rate limit reached. Wait a moment and try again.' };
  }
  if (e?.status && e.status >= 400 && e.status < 600) {
    return { status: e.status, message: msg };
  }
  return { status: 500, message: msg };
}

async function runWithRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const status = (err as { status?: number })?.status;
      if (status && status >= 400 && status < 500 && status !== 429) {
        throw err;
      }
      if (i < retries) {
        await new Promise((resolve) => setTimeout(resolve, 600 * (i + 1)));
      }
    }
  }
  throw lastErr;
}

const app = express();
app.use(express.json({ limit: '45mb' }));

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// Primary 3D Reconstruction endpoint
app.post('/api/reconstruct', async (req: Request, res: Response) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({ error: 'Server GEMINI_API_KEY is not configured. Check Settings > Secrets.' });
    return;
  }

  try {
    const body = req.body as {
      images?: Array<{ dataUrl: string; label?: string; timestampSec?: number }>;
      hint?: string;
      detailLevel?: 'standard' | 'high' | 'ultra';
      sourceKind?: 'image' | 'video' | 'multi-image';
      scaleHint?: string;
    };

    const rawImages = Array.isArray(body.images) ? body.images.slice(0, 8) : [];
    if (rawImages.length === 0) {
      res.status(400).json({ error: 'Please provide at least one image or extracted video frame.' });
      return;
    }

    const contentBlocks: Array<
      | { type: 'image'; mime_type: string; data: string }
      | { type: 'text'; text: string }
    > = [];

    const frameLabels: string[] = [];
    for (let i = 0; i < rawImages.length; i++) {
      const parsed = stripDataUrl(rawImages[i].dataUrl);
      if (!parsed) continue;
      contentBlocks.push({
        type: 'image',
        mime_type: parsed.mimeType,
        data: parsed.data,
      });
      const label = rawImages[i].timestampSec !== undefined
        ? `Frame ${i + 1} (${rawImages[i].timestampSec?.toFixed(1)}s)`
        : (rawImages[i].label || `View ${i + 1}`);
      frameLabels.push(label);
    }

    if (contentBlocks.length === 0) {
      res.status(400).json({ error: 'No valid encoded image data found in request.' });
      return;
    }

    const detailLevel = body.detailLevel === 'standard' || body.detailLevel === 'ultra' ? body.detailLevel : 'high';
    const targetParts =
      detailLevel === 'standard' ? '14 to 20'
        : detailLevel === 'ultra' ? '26 to 42'
          : '18 to 30';

    const viewContext = body.sourceKind === 'video'
      ? `These ${contentBlocks.length} images are sequential keyframes extracted from a video (${frameLabels.join(', ')}). Cross-reference camera parallax across frames to infer true 3D depth, hidden back/side profiles, and exact thickness.`
      : contentBlocks.length > 1
        ? `These ${contentBlocks.length} images show multiple views (${frameLabels.join(', ')}). Cross-reference them to match exact proportions, symmetry, and surface materials.`
        : 'This single reference image shows the target object. Infer complete, plausible 3D rear and side geometry consistent with industrial design symmetry and the visible silhouette.';

    const promptText = [
      viewContext,
      body.hint?.trim() ? `User description: ${body.hint.trim()}` : '',
      body.scaleHint?.trim() ? `Estimated real-world scale: ${body.scaleHint.trim()}` : '',
      `Detail target: Build ${targetParts} well-crafted hierarchical 3D parts using lathe, extrude (with bevels), tube, rounded_box, cylinder, sphere, torus, capsule, and ring geometries as physically appropriate.`,
      'Return a strictly valid JSON object matching the required schema.',
    ].filter(Boolean).join('\n\n');

    contentBlocks.push({ type: 'text', text: promptText });

    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: SYSTEM_INSTRUCTION,
        input: contentBlocks,
        generation_config: {
          thinking_level: detailLevel === 'standard' ? 'medium' : 'high',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: BLUEPRINT_SCHEMA,
        },
        store: false,
      })
    );

    const parsedJson = parseModelJson(interaction.output_text);
    const blueprint = sanitizeBlueprint(parsedJson, body.sourceKind);

    if (blueprint.parts.length === 0) {
      res.status(502).json({ error: 'Reconstruction produced no valid geometry parts. Try a clearer image angle.' });
      return;
    }

    res.json({ blueprint });
  } catch (err) {
    console.error('Reconstruction error:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// Iterative natural-language refinement endpoint
app.post('/api/refine', async (req: Request, res: Response) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({ error: 'Server GEMINI_API_KEY is not configured. Check Settings > Secrets.' });
    return;
  }

  try {
    const body = req.body as {
      blueprint?: Record<string, unknown>;
      instruction?: string;
      referenceImages?: Array<{ dataUrl: string }>;
    };

    if (!body.blueprint || !body.instruction?.trim()) {
      res.status(400).json({ error: 'Current model blueprint and refinement instruction are required.' });
      return;
    }

    const contentBlocks: Array<
      | { type: 'image'; mime_type: string; data: string }
      | { type: 'text'; text: string }
    > = [];

    if (Array.isArray(body.referenceImages)) {
      for (const img of body.referenceImages.slice(0, 4)) {
        const parsed = stripDataUrl(img.dataUrl);
        if (parsed) {
          contentBlocks.push({
            type: 'image',
            mime_type: parsed.mimeType,
            data: parsed.data,
          });
        }
      }
    }

    const compactBlueprint = JSON.stringify(body.blueprint);
    contentBlocks.push({
      type: 'text',
      text: `Here is the current 3D model blueprint JSON:\n${compactBlueprint}\n\nUser refinement request: "${body.instruction.trim()}"\n\nApply the requested geometric, material, proportion, color, or detail modifications while keeping all untouched parts accurate and cleanly joined. Output the complete updated blueprint JSON.`,
    });

    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: SYSTEM_INSTRUCTION,
        input: contentBlocks,
        generation_config: {
          thinking_level: 'medium',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: BLUEPRINT_SCHEMA,
        },
        store: false,
      })
    );

    const parsedJson = parseModelJson(interaction.output_text);
    const updated = sanitizeBlueprint(
      parsedJson,
      typeof body.blueprint.sourceKind === 'string' ? body.blueprint.sourceKind : 'image'
    );

    res.json({ blueprint: updated });
  } catch (err) {
    console.error('Refine error:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// Serve static assets / Vite middleware
async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FormLift server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
