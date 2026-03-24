import { useRef, useCallback } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';

const W = 768;
const H = 1366;

interface Props {
  characterImage: HTMLImageElement | null;
}

export function PortraitFull9003({ characterImage }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const draw = useCallback(
    (el: HTMLCanvasElement | null) => {
      if (!el || !characterImage) return;
      canvasRef.current = el;
      const ctx = el.getContext('2d', { colorSpace: 'srgb' });
      if (!ctx) return;
      ctx.clearRect(0, 0, W, H);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      const imgW = characterImage.naturalWidth;
      const imgH = characterImage.naturalHeight;

      // Fit entire character inside the canvas, centered
      const scale = Math.min(W / imgW, H / imgH);
      const drawW = imgW * scale;
      const drawH = imgH * scale;
      const drawX = (W - drawW) / 2;
      const drawY = (H - drawH) / 2;

      ctx.drawImage(characterImage, drawX, drawY, drawW, drawH);
    },
    [characterImage]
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
          <canvas width={W} height={H} className="w-full h-full" ref={draw} />
        ) : (
          <div className="flex items-center justify-center w-full h-full text-xs text-muted-foreground">
            Sem personagem
          </div>
        )}
      </div>
      <Button size="sm" variant="secondary" className="gap-1.5" onClick={handleExport} disabled={!characterImage}>
        <Download className="w-3.5 h-3.5" />
        Exportar 9000,3
      </Button>
    </div>
  );
}
