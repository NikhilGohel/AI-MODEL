import { useState } from 'react';
import { X } from 'lucide-react';

interface CompareOverlayProps {
  open: boolean;
  referenceUrl: string | null;
  modelName: string;
  onClose: () => void;
}

export function CompareOverlay({
  open,
  referenceUrl,
  modelName,
  onClose,
}: CompareOverlayProps) {
  const [mode, setMode] = useState<'side' | 'overlay'>('side');
  const [opacity, setOpacity] = useState(0.45);

  if (!open || !referenceUrl) return null;

  return (
    <>
      {mode === 'overlay' ? (
        <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center pt-14 pb-20">
          <img
            src={referenceUrl}
            alt={`Reference overlay for ${modelName}`}
            referrerPolicy="no-referrer"
            style={{ opacity }}
            className="max-h-full max-w-[82vw] object-contain"
          />
        </div>
      ) : (
        <div className="fixed left-4 top-[72px] z-20 w-[min(320px,38vw)] overflow-hidden rounded-xl border border-[#D8DCE3] bg-white shadow-[0_10px_28px_rgba(15,23,42,0.12)]">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] px-3 py-2">
            <span className="text-[12px] font-semibold text-[#111827]">Reference Image</span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close reference comparison"
              className="flex h-6 w-6 items-center justify-center rounded text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="aspect-[4/3] w-full bg-[#EAECEF]">
            <img
              src={referenceUrl}
              alt={`Source reference for ${modelName}`}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
          <p className="px-3 py-2 text-[11px] text-[#6B7280]">
            Orbit the 3D viewport to verify silhouette and material accuracy against this view.
          </p>
        </div>
      )}

      {/* Compact compare mode switcher */}
      <div className="fixed left-1/2 top-[68px] z-30 flex -translate-x-1/2 items-center gap-2.5 rounded-lg border border-[#D8DCE3] bg-white px-3 py-1.5 shadow-[0_6px_18px_rgba(15,23,42,0.08)]">
        <div className="flex items-center rounded-md bg-[#F3F4F6] p-0.5">
          <button
            type="button"
            onClick={() => setMode('side')}
            className={`whitespace-nowrap rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
              mode === 'side' ? 'bg-white text-[#111827] shadow-sm' : 'text-[#6B7280]'
            }`}
          >
            Pin Card
          </button>
          <button
            type="button"
            onClick={() => setMode('overlay')}
            className={`whitespace-nowrap rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
              mode === 'overlay' ? 'bg-white text-[#111827] shadow-sm' : 'text-[#6B7280]'
            }`}
          >
            Onion Skin
          </button>
        </div>

        {mode === 'overlay' && (
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={0.1}
              max={0.9}
              step={0.05}
              value={opacity}
              onChange={(e) => setOpacity(Number(e.target.value))}
              aria-label="Reference overlay opacity"
              className="studio-slider w-20"
            />
            <span className="font-mono text-[11px] text-[#4B5563] tabular-nums">
              {Math.round(opacity * 100)}%
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          aria-label="Exit compare mode"
          className="ml-1 flex h-6 w-6 items-center justify-center rounded text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </>
  );
}
