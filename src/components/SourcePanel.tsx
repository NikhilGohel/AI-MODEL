import { useRef, useState } from 'react';
import {
  Film,
  ImagePlus,
  Loader2,
  Trash2,
  Upload,
  Wand2,
  X,
  Check,
  History,
} from 'lucide-react';
import type {
  DetailLevel,
  MediaSourceItem,
  SceneBlueprint,
} from '../types/blueprint';

interface SourcePanelProps {
  open: boolean;
  onClose: () => void;
  mediaItems: MediaSourceItem[];
  onFilesSelected: (files: FileList | File[]) => void;
  onToggleMediaItem: (id: string) => void;
  onRemoveMediaItem: (id: string) => void;
  onClearMedia: () => void;
  videoFrameCount: number;
  onVideoFrameCountChange: (count: number) => void;
  extractingFrames: boolean;
  extractProgress: number;
  objectHint: string;
  onObjectHintChange: (v: string) => void;
  scaleHint: string;
  onScaleHintChange: (v: string) => void;
  detailLevel: DetailLevel;
  onDetailLevelChange: (level: DetailLevel) => void;
  isGenerating: boolean;
  generationStage: string;
  errorMessage: string | null;
  onReconstruct: () => void;
  onReconstructSample: (sample: SceneBlueprint) => void;
  samples: SceneBlueprint[];
  activeModel: SceneBlueprint;
  onLoadModel: (model: SceneBlueprint) => void;
  savedModels: SceneBlueprint[];
  onDeleteSavedModel: (id: string) => void;
  refineInstruction: string;
  onRefineInstructionChange: (v: string) => void;
  isRefining: boolean;
  onRefine: () => void;
}

