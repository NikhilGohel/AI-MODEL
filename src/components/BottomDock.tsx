import {
  ChevronDown,
  ChevronUp,
  Grid3X3,
  Moon,
  RotateCcw,
  RotateCw,
  Sun,
} from 'lucide-react';
import type {
  BackdropMode,
  CameraPresetName,
  ShadingMode,
} from '../types/blueprint';

interface BottomDockProps {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  shadingMode: ShadingMode;
  onShadingModeChange: (mode: ShadingMode) => void;
  backdropMode: BackdropMode;
  onToggleBackdrop: () => void;
  showGrid: boolean;
  onToggleGrid: () => void;
  autoRotate: boolean;
  onToggleAutoRotate: () => void;
  explodeAmount: number;
  onExplodeChange: (v: number) => void;
  onCameraPreset: (preset: CameraPresetName) => void;
  onResetView: () => void;
}

export function BottomDock({
  collapsed,
  onToggleCollapsed,
  shadingMode,
  onShadingModeChange,
  backdropMode,
  onToggleBackdrop,
  showGrid,
  onToggleGrid,
  autoRotate,
  onToggleAutoRotate,
  explodeAmount,
  onExplodeChange,
  onCameraPreset,
  onResetView,
}: BottomDockProps) {
  const isDark = backdropMode === 'dark';

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-20 flex flex-col items-center px-3">
      {/* Collapse/Expand Handle */}
      <button
        type="button"
        onClick={onToggleCollapsed}
        aria-label={collapsed ? 'Show viewport controls' : 'Hide viewport controls'}
        className={`pointer-events-auto mb-1.5 flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
          isDark
            ? 'border-white/15 bg-[#1C2029]/95 text-[#E5E7EB] hover:bg-[#252B37]'
            : 'border-[#D1D5DB] bg-white/95 text-[#374151] hover:bg-[#F9FAFB]'
        }`}
      >
        {collapsed ? (
          <>
            <ChevronUp className="h-3.5 w-3.5" />
            <span>Controls</span>
          </>
        ) : (
          <>
            <ChevronDown className="h-3.5 w-3.5" />
            <span>Hide Controls</span>
          </>
        )}
      </button>

      {/* Main Unified Control Dock (solid surface, zero backdrop-filter over WebGL) */}
      {!collapsed && (
        <div
          className={`pointer-events-auto flex max-w-[min(960px,96vw)] flex-wrap items-center justify-center gap-x-3 gap-y-2 rounded-xl border px-3 py-2 shadow-[0_8px_28px_rgba(15,23,42,0.12)] ${
            isDark
              ? 'border-white/12 bg-[#1A1E26] text-[#F3F4F6]'
              : 'border-[#D8DCE3] bg-white text-[#111827]'
          }`}
        >
          {/* Shading Mode */}
          <div
            className={`flex items-center rounded-lg p-0.5 ${
              isDark ? 'bg-white/8' : 'bg-[#F3F4F6]'
            }`}
          >
            {(
              [
                { id: 'pbr', label: 'PBR' },
                { id: 'clay', label: 'Clay' },
                { id: 'wireframe', label: 'Wire' },
                { id: 'normal', label: 'Normal' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onShadingModeChange(m.id)}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  shadingMode === m.id
                    ? isDark
                      ? 'bg-[#1D4ED8] text-white'
                      : 'bg-white text-[#111827] shadow-sm'
                    : isDark
                      ? 'text-[#9CA3AF] hover:text-white'
                      : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <span
            aria-hidden="true"
            className={`hidden h-5 w-px sm:block ${isDark ? 'bg-white/12' : 'bg-[#E5E7EB]'}`}
          />

          {/* Camera Views */}
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'hero', label: '3/4' },
                { id: 'front', label: 'Front' },
                { id: 'side', label: 'Side' },
                { id: 'top', label: 'Top' },
              ] as const
            ).map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => onCameraPreset(v.id)}
                className={`whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                  isDark
                    ? 'text-[#D1D5DB] hover:bg-white/10 hover:text-white'
                    : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>

          <span
            aria-hidden="true"
            className={`hidden h-5 w-px sm:block ${isDark ? 'bg-white/12' : 'bg-[#E5E7EB]'}`}
          />

          {/* Exploded View Slider */}
          <div className="flex items-center gap-2">
            <span
              className={`whitespace-nowrap text-[11px] font-medium ${
                isDark ? 'text-[#9CA3AF]' : 'text-[#6B7280]'
              }`}
            >
              Explode
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={explodeAmount}
              onChange={(e) => onExplodeChange(Number(e.target.value))}
              aria-label="Exploded view amount"
              className={`studio-slider w-20 ${isDark ? 'studio-slider-dark' : ''}`}
            />
            <span
              className={`w-7 font-mono text-[11px] tabular-nums ${
                isDark ? 'text-[#D1D5DB]' : 'text-[#4B5563]'
              }`}
            >
              {Math.round(explodeAmount * 100)}%
            </span>
          </div>

          <span
            aria-hidden="true"
            className={`hidden h-5 w-px sm:block ${isDark ? 'bg-white/12' : 'bg-[#E5E7EB]'}`}
          />

          {/* Utility Icon Buttons */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleGrid}
              title="Toggle floor grid"
              aria-label="Toggle floor grid"
              className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                showGrid
                  ? isDark
                    ? 'bg-white/15 text-white'
                    : 'bg-[#EFF6FF] text-[#1D4ED8]'
                  : isDark
                    ? 'text-[#9CA3AF] hover:bg-white/10 hover:text-white'
                    : 'text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]'
              }`}
            >
              <Grid3X3 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleAutoRotate}
              title="Toggle turntable rotation"
              aria-label="Toggle turntable rotation"
              className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                autoRotate
                  ? isDark
                    ? 'bg-white/15 text-white'
                    : 'bg-[#EFF6FF] text-[#1D4ED8]'
                  : isDark
                    ? 'text-[#9CA3AF] hover:bg-white/10 hover:text-white'
                    : 'text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]'
              }`}
            >
              <RotateCw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleBackdrop}
              title={isDark ? 'Switch to light studio' : 'Switch to dark studio'}
              aria-label={isDark ? 'Switch to light studio' : 'Switch to dark studio'}
              className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                isDark
                  ? 'text-[#D1D5DB] hover:bg-white/10 hover:text-white'
                  : 'text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]'
              }`}
            >
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={onResetView}
              title="Reset camera view"
              aria-label="Reset camera view"
              className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                isDark
                  ? 'text-[#D1D5DB] hover:bg-white/10 hover:text-white'
                  : 'text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]'
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
