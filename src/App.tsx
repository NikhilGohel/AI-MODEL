import { useCallback, useEffect, useRef, useState } from 'react';
import { SAMPLE_MODELS } from './data/samples';
import { Viewport3D, type Viewport3DHandle } from './components/Viewport3D';
import { SourcePanel } from './components/SourcePanel';
import { InspectorPanel, type InspectorTab } from './components/InspectorPanel';
import { BottomDock } from './components/BottomDock';
import { CompareOverlay } from './components/CompareOverlay';
import {
  downloadDataUrl,
  exportBlueprintJSON,
  exportGLB,
  exportGLTF,
  exportOBJ,
  exportSTL,
} from './engine/exporter';
import {
  extractVideoKeyframes,
  readImageFileAsMedia,
  urlToDataUrl,
} from './utils/videoFrames';
import type {
  BackdropMode,
  BlueprintMaterial,
  CameraPresetName,
  DetailLevel,
  MediaSourceItem,
  MeshStats,
  SceneBlueprint,
  ShadingMode,
} from './types/blueprint';

const STORAGE_KEY = 'formlift_recent_models_v1';

function loadSavedModels(): SceneBlueprint[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 12) : [];
  } catch {
    return [];
  }
}

function persistSavedModels(models: SceneBlueprint[]) {
  try {
    // Store compactly; trim preview data URL if storage quota is tight
    localStorage.setItem(STORAGE_KEY, JSON.stringify(models.slice(0, 10)));
  } catch {
    try {
      const stripped = models.slice(0, 6).map((m) => ({
        ...m,
        sourcePreviewUrl:
          m.sourcePreviewUrl && m.sourcePreviewUrl.startsWith('data:')
            ? undefined
            : m.sourcePreviewUrl,
      }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stripped));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }
}

export default function App() {
  const viewportRef = useRef<Viewport3DHandle | null>(null);

  // Active 3D Blueprint & Saved Library
  const [activeModel, setActiveModel] = useState<SceneBlueprint>(SAMPLE_MODELS[0]);
  const [savedModels, setSavedModels] = useState<SceneBlueprint[]>(() => loadSavedModels());
  const [meshStats, setMeshStats] = useState<MeshStats>({
    partCount: SAMPLE_MODELS[0].parts.length,
    meshCount: SAMPLE_MODELS[0].parts.length,
    triangleCount: 0,
    vertexCount: 0,
    width: 1.5,
    height: 2.3,
    depth: 1.2,
  });

  // Panels & Overlays (default closed so center 3D viewport is 100% unobstructed at launch)
  const [sourceOpen, setSourceOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('hierarchy');
  const [compareOpen, setCompareOpen] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);

  // Viewport Settings
  const [shadingMode, setShadingMode] = useState<ShadingMode>('pbr');
  const [backdropMode, setBackdropMode] = useState<BackdropMode>('light');
  const [showGrid, setShowGrid] = useState(true);
  const [autoRotate, setAutoRotate] = useState(false);
  const [explodeAmount, setExplodeAmount] = useState(0);
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);

  // Media Staging & Reconstruction State
  const [mediaItems, setMediaItems] = useState<MediaSourceItem[]>([]);
  const [videoFrameCount, setVideoFrameCount] = useState(6);
  const [extractingFrames, setExtractingFrames] = useState(false);
  const [extractProgress, setExtractProgress] = useState(0);
  const [objectHint, setObjectHint] = useState('');
  const [scaleHint, setScaleHint] = useState('');
  const [detailLevel, setDetailLevel] = useState<DetailLevel>('high');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationStage, setGenerationStage] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Iterative Refine State
  const [refineInstruction, setRefineInstruction] = useState('');
  const [isRefining, setIsRefining] = useState(false);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (isTyping) return;

      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'Escape') {
        if (selectedPartId) {
          setSelectedPartId(null);
        } else if (compareOpen) {
          setCompareOpen(false);
        } else if (sourceOpen) {
          setSourceOpen(false);
        } else if (inspectorOpen) {
          setInspectorOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedPartId, compareOpen, sourceOpen, inspectorOpen]);

  const handleSelectPart = useCallback((partId: string | null) => {
    setSelectedPartId(partId);
    if (partId) {
      setInspectorTab('hierarchy');
      setInspectorOpen(true);
    }
  }, []);

  const handleFilesSelected = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      setErrorMessage(null);
      const imageFiles = files.filter((f) => f.type.startsWith('image/'));
      const videoFiles = files.filter((f) => f.type.startsWith('video/'));

      if (imageFiles.length === 0 && videoFiles.length === 0) {
        setErrorMessage('Please upload PNG/JPG/WebP images or MP4/WebM/MOV video files.');
        return;
      }

      if (videoFiles.length > 0) {
        const video = videoFiles[0];
        setExtractingFrames(true);
        setExtractProgress(0);
        try {
          const frames = await extractVideoKeyframes(video, videoFrameCount, setExtractProgress);
          setMediaItems((prev) => [...prev.slice(0, 2), ...frames].slice(0, 8));
        } catch (err) {
          setErrorMessage(
            err instanceof Error ? err.message : 'Failed to extract frames from video.'
          );
        } finally {
          setExtractingFrames(false);
        }
      }

      if (imageFiles.length > 0) {
        try {
          const newItems: MediaSourceItem[] = [];
          for (const f of imageFiles.slice(0, 6)) {
            const item = await readImageFileAsMedia(f);
            newItems.push(item);
          }
          setMediaItems((prev) => [...prev, ...newItems].slice(0, 8));
        } catch (err) {
          setErrorMessage(
            err instanceof Error ? err.message : 'Could not read one or more image files.'
          );
        }
      }
    },
    [videoFrameCount]
  );

  const runReconstruction = useCallback(
    async (
      imagesToSend: Array<{ dataUrl: string; label?: string; timestampSec?: number }>,
      sourceKind: 'image' | 'video' | 'multi-image',
      hintOverride?: string
    ) => {
      setIsGenerating(true);
      setErrorMessage(null);
      setGenerationStage('Analyzing silhouette & depth');

      const stageTimer = window.setTimeout(() => {
        setGenerationStage('Synthesizing 3D parts & PBR');
      }, 3500);

      try {
        const resp = await fetch('/api/reconstruct', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            images: imagesToSend,
            hint: hintOverride ?? objectHint,
            scaleHint,
            detailLevel,
            sourceKind,
          }),
        });

        const data = (await resp.json()) as { blueprint?: SceneBlueprint; error?: string };
        if (!resp.ok || !data.blueprint) {
          throw new Error(data.error || 'Reconstruction failed. Please try again.');
        }

        const blueprint: SceneBlueprint = {
          ...data.blueprint,
          sourcePreviewUrl: imagesToSend[0]?.dataUrl,
          sourceKind,
        };

        setActiveModel(blueprint);
        setSelectedPartId(null);
        setExplodeAmount(0);
        setSavedModels((prev) => {
          const next = [blueprint, ...prev.filter((m) => m.id !== blueprint.id)].slice(0, 12);
          persistSavedModels(next);
          return next;
        });
        setInspectorTab('hierarchy');
        setInspectorOpen(true);
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to complete 3D reconstruction.'
        );
      } finally {
        window.clearTimeout(stageTimer);
        setIsGenerating(false);
        setGenerationStage('');
      }
    },
    [objectHint, scaleHint, detailLevel]
  );

  const handleReconstructClick = useCallback(() => {
    const selected = mediaItems.filter((m) => m.selected);
    if (selected.length === 0) return;
    const hasVideo = selected.some((m) => m.sourceType === 'video-frame');
    const sourceKind = hasVideo
      ? 'video'
      : selected.length > 1
        ? 'multi-image'
        : 'image';
    runReconstruction(selected, sourceKind);
  }, [mediaItems, runReconstruction]);

  const handleReconstructSample = useCallback(
    async (sample: SceneBlueprint) => {
      if (!sample.sourcePreviewUrl) return;
      setSourceOpen(true);
      setErrorMessage(null);
      try {
        const dataUrl = await urlToDataUrl(sample.sourcePreviewUrl);
        setMediaItems([
          {
            id: `sample_ref_${Date.now()}`,
            dataUrl,
            mimeType: 'image/jpeg',
            label: sample.name,
            selected: true,
            sourceType: 'image',
          },
        ]);
        await runReconstruction(
          [{ dataUrl, label: sample.name }],
          'image',
          `${sample.name}. ${sample.description}`
        );
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Could not load reference image.'
        );
      }
    },
    [runReconstruction]
  );

  const handleRefine = useCallback(async () => {
    if (!refineInstruction.trim() || isRefining) return;
    setIsRefining(true);
    setErrorMessage(null);
    try {
      const referenceImages: Array<{ dataUrl: string }> = [];
      const selected = mediaItems.filter((m) => m.selected).slice(0, 2);
      for (const s of selected) {
        referenceImages.push({ dataUrl: s.dataUrl });
      }
      if (referenceImages.length === 0 && activeModel.sourcePreviewUrl) {
        if (activeModel.sourcePreviewUrl.startsWith('data:')) {
          referenceImages.push({ dataUrl: activeModel.sourcePreviewUrl });
        } else {
          try {
            referenceImages.push({
              dataUrl: await urlToDataUrl(activeModel.sourcePreviewUrl),
            });
          } catch {
            // Skip optional ref image if unreachable
          }
        }
      }

      const resp = await fetch('/api/refine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          blueprint: { ...activeModel, sourcePreviewUrl: undefined },
          instruction: refineInstruction.trim(),
          referenceImages,
        }),
      });
      const data = (await resp.json()) as { blueprint?: SceneBlueprint; error?: string };
      if (!resp.ok || !data.blueprint) {
        throw new Error(data.error || 'Could not apply refinement.');
      }

      const updated: SceneBlueprint = {
        ...data.blueprint,
        sourcePreviewUrl: activeModel.sourcePreviewUrl,
        sourceKind: activeModel.sourceKind,
      };
      setActiveModel(updated);
      setRefineInstruction('');
      setSavedModels((prev) => {
        const next = [updated, ...prev.filter((m) => m.id !== activeModel.id)].slice(0, 12);
        persistSavedModels(next);
        return next;
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Refinement failed.');
    } finally {
      setIsRefining(false);
    }
  }, [refineInstruction, isRefining, mediaItems, activeModel]);

  const handleTogglePartVisibility = useCallback((partId: string) => {
    setActiveModel((prev) => ({
      ...prev,
      parts: prev.parts.map((p) => (p.id === partId ? { ...p, hidden: !p.hidden } : p)),
    }));
  }, []);

  const handleUpdateMaterial = useCallback(
    (materialId: string, patch: Partial<BlueprintMaterial>) => {
      setActiveModel((prev) => ({
        ...prev,
        materials: prev.materials.map((m) => (m.id === materialId ? { ...m, ...patch } : m)),
      }));
    },
    []
  );

  const handleExport = useCallback(
    async (format: 'glb' | 'gltf' | 'obj' | 'stl' | 'png' | 'json') => {
      const root = viewportRef.current?.getModelRoot();
      if (format === 'json') {
        exportBlueprintJSON(activeModel);
        return;
      }
      if (format === 'png') {
        const url = viewportRef.current?.captureSnapshot('image/png');
        if (!url) throw new Error('Viewport is not ready for snapshot.');
        const slug = activeModel.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        downloadDataUrl(url, `${slug || 'formlift-model'}.png`);
        return;
      }
      if (!root) throw new Error('No 3D mesh is loaded.');
      if (format === 'glb') await exportGLB(root, activeModel.name);
      else if (format === 'gltf') await exportGLTF(root, activeModel.name);
      else if (format === 'obj') exportOBJ(root, activeModel.name);
      else if (format === 'stl') exportSTL(root, activeModel.name);
    },
    [activeModel]
  );

  const handleCameraPreset = useCallback((preset: CameraPresetName) => {
    viewportRef.current?.setCameraPreset(preset);
  }, []);

  const handleResetView = useCallback(() => {
    setExplodeAmount(0);
    setSelectedPartId(null);
    viewportRef.current?.resetView();
  }, []);

  const handleLoadModel = useCallback((model: SceneBlueprint) => {
    setActiveModel(model);
    setSelectedPartId(null);
    setExplodeAmount(0);
  }, []);

  const handleDeleteSavedModel = useCallback(
    (id: string) => {
      setSavedModels((prev) => {
        const next = prev.filter((m) => m.id !== id);
        persistSavedModels(next);
        return next;
      });
      if (activeModel.id === id) {
        setActiveModel(SAMPLE_MODELS[0]);
      }
    },
    [activeModel.id]
  );

  const referenceForCompare =
    mediaItems.find((m) => m.selected)?.dataUrl ?? activeModel.sourcePreviewUrl ?? null;
  const isDark = backdropMode === 'dark';

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#EAECEF]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="relative z-40 flex h-14 shrink-0 items-center justify-between gap-8 border-b border-[#D8DCE3] bg-white px-6">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => {
            setSourceOpen(false);
            setInspectorOpen(false);
            setCompareOpen(false);
            viewportRef.current?.resetView();
          }}
          className="font-display text-[19px] font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0"
        >
          FormLift
        </button>

        {/* Zone 2: 4 concise single-line nav links */}
        <nav
          aria-label="Workspace panels"
          className="hidden items-center gap-7 text-[13px] font-medium text-[#4B5563] md:flex"
        >
          <button
            type="button"
            onClick={() => {
              setCompareOpen(false);
              setSourceOpen((v) => !v);
            }}
            className={`whitespace-nowrap shrink-0 border-b-2 py-1 transition-colors ${
              sourceOpen
                ? 'border-[#1D4ED8] text-[#111827]'
                : 'border-transparent hover:text-[#111827]'
            }`}
          >
            Source
          </button>
          <button
            type="button"
            onClick={() => {
              if (!referenceForCompare) {
                setSourceOpen(true);
                return;
              }
              setSourceOpen(false);
              setCompareOpen((v) => !v);
            }}
            className={`whitespace-nowrap shrink-0 border-b-2 py-1 transition-colors ${
              compareOpen
                ? 'border-[#1D4ED8] text-[#111827]'
                : 'border-transparent hover:text-[#111827]'
            }`}
          >
            Compare
          </button>
          <button
            type="button"
            onClick={() => {
              if (inspectorOpen && inspectorTab === 'hierarchy') {
                setInspectorOpen(false);
              } else {
                setInspectorTab('hierarchy');
                setInspectorOpen(true);
              }
            }}
            className={`whitespace-nowrap shrink-0 border-b-2 py-1 transition-colors ${
              inspectorOpen && inspectorTab === 'hierarchy'
                ? 'border-[#1D4ED8] text-[#111827]'
                : 'border-transparent hover:text-[#111827]'
            }`}
          >
            Hierarchy
          </button>
          <button
            type="button"
            onClick={() => {
              if (inspectorOpen && inspectorTab === 'export') {
                setInspectorOpen(false);
              } else {
                setInspectorTab('export');
                setInspectorOpen(true);
              }
            }}
            className={`whitespace-nowrap shrink-0 border-b-2 py-1 transition-colors ${
              inspectorOpen && inspectorTab === 'export'
                ? 'border-[#1D4ED8] text-[#111827]'
                : 'border-transparent hover:text-[#111827]'
            }`}
          >
            Export
          </button>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex shrink-0 items-center">
          <button
            type="button"
            onClick={() => {
              setCompareOpen(false);
              setSourceOpen(true);
            }}
            className="whitespace-nowrap shrink-0 rounded-lg bg-[#1D4ED8] px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#1E40AF]"
          >
            Generate 3D
          </button>
        </div>
      </header>

      {/* Main Unobstructed 3D Viewport */}
      <main className="relative min-h-0 flex-1 overflow-hidden">
        <Viewport3D
          ref={viewportRef}
          blueprint={activeModel}
          shadingMode={shadingMode}
          backdropMode={backdropMode}
          showGrid={showGrid}
          autoRotate={autoRotate}
          explodeAmount={explodeAmount}
          selectedPartId={selectedPartId}
          onSelectPart={handleSelectPart}
          onStatsChange={setMeshStats}
        />

        {/* Quiet Top-Left Model Title & Tabular Specs (hidden when Source or Compare card occupies top-left) */}
        {!sourceOpen && !compareOpen && (
          <div className="pointer-events-none fixed left-6 top-[72px] z-10 max-w-[380px]">
            <h1
              className={`font-display text-[20px] font-semibold tracking-tight leading-tight ${
                isDark ? 'text-[#F3F4F6]' : 'text-[#111827]'
              }`}
            >
              {activeModel.name}
            </h1>
            <p
              className={`mt-1 font-mono text-[11px] tabular-nums ${
                isDark ? 'text-[#9CA3AF]' : 'text-[#525866]'
              }`}
            >
              {activeModel.category} · {meshStats.partCount} parts ·{' '}
              {meshStats.triangleCount.toLocaleString()} tris ·{' '}
              {activeModel.dimensions.width}×{activeModel.dimensions.height}×
              {activeModel.dimensions.depth} {activeModel.dimensions.unit}
            </p>
          </div>
        )}

        {/* Quick Reference Sample Switcher (compact top-right text buttons when Inspector is closed) */}
        {!inspectorOpen && (
          <div className="fixed right-6 top-[72px] z-10 hidden items-center gap-1 lg:flex">
            {SAMPLE_MODELS.map((sample, idx) => {
              const label =
                idx === 0 ? 'Moka Pot' : idx === 1 ? 'Armchair' : 'Camera';
              const active = activeModel.id === sample.id;
              return (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => handleLoadModel(sample)}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors ${
                    active
                      ? isDark
                        ? 'bg-white/15 text-white'
                        : 'bg-white text-[#111827] shadow-sm border border-[#D8DCE3]'
                      : isDark
                        ? 'text-[#9CA3AF] hover:bg-white/8 hover:text-white'
                        : 'text-[#4B5563] hover:bg-white/70 hover:text-[#111827]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}

        {/* Compare Reference Overlay */}
        <CompareOverlay
          open={compareOpen}
          referenceUrl={referenceForCompare}
          modelName={activeModel.name}
          onClose={() => setCompareOpen(false)}
        />

        {/* Source & Reconstruction Slide-Over Drawer */}
        <SourcePanel
          open={sourceOpen}
          onClose={() => setSourceOpen(false)}
          mediaItems={mediaItems}
          onFilesSelected={handleFilesSelected}
          onToggleMediaItem={(id) =>
            setMediaItems((prev) =>
              prev.map((m) => (m.id === id ? { ...m, selected: !m.selected } : m))
            )
          }
          onRemoveMediaItem={(id) =>
            setMediaItems((prev) => prev.filter((m) => m.id !== id))
          }
          onClearMedia={() => setMediaItems([])}
          videoFrameCount={videoFrameCount}
          onVideoFrameCountChange={setVideoFrameCount}
          extractingFrames={extractingFrames}
          extractProgress={extractProgress}
          objectHint={objectHint}
          onObjectHintChange={setObjectHint}
          scaleHint={scaleHint}
          onScaleHintChange={setScaleHint}
          detailLevel={detailLevel}
          onDetailLevelChange={setDetailLevel}
          isGenerating={isGenerating}
          generationStage={generationStage}
          errorMessage={errorMessage}
          onReconstruct={handleReconstructClick}
          onReconstructSample={handleReconstructSample}
          samples={SAMPLE_MODELS}
          activeModel={activeModel}
          onLoadModel={handleLoadModel}
          savedModels={savedModels}
          onDeleteSavedModel={handleDeleteSavedModel}
          refineInstruction={refineInstruction}
          onRefineInstructionChange={setRefineInstruction}
          isRefining={isRefining}
          onRefine={handleRefine}
        />

        {/* Hierarchy, Materials & Export Slide-Over Inspector */}
        <InspectorPanel
          open={inspectorOpen}
          tab={inspectorTab}
          onTabChange={setInspectorTab}
          onClose={() => setInspectorOpen(false)}
          blueprint={activeModel}
          stats={meshStats}
          selectedPartId={selectedPartId}
          onSelectPart={handleSelectPart}
          onTogglePartVisibility={handleTogglePartVisibility}
          onUpdateMaterial={handleUpdateMaterial}
          onExport={handleExport}
        />

        {/* Collapsible Bottom Control Dock */}
        <BottomDock
          collapsed={dockCollapsed}
          onToggleCollapsed={() => setDockCollapsed((v) => !v)}
          shadingMode={shadingMode}
          onShadingModeChange={setShadingMode}
          backdropMode={backdropMode}
          onToggleBackdrop={() =>
            setBackdropMode((m) => (m === 'light' ? 'dark' : 'light'))
          }
          showGrid={showGrid}
          onToggleGrid={() => setShowGrid((v) => !v)}
          autoRotate={autoRotate}
          onToggleAutoRotate={() => setAutoRotate((v) => !v)}
          explodeAmount={explodeAmount}
          onExplodeChange={setExplodeAmount}
          onCameraPreset={handleCameraPreset}
          onResetView={handleResetView}
        />
      </main>
    </div>
  );
}
