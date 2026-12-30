import { useState } from 'react';
import {
  Camera,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  Layers,
  Loader2,
  Palette,
  X,
} from 'lucide-react';
import type {
  BlueprintMaterial,
  BlueprintPart,
  MeshStats,
  SceneBlueprint,
} from '../types/blueprint';

export type InspectorTab = 'hierarchy' | 'export';

interface InspectorPanelProps {
  open: boolean;
  tab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  onClose: () => void;
  blueprint: SceneBlueprint;
  stats: MeshStats;
  selectedPartId: string | null;
  onSelectPart: (id: string | null) => void;
  onTogglePartVisibility: (id: string) => void;
  onUpdateMaterial: (materialId: string, patch: Partial<BlueprintMaterial>) => void;
  onExport: (format: 'glb' | 'gltf' | 'obj' | 'stl' | 'png' | 'json') => Promise<void>;
}

export function InspectorPanel({
  open,
  tab,
  onTabChange,
  onClose,
  blueprint,
  stats,
  selectedPartId,
  onSelectPart,
  onTogglePartVisibility,
  onUpdateMaterial,
  onExport,
}: InspectorPanelProps) {
  const [exportingFormat, setExportingFormat] = useState<string | null>(null);
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  if (!open) return null;

  const groupedParts = blueprint.parts.reduce<Record<string, BlueprintPart[]>>((acc, part) => {
    const key = part.group || 'Assembly';
    if (!acc[key]) acc[key] = [];
    acc[key].push(part);
    return acc;
  }, {});

  const selectedPart = blueprint.parts.find((p) => p.id === selectedPartId) ?? null;
  const selectedMat = selectedPart
    ? blueprint.materials.find((m) => m.id === selectedPart.materialId) ?? null
    : null;

  const handleExportClick = async (format: 'glb' | 'gltf' | 'obj' | 'stl' | 'png' | 'json') => {
    setExportingFormat(format);
    setExportMessage(null);
    try {
      await onExport(format);
      setExportMessage(`Exported ${format.toUpperCase()} file.`);
    } catch (err) {
      setExportMessage(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExportingFormat(null);
    }
  };

  return (
    <aside
      aria-label="Model inspector and export"
      className="fixed right-4 top-[72px] bottom-5 z-30 flex w-[min(340px,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-[#D8DCE3] bg-white shadow-[0_12px_36px_rgba(15,23,42,0.12)]"
    >
      {/* Header + Segmented Tabs */}
      <div className="border-b border-[#E5E7EB] px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-[#F3F4F6] p-0.5">
            <button
              type="button"
              onClick={() => onTabChange('hierarchy')}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors ${
                tab === 'hierarchy'
                  ? 'bg-white text-[#111827] shadow-sm'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Parts</span>
            </button>
            <button
              type="button"
              onClick={() => onTabChange('export')}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors ${
                tab === 'export'
                  ? 'bg-white text-[#111827] shadow-sm'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Unboxed tabular geometry metrics */}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-[#6B7280] tabular-nums">
          <span>{stats.partCount} parts</span>
          <span aria-hidden="true">·</span>
          <span>{stats.triangleCount.toLocaleString()} tris</span>
          <span aria-hidden="true">·</span>
          <span>
            {blueprint.dimensions.width} × {blueprint.dimensions.height} × {blueprint.dimensions.depth}{' '}
            {blueprint.dimensions.unit}
          </span>
        </div>
      </div>

      {/* Content */}
      <div className="studio-scroll flex-1 overflow-y-auto px-4 py-4">
        {tab === 'hierarchy' ? (
          <div className="space-y-5">
            {/* Selected Part Material Editor */}
            {selectedPart && selectedMat && (
              <div className="space-y-3 rounded-lg border border-[#DBEAFE] bg-[#F8FAFF] p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-[#111827]">
                      {selectedPart.name}
                    </p>
                    <p className="text-[11px] text-[#6B7280]">
                      {selectedPart.type} geometry · {selectedMat.name}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectPart(null)}
                    className="text-[11px] font-medium text-[#1D4ED8] hover:underline whitespace-nowrap"
                  >
                    Done
                  </button>
                </div>

                <div className="space-y-2.5 border-t border-[#DBEAFE] pt-2.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="mat-color"
                      className="flex items-center gap-1.5 text-[12px] text-[#374151]"
                    >
                      <Palette className="h-3.5 w-3.5 text-[#6B7280]" />
                      Base color
                    </label>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-[#6B7280] uppercase">
                        {selectedMat.color}
                      </span>
                      <input
                        id="mat-color"
                        type="color"
                        value={selectedMat.color}
                        onChange={(e) =>
                          onUpdateMaterial(selectedMat.id, { color: e.target.value })
                        }
                        className="h-6 w-8 cursor-pointer rounded border border-[#D1D5DB] bg-white p-0.5"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-[12px]">
                      <span className="text-[#374151]">Roughness</span>
                      <span className="font-mono text-[11px] text-[#6B7280] tabular-nums">
                        {selectedMat.roughness.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.02}
                      max={1}
                      step={0.02}
                      value={selectedMat.roughness}
                      onChange={(e) =>
                        onUpdateMaterial(selectedMat.id, { roughness: Number(e.target.value) })
                      }
                      className="studio-slider w-full"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-[12px]">
                      <span className="text-[#374151]">Metalness</span>
                      <span className="font-mono text-[11px] text-[#6B7280] tabular-nums">
                        {selectedMat.metalness.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={selectedMat.metalness}
                      onChange={(e) =>
                        onUpdateMaterial(selectedMat.id, { metalness: Number(e.target.value) })
                      }
                      className="studio-slider w-full"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Grouped Parts Tree */}
            <div className="space-y-4">
              {Object.entries(groupedParts).map(([groupName, parts]) => (
                <div key={groupName} className="space-y-1">
                  <h3 className="text-[12px] font-semibold text-[#374151]">
                    {groupName}
                    <span className="ml-1.5 font-normal text-[#9CA3AF] tabular-nums">
                      · {parts.length}
                    </span>
                  </h3>
                  <div className="divide-y divide-[#F1F5F9] rounded-lg border border-[#E5E7EB]">
                    {parts.map((part) => {
                      const isSelected = part.id === selectedPartId;
                      const mat = blueprint.materials.find((m) => m.id === part.materialId);
                      return (
                        <div
                          key={part.id}
                          className={`flex items-center gap-2 px-2.5 py-2 transition-colors ${
                            isSelected ? 'bg-[#EFF6FF]' : 'bg-white hover:bg-[#F9FAFB]'
                          }`}
                        >
                          <span
                            className="h-3 w-3 shrink-0 rounded-sm border border-black/10"
                            style={{ backgroundColor: mat?.color ?? '#94A3B8' }}
                            aria-hidden="true"
                          />
                          <button
                            type="button"
                            onClick={() => onSelectPart(isSelected ? null : part.id)}
                            className={`min-w-0 flex-1 truncate text-left text-[12px] ${
                              part.hidden
                                ? 'text-[#9CA3AF] line-through'
                                : isSelected
                                  ? 'font-medium text-[#1D4ED8]'
                                  : 'text-[#111827]'
                            }`}
                          >
                            {part.name}
                          </button>
                          <button
                            type="button"
                            onClick={() => onTogglePartVisibility(part.id)}
                            aria-label={part.hidden ? `Show ${part.name}` : `Hide ${part.name}`}
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#6B7280] hover:bg-[#E5E7EB] hover:text-[#111827]"
                          >
                            {part.hidden ? (
                              <EyeOff className="h-3.5 w-3.5" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Materials Summary */}
            <div className="space-y-2 border-t border-[#ECEEF2] pt-4">
              <h3 className="text-[12px] font-semibold text-[#374151]">Calibrated Materials</h3>
              <div className="space-y-2">
                {blueprint.materials.map((mat) => (
                  <div
                    key={mat.id}
                    className="flex items-center justify-between gap-2 text-[12px]"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-4 w-4 shrink-0 rounded border border-black/10"
                        style={{ backgroundColor: mat.color }}
                      />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[#111827]">{mat.name}</p>
                        <p className="font-mono text-[10px] text-[#6B7280] tabular-nums">
                          R {mat.roughness.toFixed(2)} · M {mat.metalness.toFixed(2)} ·{' '}
                          {mat.textureType.replace('_', ' ')}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Reconstruction Notes */}
            {blueprint.reconstructionNotes.length > 0 && (
              <div className="space-y-2 border-t border-[#ECEEF2] pt-4">
                <h3 className="text-[12px] font-semibold text-[#374151]">Geometry Notes</h3>
                <ul className="space-y-1.5 text-[12px] leading-relaxed text-[#4B5563]">
                  {blueprint.reconstructionNotes.map((note, idx) => (
                    <li key={idx} className="flex gap-2">
                      <span className="font-mono text-[11px] text-[#9CA3AF] tabular-nums">
                        {idx + 1}.
                      </span>
                      <span>{note}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-[12px] leading-relaxed text-[#4B5563]">
              Download watertight geometry for Blender, Unreal, Unity, CAD tools, or 3D printing.
            </p>

            <div className="space-y-2">
              {(
                [
                  {
                    id: 'glb',
                    title: 'GLB (Binary glTF)',
                    desc: 'Includes mesh hierarchy and PBR materials. Best for web, AR, and Blender.',
                    primary: true,
                  },
                  {
                    id: 'gltf',
                    title: 'glTF (JSON)',
                    desc: 'Readable scene graph format with embedded material definitions.',
                  },
                  {
                    id: 'obj',
                    title: 'OBJ Mesh',
                    desc: 'Universal polygonal geometry for CAD and legacy 3D suites.',
                  },
                  {
                    id: 'stl',
                    title: 'STL (Binary)',
                    desc: 'Slicer-ready solid triangles for 3D printing workflows.',
                  },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={exportingFormat !== null}
                  onClick={() => handleExportClick(item.id)}
                  className={`flex w-full items-start justify-between gap-3 rounded-lg border px-3.5 py-3 text-left transition-colors disabled:opacity-60 ${
                    'primary' in item && item.primary
                      ? 'border-[#1D4ED8] bg-[#EFF6FF]/60 hover:bg-[#EFF6FF]'
                      : 'border-[#E5E7EB] bg-white hover:bg-[#F9FAFB]'
                  }`}
                >
                  <div>
                    <p
                      className={`text-[13px] font-semibold ${
                        'primary' in item && item.primary ? 'text-[#1D4ED8]' : 'text-[#111827]'
                      }`}
                    >
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-[#6B7280]">{item.desc}</p>
                  </div>
                  <div className="mt-0.5 shrink-0 text-[#4B5563]">
                    {exportingFormat === item.id ? (
                      <Loader2 className="h-4 w-4 animate-spin text-[#1D4ED8]" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )}
                  </div>
                </button>
              ))}
            </div>

            <div className="space-y-2 border-t border-[#ECEEF2] pt-4">
              <h3 className="text-[12px] font-semibold text-[#374151]">Additional Formats</h3>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={exportingFormat !== null}
                  onClick={() => handleExportClick('png')}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-[12px] font-medium text-[#111827] hover:bg-[#F9FAFB] whitespace-nowrap"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>PNG Render</span>
                </button>
                <button
                  type="button"
                  disabled={exportingFormat !== null}
                  onClick={() => handleExportClick('json')}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-[12px] font-medium text-[#111827] hover:bg-[#F9FAFB] whitespace-nowrap"
                >
                  <FileCode2 className="h-3.5 w-3.5" />
                  <span>Blueprint JSON</span>
                </button>
              </div>
            </div>

            {exportMessage && (
              <p className="rounded-lg bg-[#F3F4F6] px-3 py-2 text-[12px] font-medium text-[#111827]">
                {exportMessage}
              </p>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
