import { useRef, useCallback } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';

const SIZE = 200;

interface Props {
  characterImage: HTMLImageElement | null;
  charAlign: { scale: number; offsetX: number; offsetY: number };
}

export function PortraitSmall9002({ characterImage, charAlign }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const draw = useCallback(
    (el: HTMLCanvasElement | null) => {
      if (!el || !characterImage) return;
      canvasRef.current = el;
      const ctx = el.getContext('2d', { colorSpace: 'srgb' });
      if (!ctx) return;
      ctx.clearRect(0, 0, SIZE, SIZE);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      const imgW = characterImage.naturalWidth;
      const imgH = characterImage.naturalHeight;
      const baseScale = SIZE / imgW;
      const finalScale = baseScale * charAlign.scale;
      const drawW = imgW * finalScale;
      const drawH = imgH * finalScale;
      const drawX = (SIZE - drawW) / 2 + charAlign.offsetX;
      const drawY = charAlign.offsetY;
      ctx.beginPath();
      ctx.rect(0, 0, SIZE, SIZE);
      ctx.clip();
      ctx.drawImage(characterImage, drawX, drawY, drawW, drawH);
    },
    [characterImage, charAlign]
  );

  const handleExport = useCallback(() => {
    const c = canvasRef.current;
    if (!c) return;
    c.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'portrait_9002.png';
      a.click();
      URL.revokeObjectURL(url);
    }, 'image/png');
  }, []);

  return (
    <div className="space-y-3">
      <div
        className="relative rounded-lg overflow-hidden border border-border bg-muted/30"
        style={{ width: SIZE, height: SIZE }}
      >
        {characterImage ? (
          <canvas width={SIZE} height={SIZE} className="w-full h-full" ref={draw} />
        ) : (
          <div className="flex items-center justify-center w-full h-full text-xs text-muted-foreground">
            Sem personagem
          </div>
        )}
      </div>
      <Button size="sm" variant="secondary" className="gap-1.5" onClick={handleExport} disabled={!characterImage}>
        <Download className="w-3.5 h-3.5" />
        Exportar 9000,2
      </Button>
    </div>
  );
}
