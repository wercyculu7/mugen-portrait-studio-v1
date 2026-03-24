import { useRef, useCallback, useState, useEffect, useMemo } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';

const W = 768;
const H = 1366;

interface Props {
  characterImage: HTMLImageElement | null;
}

/** Scan alpha to find bounding box of visible pixels (fractions 0-1) */
function getContentBounds(img: HTMLImageElement) {
  const w = Math.min(img.naturalWidth, 512);
  const h = Math.round(w * (img.naturalHeight / img.naturalWidth));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  let minY = h, maxY = 0, minX = w, maxX = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 10) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
      }
    }
  }
  if (maxY < minY) return { top: 0, bottom: 1, left: 0, right: 1 };
  return { top: minY / h, bottom: (maxY + 1) / h, left: minX / w, right: (maxX + 1) / w };
}

export function PortraitFull9003({ characterImage }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [localOffsetX, setLocalOffsetX] = useState(0);
  const [localOffsetY, setLocalOffsetY] = useState(0);

  const bounds = useMemo(() => {
    if (!characterImage) return null;
    return getContentBounds(characterImage);
  }, [characterImage]);

  const redraw = useCallback(() => {
    const el = canvasRef.current;
    if (!el || !characterImage || !bounds) return;
    const ctx = el.getContext('2d', { colorSpace: 'srgb' });
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const imgW = characterImage.naturalWidth;
    const imgH = characterImage.naturalHeight;

    // Crop to content bounds
    const srcX = Math.floor(bounds.left * imgW);
    const srcY = Math.floor(bounds.top * imgH);
    const srcW = Math.ceil((bounds.right - bounds.left) * imgW);
    const srcH = Math.ceil((bounds.bottom - bounds.top) * imgH);

    // Fit cropped content centered in canvas
    const scale = Math.min(W / srcW, H / srcH);
    const drawW = srcW * scale;
    const drawH = srcH * scale;
    const drawX = (W - drawW) / 2 + localOffsetX;
    const drawY = (H - drawH) / 2 + localOffsetY;

    ctx.drawImage(characterImage, srcX, srcY, srcW, srcH, drawX, drawY, drawW, drawH);
  }, [characterImage, bounds, localOffsetX, localOffsetY]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  const setCanvasRefCb = useCallback(
    (el: HTMLCanvasElement | null) => {
      canvasRef.current = el;
      if (el) redraw();
    },
    [redraw],
  );

  const handleExport = useCallback(() => {
    const c = canvasRef.current;
    if (!c) return;
    c.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'portrait_9003.png';
      a.click();
      URL.revokeObjectURL(url);
    }, 'image/png');
  }, []);

  // Preview at reduced scale to fit UI
  const previewH = 280;
  const previewW = Math.round((W / H) * previewH);

  return (
    <div className="space-y-3">
      <div
        className="relative rounded-lg overflow-hidden border border-border bg-muted/30"
        style={{ width: previewW, height: previewH }}
      >
        {characterImage ? (
          <canvas width={W} height={H} className="w-full h-full" ref={setCanvasRefCb} />
        ) : (
          <div className="flex items-center justify-center w-full h-full text-xs text-muted-foreground">
            Sem personagem
          </div>
        )}
      </div>

      {/* Ajuste fino horizontal */}
      <div className="space-y-1" style={{ maxWidth: previewW }}>
        <label className="text-[10px] text-muted-foreground font-medium">Horizontal</label>
        <Slider
          min={-200}
          max={200}
          step={1}
          value={[localOffsetX]}
          onValueChange={([v]) => setLocalOffsetX(v)}
        />
      </div>

      {/* Ajuste fino vertical */}
      <div className="space-y-1" style={{ maxWidth: previewW }}>
        <label className="text-[10px] text-muted-foreground font-medium">Vertical</label>
        <Slider
          min={-400}
          max={400}
          step={1}
          value={[localOffsetY]}
          onValueChange={([v]) => setLocalOffsetY(v)}
        />
      </div>

      <Button size="sm" variant="secondary" className="gap-1.5" onClick={handleExport} disabled={!characterImage}>
        <Download className="w-3.5 h-3.5" />
        Exportar 9000,3
      </Button>
    </div>
  );
}
