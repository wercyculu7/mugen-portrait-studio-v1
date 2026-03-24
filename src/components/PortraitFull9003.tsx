import { useRef, useCallback, useState, useEffect } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';

const W = 768;
const H = 1366;

interface Props {
  characterImage: HTMLImageElement | null;
}

export function PortraitFull9003({ characterImage }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [localOffsetX, setLocalOffsetX] = useState(0);
  const [localOffsetY, setLocalOffsetY] = useState(0);

  const redraw = useCallback(() => {
    const el = canvasRef.current;
    if (!el || !characterImage) return;
    const ctx = el.getContext('2d', { colorSpace: 'srgb' });
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const imgW = characterImage.naturalWidth;
    const imgH = characterImage.naturalHeight;

    // Fit character centered using content bounds
    const scale = Math.min(W / imgW, H / imgH);
    const drawW = imgW * scale;
    const drawH = imgH * scale;
    const drawX = (W - drawW) / 2 + localOffsetX;
    const drawY = (H - drawH) / 2 + localOffsetY;

    ctx.drawImage(characterImage, drawX, drawY, drawW, drawH);
  }, [characterImage, localOffsetX, localOffsetY]);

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