export function SourcePanel({
  open,
  onClose,
  mediaItems,
  onFilesSelected,
  onToggleMediaItem,
  onRemoveMediaItem,
  onClearMedia,
  videoFrameCount,
  onVideoFrameCountChange,
  extractingFrames,
  extractProgress,
  objectHint,
  onObjectHintChange,
  scaleHint,
  onScaleHintChange,
  detailLevel,
  onDetailLevelChange,
  isGenerating,
  generationStage,
  errorMessage,
  onReconstruct,
  onReconstructSample,
  samples,
  activeModel,
  onLoadModel,
  savedModels,
  onDeleteSavedModel,
  refineInstruction,
  onRefineInstructionChange,
  isRefining,
  onRefine,
}: SourcePanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);

  if (!open) return null;

  const selectedCount = mediaItems.filter((m) => m.selected).length;
  const hasVideoFrames = mediaItems.some((m) => m.sourceType === 'video-frame');

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesSelected(e.dataTransfer.files);
    }
  };

  return (
    <aside
      aria-label="Source media and reconstruction"
      className="fixed left-4 top-[72px] bottom-5 z-30 flex w-[min(360px,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-[#D8DCE3] bg-white shadow-[0_12px_36px_rgba(15,23,42,0.12)]"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#E5E7EB] px-4 py-3">
        <div>
          <h2 className="font-display text-[15px] font-semibold tracking-tight text-[#111827]">
            Source &amp; Reconstruct
          </h2>
          <p className="text-[12px] text-[#6B7280]">
            Upload photos or a turntable video
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close source panel"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable Content */}
      <div className="studio-scroll flex-1 overflow-y-auto px-4 py-4 space-y-5">
        {/* Dropzone */}
        <div>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`group flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-4 py-5 text-center transition-colors ${
              dragActive
                ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                : 'border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#1D4ED8]/70 hover:bg-[#F1F5F9]'
            }`}
          >
            <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-lg bg-white text-[#1D4ED8] shadow-sm">
              {extractingFrames ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
            </div>
            <p className="text-[13px] font-medium text-[#111827]">
              {extractingFrames
                ? `Extracting video keyframes (${extractProgress}%)`
                : 'Drop images or video here'}
            </p>
            <p className="mt-0.5 text-[11px] text-[#6B7280]">
              PNG, JPG, WebP, MP4, WebM, MOV
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onFilesSelected(e.target.files);
                  e.target.value = '';
                }
              }}
            />
          </div>

          {/* Video keyframe count control */}
          <div className="mt-2.5 flex items-center justify-between text-[12px] text-[#4B5563]">
            <span className="flex items-center gap-1.5">
              <Film className="h-3.5 w-3.5 text-[#6B7280]" />
              Video keyframes to sample
            </span>
            <div className="flex items-center gap-1 rounded-md bg-[#F3F4F6] p-0.5">
              {[4, 6, 8].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => onVideoFrameCountChange(n)}
                  className={`whitespace-nowrap rounded px-2 py-0.5 text-[11px] font-medium tabular-nums transition-colors ${
                    videoFrameCount === n
                      ? 'bg-white text-[#111827] shadow-sm'
                      : 'text-[#6B7280] hover:text-[#111827]'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Staged Media / Keyframe Strip */}
        {mediaItems.length > 0 && (
          <div className="space-y-2 border-t border-[#ECEEF2] pt-4">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-[#111827]">
                {hasVideoFrames ? 'Extracted Keyframes' : 'Reference Views'}
                <span className="ml-1.5 font-normal text-[#6B7280] tabular-nums">
                  · {selectedCount}/{mediaItems.length} active
                </span>
              </span>
              <button
                type="button"
                onClick={onClearMedia}
                className="text-[11px] font-medium text-[#6B7280] hover:text-[#DC2626] whitespace-nowrap"
              >
                Clear
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {mediaItems.map((item) => (
                <div
                  key={item.id}
                  className={`group relative aspect-[4/3] overflow-hidden rounded-lg border transition-colors ${
                    item.selected ? 'border-[#1D4ED8]' : 'border-[#E5E7EB] opacity-55'
                  }`}
                >
                  <img
                    src={item.dataUrl}
                    alt={item.label}
                    className="h-full w-full object-cover"
                    onClick={() => onToggleMediaItem(item.id)}
                  />
                  <button
                    type="button"
                    onClick={() => onToggleMediaItem(item.id)}
                    aria-label={item.selected ? 'Deselect frame' : 'Select frame'}
                    className={`absolute left-1 top-1 flex h-5 w-5 items-center justify-center rounded ${
                      item.selected ? 'bg-[#1D4ED8] text-white' : 'bg-white/90 text-[#6B7280]'
                    }`}
                  >
                    <Check className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveMediaItem(item.id)}
                    aria-label={`Remove ${item.label}`}
                    className="absolute right-1 top-1 hidden h-5 w-5 items-center justify-center rounded bg-black/60 text-white group-hover:flex"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-1.5 py-0.5 text-[10px] font-medium text-white tabular-nums truncate">
                    {item.timestampSec !== undefined
                      ? `${item.timestampSec.toFixed(1)}s`
                      : item.label}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Reconstruction Controls */}
        <div className="space-y-3 border-t border-[#ECEEF2] pt-4">
          <div>
            <label
              htmlFor="object-hint"
              className="mb-1 block text-[12px] font-medium text-[#374151]"
            >
              Object description (optional)
            </label>
            <input
              id="object-hint"
              type="text"
              value={objectHint}
              onChange={(e) => onObjectHintChange(e.target.value)}
              placeholder="e.g. ceramic teapot, matte cobalt glaze"
              className="w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-[13px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="scale-hint"
                className="mb-1 block text-[12px] font-medium text-[#374151]"
              >
                Approx. size
              </label>
              <input
                id="scale-hint"
                type="text"
                value={scaleHint}
                onChange={(e) => onScaleHintChange(e.target.value)}
                placeholder="e.g. 22 cm tall"
                className="w-full rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-1.5 text-[12px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15"
              />
            </div>

            <div>
              <span className="mb-1 block text-[12px] font-medium text-[#374151]">
                Detail density
              </span>
              <div className="flex items-center rounded-lg bg-[#F3F4F6] p-0.5">
                {(['standard', 'high', 'ultra'] as DetailLevel[]).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => onDetailLevelChange(lvl)}
                    className={`flex-1 whitespace-nowrap rounded-md px-1.5 py-1 text-[11px] font-medium capitalize transition-colors ${
                      detailLevel === lvl
                        ? 'bg-white text-[#111827] shadow-sm'
                        : 'text-[#6B7280] hover:text-[#111827]'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {errorMessage && (
            <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#991B1B]">
              {errorMessage}
            </div>
          )}

          <button
            type="button"
            disabled={isGenerating || extractingFrames || selectedCount === 0}
            onClick={onReconstruct}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-[13px] font-medium text-white transition-colors hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:bg-[#CBD5E1] disabled:text-[#64748B]"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="truncate">{generationStage || 'Reconstructing 3D model'}</span>
              </>
            ) : (
              <>
                <ImagePlus className="h-4 w-4" />
                <span>Reconstruct 3D Model</span>
              </>
            )}
          </button>
        </div>

        {/* Iterative Refinement */}
        <div className="space-y-2 border-t border-[#ECEEF2] pt-4">
          <label
            htmlFor="refine-input"
            className="block text-[12px] font-semibold text-[#111827]"
          >
            Refine active model
          </label>
          <p className="text-[11px] text-[#6B7280]">
            Adjust geometry, materials, or proportions on{' '}
            <span className="font-medium text-[#374151]">{activeModel.name}</span>.
          </p>
          <div className="flex gap-2">
            <input
              id="refine-input"
              type="text"
              value={refineInstruction}
              onChange={(e) => onRefineInstructionChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && refineInstruction.trim() && !isRefining) {
                  onRefine();
                }
              }}
              placeholder="e.g. Make the brass finish darker bronze"
              className="min-w-0 flex-1 rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-2 text-[12px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15"
            />
            <button
              type="button"
              disabled={isRefining || !refineInstruction.trim()}
              onClick={onRefine}
              className="flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-[12px] font-medium text-[#111827] transition-colors hover:bg-[#F9FAFB] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
            >
              {isRefining ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Wand2 className="h-3.5 w-3.5" />
              )}
              <span>Apply</span>
            </button>
          </div>
        </div>

        {/* Studio Reference Samples */}
        <div className="space-y-2.5 border-t border-[#ECEEF2] pt-4">
          <div className="flex items-center justify-between">
            <h3 className="text-[12px] font-semibold text-[#111827]">Reference Showcase</h3>
            <span className="text-[11px] text-[#6B7280]">Click to inspect</span>
          </div>
          <div className="space-y-2">
            {samples.map((sample) => {
              const isActive = activeModel.id === sample.id;
              return (
                <div
                  key={sample.id}
                  className={`flex items-center gap-3 rounded-lg border p-2 transition-colors ${
                    isActive
                      ? 'border-[#1D4ED8] bg-[#EFF6FF]/60'
                      : 'border-[#E5E7EB] bg-white hover:bg-[#F9FAFB]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onLoadModel(sample)}
                    className="h-14 w-[74px] shrink-0 overflow-hidden rounded-md bg-[#E5E7EB]"
                  >
                    {sample.sourcePreviewUrl && (
                      <img
                        src={sample.sourcePreviewUrl}
                        alt={sample.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onLoadModel(sample)}
                      className="block w-full truncate text-left text-[13px] font-medium text-[#111827] hover:text-[#1D4ED8]"
                    >
                      {sample.name}
                    </button>
                    <p className="text-[11px] text-[#6B7280] tabular-nums">
                      {sample.category} · {sample.parts.length} parts
                    </p>
                    <div className="mt-1 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => onLoadModel(sample)}
                        className="text-[11px] font-medium text-[#1D4ED8] hover:underline whitespace-nowrap"
                      >
                        Load 3D
                      </button>
                      <button
                        type="button"
                        disabled={isGenerating}
                        onClick={() => onReconstructSample(sample)}
                        className="text-[11px] font-medium text-[#4B5563] hover:text-[#111827] disabled:opacity-50 whitespace-nowrap"
                      >
                        Re-scan photo
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Saved History (localStorage) */}
        {savedModels.length > 0 && (
          <div className="space-y-2 border-t border-[#ECEEF2] pt-4">
            <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#111827]">
              <History className="h-3.5 w-3.5 text-[#6B7280]" />
              <span>Recent Reconstructions</span>
            </div>
            <div className="space-y-1.5">
              {savedModels.map((m) => (
                <div
                  key={m.id}
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 ${
                    activeModel.id === m.id
                      ? 'border-[#1D4ED8] bg-[#EFF6FF]/60'
                      : 'border-[#E5E7EB] bg-white hover:bg-[#F9FAFB]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onLoadModel(m)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-[12px] font-medium text-[#111827]">{m.name}</p>
                    <p className="text-[11px] text-[#6B7280] tabular-nums">
                      {m.parts.length} parts · {m.dimensions.height} {m.dimensions.unit}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSavedModel(m.id)}
                    aria-label={`Delete ${m.name}`}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#9CA3AF] hover:bg-[#FEE2E2] hover:text-[#DC2626]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
