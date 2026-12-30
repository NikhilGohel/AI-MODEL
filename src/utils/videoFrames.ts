import type { MediaSourceItem } from '../types/blueprint';

/**
 * Downscales an image File to a crisp JPEG/PNG data URL (max 1024px long side)
 * so uploads are fast and keep high visual fidelity for 3D reconstruction.
 */
export async function readImageFileAsMedia(file: File): Promise<MediaSourceItem> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });

  const optimized = await downscaleDataUrl(dataUrl, 1024, 0.88);
  return {
    id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    dataUrl: optimized,
    mimeType: 'image/jpeg',
    label: file.name.replace(/\.[^.]+$/, ''),
    selected: true,
    sourceType: 'image',
  };
}

export async function urlToDataUrl(url: string): Promise<string> {
  const resp = await fetch(url);
  if (!resp.ok) throw new Error('Failed to load reference image');
  const blob = await resp.blob();
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to encode reference image'));
    reader.readAsDataURL(blob);
  });
  return downscaleDataUrl(dataUrl, 1024, 0.88);
}

function downscaleDataUrl(dataUrl: string, maxDim: number, quality: number): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Extracts evenly-spaced high-resolution keyframes from an uploaded video file
 * directly in the browser using HTMLVideoElement + Canvas.
 */
export async function extractVideoKeyframes(
  file: File,
  frameCount = 6,
  onProgress?: (pct: number) => void
): Promise<MediaSourceItem[]> {
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.crossOrigin = 'anonymous';
  video.preload = 'auto';
  video.src = objectUrl;

  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Video metadata timed out.')), 12000);
      video.onloadedmetadata = () => {
        clearTimeout(timeout);
        resolve();
      };
      video.onerror = () => {
        clearTimeout(timeout);
        reject(new Error('Could not decode this video format. Try MP4 or WebM.'));
      };
    });

    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 480;
    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(vw, vh));
    const cw = Math.max(1, Math.round(vw * scale));
    const ch = Math.max(1, Math.round(vh * scale));

    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d')!;

    const frames: MediaSourceItem[] = [];
    const safeCount = Math.max(2, Math.min(8, frameCount));

    for (let i = 0; i < safeCount; i++) {
      // Sample evenly away from absolute black first/last frame edges
      const t = safeCount === 1
        ? duration * 0.5
        : (duration * (0.06 + (0.88 * i) / (safeCount - 1)));

      await new Promise<void>((resolve) => {
        const onSeeked = () => {
          video.removeEventListener('seeked', onSeeked);
          resolve();
        };
        video.addEventListener('seeked', onSeeked);
        video.currentTime = Math.min(duration - 0.01, Math.max(0, t));
      });

      ctx.drawImage(video, 0, 0, cw, ch);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
      frames.push({
        id: `vf_${Date.now()}_${i}`,
        dataUrl,
        mimeType: 'image/jpeg',
        label: `Frame ${i + 1}`,
        timestampSec: t,
        selected: true,
        sourceType: 'video-frame',
      });
      onProgress?.(Math.round(((i + 1) / safeCount) * 100));
    }

    return frames;
  } finally {
    video.src = '';
    URL.revokeObjectURL(objectUrl);
  }
}
