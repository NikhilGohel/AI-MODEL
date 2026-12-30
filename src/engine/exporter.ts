import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';
import type { SceneBlueprint } from '../types/blueprint';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'formlift-model';
}

export async function exportGLB(root: THREE.Object3D, name: string): Promise<void> {
  const exporter = new GLTFExporter();
  return new Promise((resolve, reject) => {
    exporter.parse(
      root,
      (result) => {
        if (result instanceof ArrayBuffer) {
          triggerDownload(new Blob([result], { type: 'model/gltf-binary' }), `${slugify(name)}.glb`);
          resolve();
        } else {
          const json = JSON.stringify(result, null, 2);
          triggerDownload(new Blob([json], { type: 'model/gltf+json' }), `${slugify(name)}.gltf`);
          resolve();
        }
      },
      (error) => reject(error),
      { binary: true }
    );
  });
}

export async function exportGLTF(root: THREE.Object3D, name: string): Promise<void> {
  const exporter = new GLTFExporter();
  return new Promise((resolve, reject) => {
    exporter.parse(
      root,
      (result) => {
        const json = JSON.stringify(result, null, 2);
        triggerDownload(new Blob([json], { type: 'model/gltf+json' }), `${slugify(name)}.gltf`);
        resolve();
      },
      (error) => reject(error),
      { binary: false }
    );
  });
}

export function exportOBJ(root: THREE.Object3D, name: string): void {
  const exporter = new OBJExporter();
  const objText = exporter.parse(root);
  triggerDownload(new Blob([objText], { type: 'text/plain;charset=utf-8' }), `${slugify(name)}.obj`);
}

export function exportSTL(root: THREE.Object3D, name: string): void {
  const exporter = new STLExporter();
  const stlBuffer = exporter.parse(root, { binary: true });
  triggerDownload(new Blob([stlBuffer], { type: 'application/octet-stream' }), `${slugify(name)}.stl`);
}

export function exportBlueprintJSON(blueprint: SceneBlueprint): void {
  const json = JSON.stringify(blueprint, null, 2);
  triggerDownload(new Blob([json], { type: 'application/json' }), `${slugify(blueprint.name)}-blueprint.json`);
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
