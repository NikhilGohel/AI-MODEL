import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import type {
  BackdropMode,
  CameraPresetName,
  MeshStats,
  SceneBlueprint,
  ShadingMode,
} from '../types/blueprint';
import { applyShadingMode, buildModelFromBlueprint, type BuiltModelResult } from '../engine/buildModel';

export interface Viewport3DHandle {
  captureSnapshot: (mimeType?: string) => string | null;
  getModelRoot: () => THREE.Group | null;
  setCameraPreset: (preset: CameraPresetName) => void;
  resetView: () => void;
}

interface Viewport3DProps {
  blueprint: SceneBlueprint;
  shadingMode: ShadingMode;
  backdropMode: BackdropMode;
  showGrid: boolean;
  autoRotate: boolean;
  explodeAmount: number;
  selectedPartId: string | null;
  onSelectPart: (partId: string | null) => void;
  onStatsChange: (stats: MeshStats) => void;
}

// Reusable scratch math objects (zero GC in render loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.04, size / 2, size / 2, size * 0.48);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.34)');
  grad.addColorStop(0.45, 'rgba(15, 23, 42, 0.14)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const Viewport3D = forwardRef<Viewport3DHandle, Viewport3DProps>(
  (
    {
      blueprint,
      shadingMode,
      backdropMode,
      showGrid,
      autoRotate,
      explodeAmount,
      selectedPartId,
      onSelectPart,
      onStatsChange,
    },
    ref
  ) => {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const contextLostRef = useRef<HTMLDivElement | null>(null);

    const stateRef = useRef({
      blueprint,
      shadingMode,
      backdropMode,
      showGrid,
      autoRotate,
      explodeAmount,
      selectedPartId,
    });
    stateRef.current = {
      blueprint,
      shadingMode,
      backdropMode,
      showGrid,
      autoRotate,
      explodeAmount,
      selectedPartId,
    };

    const callbacksRef = useRef({ onSelectPart, onStatsChange });
    callbacksRef.current = { onSelectPart, onStatsChange };

    const engineRef = useRef<{
      scene: THREE.Scene;
      camera: THREE.PerspectiveCamera;
      renderer: THREE.WebGLRenderer;
      controls: OrbitControls;
      modelHolder: THREE.Group;
      gridHelper: THREE.GridHelper;
      shadowPlane: THREE.Mesh;
      keyLight: THREE.DirectionalLight;
      hemiLight: THREE.HemisphereLight;
      rimLight: THREE.DirectionalLight;
      clayMat: THREE.MeshStandardMaterial;
      normalMat: THREE.MeshNormalMaterial;
      selectionBox: THREE.BoxHelper;
      currentModel: BuiltModelResult | null;
      isSoftwareGl: boolean;
      maxAnisotropy: number;
      currentExplode: number;
      targetExplode: number;
      camGoalPos: THREE.Vector3 | null;
      camGoalTarget: THREE.Vector3 | null;
      requestRender: () => void;
    } | null>(null);

    // Expose imperative methods for Snapshot & Export & Camera Presets
    useImperativeHandle(ref, () => ({
      captureSnapshot: (mimeType = 'image/png') => {
        const eng = engineRef.current;
        if (!eng) return null;
        eng.selectionBox.visible = false;
        eng.renderer.render(eng.scene, eng.camera);
        const url = eng.renderer.domElement.toDataURL(mimeType, 0.94);
        if (stateRef.current.selectedPartId) {
          eng.selectionBox.visible = true;
          eng.requestRender();
        }
        return url;
      },
      getModelRoot: () => engineRef.current?.currentModel?.root ?? null,
      setCameraPreset: (preset: CameraPresetName) => {
        const eng = engineRef.current;
        if (!eng || !eng.currentModel) return;
        const { stats } = eng.currentModel;
        const centerY = Math.max(0.4, stats.height * 0.48);
        const maxSpan = Math.max(stats.width, stats.height, stats.depth, 1.4);
        const dist = maxSpan * 2.15;
        const target = new THREE.Vector3(0, centerY, 0);
        const pos = new THREE.Vector3();

        if (preset === 'hero') {
          const bp = stateRef.current.blueprint.cameraPreset;
          pos.set(...bp.position);
          target.set(...bp.target);
        } else if (preset === 'front') {
          pos.set(0, centerY, dist);
        } else if (preset === 'back') {
          pos.set(0, centerY, -dist);
        } else if (preset === 'side') {
          pos.set(dist, centerY, 0.001);
        } else if (preset === 'top') {
          pos.set(0, dist * 1.15, 0.25);
        }

        eng.camGoalPos = pos;
        eng.camGoalTarget = target;
        eng.requestRender();
      },
      resetView: () => {
        const eng = engineRef.current;
        if (!eng) return;
        const bp = stateRef.current.blueprint.cameraPreset;
        eng.camGoalPos = new THREE.Vector3(...bp.position);
        eng.camGoalTarget = new THREE.Vector3(...bp.target);
        eng.requestRender();
      },
    }));

    // Mount WebGL scene once
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareGl();
      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setSize(container.clientWidth || 800, container.clientHeight || 600);
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      container.appendChild(renderer.domElement);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        if (contextLostRef.current) contextLostRef.current.style.display = 'flex';
      };
      const handleContextRestored = () => {
        if (contextLostRef.current) contextLostRef.current.style.display = 'none';
        requestRender();
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

      const maxAnisotropy = renderer.capabilities.getMaxAnisotropy?.() ?? 4;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#EAECEF');
      scene.fog = new THREE.Fog('#EAECEF', 16, 38);

      // Zero-dependency procedural studio environment reflections
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmremGenerator.dispose();

      // Perspective camera
      const camera = new THREE.PerspectiveCamera(
        34,
        (container.clientWidth || 800) / Math.max(1, container.clientHeight || 600),
        0.05,
        100
      );
      camera.position.set(2.8, 2.15, 4.4);

      // OrbitControls
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.07;
      controls.minDistance = 0.9;
      controls.maxDistance = 18;
      controls.maxPolarAngle = Math.PI * 0.505;
      controls.target.set(0, 1.0, 0);
      controls.autoRotateSpeed = 1.6;
      controls.update();

      // Studio 3-point lighting rig + optional RectAreaLight softboxes on GPU
      const hemiLight = new THREE.HemisphereLight(0xeef4ff, 0x9aa0aa, 0.85);
      hemiLight.position.set(0, 12, 0);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfff6eb, 2.15);
      keyLight.position.set(5.5, 8.5, 6.2);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 26;
      keyLight.shadow.camera.left = -4.5;
      keyLight.shadow.camera.right = 4.5;
      keyLight.shadow.camera.top = 4.5;
      keyLight.shadow.camera.bottom = -4.5;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.025;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0xdbeafe, 1.15);
      rimLight.position.set(-5.0, 4.5, -5.8);
      scene.add(rimLight);

      if (!isSoftwareGl) {
        RectAreaLightUniformsLib.init();
        const softboxLeft = new THREE.RectAreaLight(0xffffff, 2.4, 5, 4);
        softboxLeft.position.set(-4.5, 4.2, 2.5);
        softboxLeft.lookAt(0, 1.0, 0);
        scene.add(softboxLeft);
      }

      // Grounding grid & radial soft contact shadow plane
      const gridHelper = new THREE.GridHelper(16, 32, 0xbec5d0, 0xd8dde5);
      gridHelper.position.y = -0.002;
      gridHelper.visible = stateRef.current.showGrid;
      scene.add(gridHelper);

      const shadowTex = createContactShadowTexture();
      const shadowPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(6.5, 6.5),
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.72,
        })
      );
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.y = 0.001;
      scene.add(shadowPlane);

      // Shared inspection materials
      const clayMat = new THREE.MeshStandardMaterial({
        color: 0xd8dadf,
        roughness: 0.78,
        metalness: 0.04,
      });
      const normalMat = new THREE.MeshNormalMaterial({ flatShading: false });

      const modelHolder = new THREE.Group();
      scene.add(modelHolder);

      const selectionBox = new THREE.BoxHelper(new THREE.Object3D(), 0x1d4ed8);
      selectionBox.visible = false;
      scene.add(selectionBox);

      // Paced render-on-demand scheduler (with software WebGL fenceSync pacing)
      let frameId = 0;
      let disposed = false;
      let renderBusy = false;
      let renderDirty = false;
      let lastTime = performance.now();

      function afterDraw(cb: () => void) {
        if (disposed) return;
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl || typeof gl.fenceSync !== 'function') {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 6);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 6);
      }

      const engine = {
        scene,
        camera,
        renderer,
        controls,
        modelHolder,
        gridHelper,
        shadowPlane,
        keyLight,
        hemiLight,
        rimLight,
        clayMat,
        normalMat,
        selectionBox,
        currentModel: null as BuiltModelResult | null,
        isSoftwareGl,
        maxAnisotropy,
        currentExplode: 0,
        targetExplode: 0,
        camGoalPos: null as THREE.Vector3 | null,
        camGoalTarget: null as THREE.Vector3 | null,
        requestRender,
      };
      engineRef.current = engine;

      function updateExplodePositions(dt: number): boolean {
        const diff = Math.abs(engine.currentExplode - engine.targetExplode);
        if (diff < 0.001) {
          engine.currentExplode = engine.targetExplode;
          return false;
        }
        engine.currentExplode = isSoftwareGl
          ? engine.targetExplode
          : THREE.MathUtils.damp(engine.currentExplode, engine.targetExplode, 9, dt);

        if (engine.currentModel) {
          engine.currentModel.root.traverse((obj) => {
            if (obj instanceof THREE.Mesh && obj.userData.basePosition && obj.userData.explodeOffset) {
              _vec3A.copy(obj.userData.basePosition);
              _vec3B.copy(obj.userData.explodeOffset).multiplyScalar(engine.currentExplode);
              obj.position.copy(_vec3A).add(_vec3B);
            }
          });
        }
        if (engine.selectionBox.visible) {
          engine.selectionBox.update();
        }
        return !isSoftwareGl && Math.abs(engine.currentExplode - engine.targetExplode) >= 0.001;
      }

      function updateCameraTransition(dt: number): boolean {
        if (!engine.camGoalPos || !engine.camGoalTarget) return false;
        if (isSoftwareGl) {
          camera.position.copy(engine.camGoalPos);
          controls.target.copy(engine.camGoalTarget);
          engine.camGoalPos = null;
          engine.camGoalTarget = null;
          return false;
        }
        camera.position.x = THREE.MathUtils.damp(camera.position.x, engine.camGoalPos.x, 7.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, engine.camGoalPos.y, 7.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, engine.camGoalPos.z, 7.5, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, engine.camGoalTarget.x, 7.5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, engine.camGoalTarget.y, 7.5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, engine.camGoalTarget.z, 7.5, dt);

        const donePos = camera.position.distanceTo(engine.camGoalPos) < 0.015;
        const doneTgt = controls.target.distanceTo(engine.camGoalTarget) < 0.015;
        if (donePos && doneTgt) {
          camera.position.copy(engine.camGoalPos);
          controls.target.copy(engine.camGoalTarget);
          engine.camGoalPos = null;
          engine.camGoalTarget = null;
          return false;
        }
        return true;
      }

      function requestRender() {
        if (disposed) return;
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = requestAnimationFrame(() => {
          if (disposed) return;
          const now = performance.now();
          const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
          lastTime = now;
          renderDirty = false;

          const movingCam = updateCameraTransition(dt);
          const movingExplode = updateExplodePositions(dt);
          const controlsChanged = controls.update();
          const shouldContinue = movingCam || movingExplode || (controls.autoRotate && !isSoftwareGl) || (controlsChanged && !isSoftwareGl);

          renderer.render(scene, camera);

          const done = () => {
            renderBusy = false;
            if (disposed) return;
            if (renderDirty || shouldContinue) {
              requestRender();
            }
          };
          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      }

      controls.addEventListener('change', requestRender);
      controls.addEventListener('start', () => {
        engine.camGoalPos = null;
        engine.camGoalTarget = null;
      });

      // Click raycasting on dedicated picking layer 1 (distinguish drag from click)
      const raycaster = new THREE.Raycaster();
      raycaster.layers.set(1);
      const pointer = new THREE.Vector2();
      let downX = 0;
      let downY = 0;

      const onPointerDown = (e: PointerEvent) => {
        downX = e.clientX;
        downY = e.clientY;
      };
      const onPointerUp = (e: PointerEvent) => {
        if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
        if (!engine.currentModel) return;
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(engine.currentModel.root.children, true);
        if (hits.length > 0) {
          const pid = hits[0].object.userData?.partId as string | undefined;
          callbacksRef.current.onSelectPart(pid ?? null);
        } else {
          callbacksRef.current.onSelectPart(null);
        }
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      // Resize observer for full container responsiveness
      const resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        const w = Math.max(100, entry.contentRect.width);
        const h = Math.max(100, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        requestRender();
      });
      resizeObserver.observe(container);

      // Pre-compile shaders on GPU
      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      requestRender();

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        resizeObserver.disconnect();
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
        controls.dispose();
        if (engine.currentModel) engine.currentModel.dispose();
        envTex.dispose();
        shadowTex.dispose();
        clayMat.dispose();
        normalMat.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
        engineRef.current = null;
      };
    }, []);

    // Rebuild 3D model when blueprint changes
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;

      const prevId = eng.currentModel?.root.userData?.blueprintId;
      const isNewModel = prevId !== blueprint.id;

      if (eng.currentModel) {
        eng.modelHolder.remove(eng.currentModel.root);
        eng.currentModel.dispose();
        eng.currentModel = null;
      }

      const built = buildModelFromBlueprint(blueprint, {
        isSoftwareGl: eng.isSoftwareGl,
        maxAnisotropy: eng.maxAnisotropy,
      });
      built.root.userData.blueprintId = blueprint.id;
      eng.modelHolder.add(built.root);
      eng.currentModel = built;

      // Scale soft contact shadow plane to fit object footprint
      const footprint = Math.max(built.stats.width, built.stats.depth, 1.2) * 1.95;
      eng.shadowPlane.scale.set(footprint / 6.5, footprint / 6.5, 1);

      // Re-apply shading mode & explode offset immediately
      const curShading = stateRef.current.shadingMode;
      const curExplode = stateRef.current.explodeAmount;
      applyShadingMode(built.root, curShading, eng.clayMat, eng.normalMat);
      eng.currentExplode = curExplode;
      eng.targetExplode = curExplode;
      if (curExplode > 0.001) {
        built.root.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.userData.basePosition && obj.userData.explodeOffset) {
            _vec3A.copy(obj.userData.basePosition);
            _vec3B.copy(obj.userData.explodeOffset).multiplyScalar(curExplode);
            obj.position.copy(_vec3A).add(_vec3B);
          }
        });
      }

      // Focus camera nicely when loading a new blueprint
      if (isNewModel) {
        const bpCam = blueprint.cameraPreset;
        eng.camera.fov = bpCam.fov ?? 34;
        eng.camera.updateProjectionMatrix();
        eng.camera.position.set(...bpCam.position);
        eng.controls.target.set(...bpCam.target);
        eng.controls.update();
        eng.camGoalPos = null;
        eng.camGoalTarget = null;
      }

      callbacksRef.current.onStatsChange(built.stats);
      eng.requestRender();
    }, [blueprint]);

    // Update shading mode independently
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng || !eng.currentModel) return;
      applyShadingMode(eng.currentModel.root, shadingMode, eng.clayMat, eng.normalMat);
      eng.requestRender();
    }, [shadingMode]);

    // Update exploded amount smoothly
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.targetExplode = explodeAmount;
      eng.requestRender();
    }, [explodeAmount]);

    // Update backdrop light/dark theme
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      const isDark = backdropMode === 'dark';
      const bg = new THREE.Color(isDark ? '#15181F' : '#EAECEF');
      eng.scene.background = bg;
      eng.scene.fog = new THREE.Fog(isDark ? '#15181F' : '#EAECEF', 16, 38);
      eng.hemiLight.intensity = isDark ? 0.65 : 0.88;
      eng.keyLight.intensity = isDark ? 2.45 : 2.15;
      eng.rimLight.intensity = isDark ? 1.5 : 1.15;

      const mat = eng.gridHelper.material;
      if (Array.isArray(mat)) {
        (mat[0] as THREE.LineBasicMaterial).color.set(isDark ? '#323846' : '#B8C0CC');
        (mat[1] as THREE.LineBasicMaterial).color.set(isDark ? '#232833' : '#D5DBE3');
      }
      const shadowMat = eng.shadowPlane.material as THREE.MeshBasicMaterial;
      shadowMat.opacity = isDark ? 0.92 : 0.68;

      eng.requestRender();
    }, [backdropMode]);

    // Update grid visibility
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.gridHelper.visible = showGrid;
      eng.requestRender();
    }, [showGrid]);

    // Update turntable auto-rotate
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.controls.autoRotate = autoRotate && !eng.isSoftwareGl;
      if (autoRotate && !eng.isSoftwareGl) {
        eng.requestRender();
      }
    }, [autoRotate]);

    // Highlight selected part with subtle crisp wireframe BoxHelper
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng || !eng.currentModel) return;
      if (!selectedPartId) {
        eng.selectionBox.visible = false;
        eng.requestRender();
        return;
      }
      const instances = eng.currentModel.partGroups.get(selectedPartId);
      if (instances && instances.length > 0) {
        eng.selectionBox.setFromObject(instances[0]);
        eng.selectionBox.visible = true;
      } else {
        eng.selectionBox.visible = false;
      }
      eng.requestRender();
    }, [selectedPartId, blueprint]);

    return (
      <div className="relative h-full w-full overflow-hidden">
        <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
        <div
          ref={contextLostRef}
          style={{ display: 'none' }}
          className="absolute inset-0 z-20 flex-col items-center justify-center bg-[#EAECEF] text-center p-6"
        >
          <p className="text-base font-semibold text-[#111827]">3D context paused</p>
          <p className="mt-1 text-sm text-[#4B5563]">
            The browser reclaimed graphics memory. Refresh the viewport to restore rendering.
          </p>
        </div>
      </div>
    );
  }
);

Viewport3D.displayName = 'Viewport3D';
