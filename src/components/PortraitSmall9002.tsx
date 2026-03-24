import { useRef, useCallback, useState, useEffect } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';

const SIZE = 200;
const ZOOM_BOOST = 3.00; // zoom base do 9002 (100%)

interface Props {
  characterImage: HTMLImageElement | null;
  charAlign: { scale: number; offsetX: number; offsetY: number };
}

export function PortraitSmall9002({ characterImage, charAlign }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [localOffsetX, setLocalOffsetX] = useState(0);
  const [localOffsetY, setLocalOffsetY] = useState(0);

  // Redraw whenever inputs change
  const redraw = useCallback(() => {
    const el = canvasRef.current;
    if (!el || !characterImage) return;
    const ctx = el.getContext('2d', { colorSpace: 'srgb' });
    if (!ctx) return;
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const imgW = characterImage.naturalWidth;
    const imgH = characterImage.naturalHeight;
    // Usa o zoom do banner * boost local
    const baseScale = SIZE / imgW;
    const finalScale = baseScale * charAlign.scale * (ZOOM_BOOST / 2.40);
    const drawW = imgW * finalScale;
    const drawH = imgH * finalScale;
    // Segue a posição do banner (proporcional ao tamanho 200) + offset local
    const bannerRatio = SIZE / 206;
    const drawX = (SIZE - drawW) / 2 + (charAlign.offsetX * bannerRatio) + localOffsetX;
    const drawY = (charAlign.offsetY * bannerRatio) + localOffsetY;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, SIZE, SIZE);
    ctx.clip();
    ctx.drawImage(characterImage, drawX, drawY, drawW, drawH);
    ctx.restore();
  }, [characterImage, charAlign, localOffsetX, localOffsetY]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  const setCanvasRef = useCallback((el: HTMLCanvasElement | null) => {
    canvasRef.current = el;
    if (el) redraw();
  }, [redraw]);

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
          <canvas width={SIZE} height={SIZE} className="w-full h-full" ref={setCanvasRef} />
        ) : (
          <div className="flex items-center justify-center w-full h-full text-xs text-muted-foreground">
            Sem personagem
          </div>
        )}
      </div>

      {/* Ajuste fino horizontal */}
      <div className="space-y-1" style={{ maxWidth: SIZE }}>
        <label className="text-[10px] text-muted-foreground font-medium">Horizontal</label>
        <Slider
          min={-100}
          max={100}
          step={1}
          value={[localOffsetX]}
          onValueChange={([v]) => setLocalOffsetX(v)}
        />
      </div>

      {/* Ajuste fino vertical */}
      <div className="space-y-1" style={{ maxWidth: SIZE }}>
        <label className="text-[10px] text-muted-foreground font-medium">Vertical</label>
        <Slider
          min={-100}
          max={100}
          step={1}
          value={[localOffsetY]}
          onValueChange={([v]) => setLocalOffsetY(v)}
        />
      </div>

      <Button size="sm" variant="secondary" className="gap-1.5" onClick={handleExport} disabled={!characterImage}>
        <Download className="w-3.5 h-3.5" />
        Exportar 9000,2
      </Button>
    </div>
  );
}
