import { useRef, useState, useCallback, useEffect } from 'react';
import { Download, Loader2, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { cn } from '@/lib/utils';

import moldeDoNomePng from '@/assets/9000/molde_do_nome.png';
import moldePreto from '@/assets/9000/molde_preto.png';
import moldeRosa from '@/assets/9000/molde_rosa.png';
import ret1TopoPng from '@/assets/9000/retangulo_1_topo.png';
import ret2LateralPng from '@/assets/9000/retangulo_2_lateral.png';
import ret2Lateral2Png from '@/assets/9000/retangulo_2_lateral_2.png';
import ret3ImagemPng from '@/assets/9000/retangulo_3_imagem.png';
import ret3Imagem2Png from '@/assets/9000/retangulo_3_imagem_2.png';
import portraitSlotPng from '@/assets/9000/portrait_slot.png';

const CANVAS_W = 3840;
const CANVAS_H = 476;

// Portrait box size from PSD
const PORTRAIT_W = 206;
const PORTRAIT_H = 206;

// PSD positions for portrait slots
const PORTRAIT_1 = { x: 6, y: 0 };
const PORTRAIT_2 = { x: 1926, y: 0 };

// Name mold positions
const NAME_1 = { x: 107, y: 252, w: 523, h: 143 };
const NAME_2 = { x: 2027, y: 252, w: 523, h: 143 };

// Default alignment for 206x206 portrait box
const DEFAULT_CHAR_ALIGN = { scale: 1.60, offsetX: 0, offsetY: -50 };
const RESET_CHAR_ALIGN = { scale: 1, offsetX: 0, offsetY: 0 };

interface LayerDef {
  id: string;
  src: string;
  x: number;
  y: number;
  w: number;
  h: number;
  order: number;
  hidden?: boolean;
}

const ALL_LAYERS: LayerDef[] = [
  { id: 'molde-preto', src: moldePreto, x: 0, y: 0, w: 3840, h: 210, order: 1 },
  { id: 'ret3-img', src: ret3ImagemPng, x: 0, y: 0, w: 7, h: 206, order: 2 },
  { id: 'portrait-1', src: portraitSlotPng, x: 6, y: 0, w: 206, h: 206, order: 3 },
  { id: 'ret3-img2', src: ret3Imagem2Png, x: 1919, y: 0, w: 7, h: 206, order: 4 },
  { id: 'portrait-2', src: portraitSlotPng, x: 1926, y: 0, w: 206, h: 206, order: 5 },
  { id: 'ret2-lat', src: ret2LateralPng, x: 101, y: 247, w: 6, h: 241, order: 6 },
  { id: 'ret1-topo', src: ret1TopoPng, x: 106, y: 247, w: 3734, h: 5, order: 7 },
  { id: 'ret2-lat2', src: ret2Lateral2Png, x: 2021, y: 247, w: 6, h: 241, order: 8 },
  { id: 'nome-1', src: moldeDoNomePng, x: 107, y: 252, w: 523, h: 143, order: 9 },
  { id: 'nome-2', src: moldeDoNomePng, x: 2027, y: 252, w: 523, h: 143, order: 10 },
  { id: 'molde-rosa', src: moldeRosa, x: 0, y: 0, w: 3840, h: 285, order: 11, hidden: true },
];

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed: ${src}`));
    img.src = src;
  });
}

interface Props {
  characterImage: HTMLImageElement | null;
  characterName: string;
  className?: string;
}

export function PortraitBanner9000({ characterImage, characterName, className }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const panRef = useRef<{ pid: number; sx: number; sy: number; sl: number; st: number } | null>(null);

  const [zoom, setZoom] = useState(0.35);
  const [autoFit, setAutoFit] = useState(0.35);
  const [isPanning, setIsPanning] = useState(false);
  const [loadedLayers, setLoadedLayers] = useState<{ img: HTMLImageElement; def: LayerDef }[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('Carregando assets...');

  // Character alignment for the 206x206 portrait box
  const [charAlign, setCharAlign] = useState({ ...DEFAULT_CHAR_ALIGN });

  // Name text input
  const [nameText, setNameText] = useState('');

  // Use shared name if provided
  const displayName = nameText || characterName;

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const results = await Promise.all(
          ALL_LAYERS.map(async (def) => {
            const img = await loadImg(def.src);
            return { img, def };
          }),
        );
        if (!cancelled) {
          setLoadedLayers(results.sort((a, b) => a.def.order - b.def.order));
          setStatus(`Pronto · coordenadas PSD aplicadas`);
        }
      } catch {
        if (!cancelled) setStatus('Erro ao carregar assets');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const fit = Math.min(el.clientWidth / CANVAS_W, 1);
      setAutoFit(fit);
      setZoom((prev) => (prev === 0.35 ? fit : prev));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /**
   * Draw character image into a portrait box at the given PSD position.
   * The character is drawn at its original size, aligned to the top, clipped to 206x206.
   */
  const drawCharInBox = useCallback((
    ctx: CanvasRenderingContext2D,
    boxX: number,
    boxY: number,
  ) => {
    if (!characterImage) return;

    const imgW = characterImage.naturalWidth;
    const imgH = characterImage.naturalHeight;

    // Scale: fit width to 206px by default, then apply user scale
    const baseScale = PORTRAIT_W / imgW;
    const finalScale = baseScale * charAlign.scale;

    const drawW = imgW * finalScale;
    const drawH = imgH * finalScale;

    // Center horizontally within the box + user offsetX
    const drawX = boxX + (PORTRAIT_W - drawW) / 2 + charAlign.offsetX;
    // Align to top + user offsetY
    const drawY = boxY + charAlign.offsetY;

    ctx.save();
    ctx.beginPath();
    ctx.rect(boxX, boxY, PORTRAIT_W, PORTRAIT_H);
    ctx.clip();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(characterImage, drawX, drawY, drawW, drawH);
    ctx.restore();
  }, [characterImage, charAlign]);

  const drawScene = useCallback((ctx: CanvasRenderingContext2D, forExport = false) => {
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.imageSmoothingEnabled = false;

    for (const { img, def } of loadedLayers) {
      if (def.hidden) continue;

      // Skip portrait slot placeholders — we draw the real character instead
      if (def.id === 'portrait-1' || def.id === 'portrait-2') {
        if (!forExport) {
          // Draw the red placeholder only if no character
          if (!characterImage) {
            ctx.drawImage(img, def.x, def.y, def.w, def.h);
          }
        }
        continue;
      }

      ctx.save();
      ctx.drawImage(img, def.x, def.y, def.w, def.h);
      ctx.restore();
    }

    // Draw character in both portrait boxes (same orientation, no mirror)
    if (characterImage) {
      drawCharInBox(ctx, PORTRAIT_1.x, PORTRAIT_1.y);
      drawCharInBox(ctx, PORTRAIT_2.x, PORTRAIT_2.y);
    }

    // Draw name text
    if (displayName) {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.font = '48px "GillSans-CondensedBold", Arial, sans-serif';
      ctx.textBaseline = 'middle';

      // Left name — normal, aligned to left edge (near ret2-lat at x:101)
      {
        const cx = NAME_1.x + NAME_1.w / 2;
        const cy = NAME_1.y + NAME_1.h / 2;
        ctx.save();
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.9)';
        ctx.lineWidth = 5;
        ctx.lineJoin = 'round';
        ctx.strokeText(displayName, cx, cy);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(displayName, cx, cy);
        ctx.restore();
      }

      // Right name — mirrored (inverted text)
      {
        const cx = NAME_2.x + NAME_2.w / 2;
        const cy = NAME_2.y + NAME_2.h / 2;
        ctx.save();
        ctx.textAlign = 'center';
        ctx.translate(cx, cy);
        ctx.scale(-1, 1);
        ctx.translate(-cx, -cy);
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.9)';
        ctx.lineWidth = 5;
        ctx.lineJoin = 'round';
        ctx.strokeText(displayName, cx, cy);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(displayName, cx, cy);
        ctx.restore();
      }

      ctx.restore();
    }
  }, [loadedLayers, characterImage, displayName, drawCharInBox]);

  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = CANVAS_W;
    canvas.height = CANVAS_H;
    const ctx = canvas.getContext('2d', { colorSpace: 'srgb' });
    if (!ctx) return;
    drawScene(ctx);
  }, [drawScene]);

  useEffect(() => { render(); }, [render]);

  const applyZoom = useCallback((next: number) => {
    const viewport = containerRef.current;
    const clamped = Math.max(0.05, Math.min(3, next));
    if (!viewport) { setZoom(clamped); return; }
    const focusX = viewport.scrollLeft + viewport.clientWidth / 2;
    const canvasX = focusX / Math.max(zoom, 0.0001);
    setZoom(clamped);
    requestAnimationFrame(() => {
      const v = containerRef.current;
      if (v) v.scrollLeft = Math.max(canvasX * clamped - v.clientWidth / 2, 0);
    });
  }, [zoom]);

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const v = containerRef.current;
    if (!v) return;
    panRef.current = { pid: e.pointerId, sx: e.clientX, sy: e.clientY, sl: v.scrollLeft, st: v.scrollTop };
    setIsPanning(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
  }, []);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const v = containerRef.current;
    const p = panRef.current;
    if (!v || !p || p.pid !== e.pointerId) return;
    v.scrollLeft = p.sl - (e.clientX - p.sx);
    v.scrollTop = p.st - (e.clientY - p.sy);
  }, []);

  const handlePointerEnd = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (panRef.current?.pid !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    panRef.current = null;
    setIsPanning(false);
  }, []);

  const handleWheel = useCallback((e: React.WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    applyZoom(zoom + (e.deltaY < 0 ? 0.1 : -0.1));
  }, [applyZoom, zoom]);

  const handleExport = useCallback(() => {
    const SUPERSAMPLE = 2;
    const out = document.createElement('canvas');
    out.width = CANVAS_W * SUPERSAMPLE;
    out.height = CANVAS_H * SUPERSAMPLE;
    const ctx = out.getContext('2d', { colorSpace: 'srgb' });
    if (!ctx) return;
    ctx.scale(SUPERSAMPLE, SUPERSAMPLE);
    drawScene(ctx, true);
    out.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'portrait-9000-export.png';
      a.click();
      URL.revokeObjectURL(url);
      setStatus(`PNG exportado em ${out.width}×${out.height}px`);
    }, 'image/png');
  }, [drawScene]);

  const previewW = Math.max(Math.round(CANVAS_W * zoom), 1);
  const previewH = Math.max(Math.round(CANVAS_H * zoom), 1);

  // Character preview for the controls panel (206x206 scaled down)
  const CHAR_PREVIEW_SIZE = 206;

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      {/* Status + Export bar */}
      <div className="rounded-xl border border-border bg-card px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          {loading ? (
            <Loader2 className="w-4 h-4 text-primary animate-spin" />
          ) : (
            <div className="w-2 h-2 rounded-full bg-primary" />
          )}
          <span className="text-xs text-muted-foreground">{status}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-muted-foreground font-mono">{CANVAS_W}×{CANVAS_H}</span>
          <Button onClick={handleExport} disabled={loading} size="sm" className="gap-1.5 text-xs">
            <Download className="w-3.5 h-3.5" />
            Exportar PNG
          </Button>
        </div>
      </div>

      {/* Preview canvas */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Preview — Grupo 9000,0</h3>
            <p className="text-[11px] text-muted-foreground">Coordenadas exatas do PSD · {CANVAS_W}×{CANVAS_H}</p>
          </div>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => applyZoom(zoom - 0.1)}>
              <ZoomOut className="w-3.5 h-3.5" />
            </Button>
            <button
              onClick={() => applyZoom(1)}
              className="text-xs font-mono text-muted-foreground w-12 text-center hover:text-foreground transition-colors"
            >
              {Math.round(zoom * 100)}%
            </button>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => applyZoom(zoom + 0.1)}>
              <ZoomIn className="w-3.5 h-3.5" />
            </Button>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => applyZoom(autoFit)}>
              <RotateCcw className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        <div
          ref={containerRef}
          className="overflow-auto touch-none"
          onWheel={handleWheel}
          style={{
            background: 'repeating-conic-gradient(#c8c8c8 0% 25%, #e8e8e8 0% 50%) 50% / 16px 16px',
            minHeight: 160,
            height: Math.max(previewH, 160),
          }}
        >
          {loading ? (
            <div className="flex min-h-[160px] flex-col items-center justify-center gap-3 text-muted-foreground">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
              <span className="text-sm">Carregando assets...</span>
            </div>
          ) : (
            <div className="relative" style={{ width: previewW, height: previewH }}>
              <canvas
                ref={canvasRef}
                className={cn('block origin-top-left select-none', isPanning ? 'cursor-grabbing' : 'cursor-grab')}
                style={{ width: previewW, height: previewH, imageRendering: 'pixelated' }}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerEnd}
                onPointerCancel={handlePointerEnd}
              />
            </div>
          )}
        </div>
      </div>

      {/* Controls: Character alignment + Name */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Character alignment container */}
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border bg-muted/30">
            <h3 className="text-sm font-semibold text-foreground">Personagem — Portrait 206×206</h3>
            <p className="text-[11px] text-muted-foreground">Puxa automaticamente o PNG do compositor 9001</p>
          </div>
          <div className="p-4 space-y-4">
            {/* Character preview + info side by side */}
            <div className="flex gap-4">
              {/* Square preview on the left */}
              <div
                className="relative shrink-0 rounded-lg border border-border overflow-hidden"
                style={{
                  width: CHAR_PREVIEW_SIZE,
                  height: CHAR_PREVIEW_SIZE,
                  background: 'repeating-conic-gradient(hsl(var(--muted)) 0% 25%, hsl(var(--background)) 0% 50%) 50% / 12px 12px',
                }}
              >
                {characterImage ? (
                  <canvas
                    width={PORTRAIT_W}
                    height={PORTRAIT_H}
                    className="w-full h-full"
                    style={{ imageRendering: 'pixelated' }}
                    ref={(el) => {
                      if (!el || !characterImage) return;
                      const ctx = el.getContext('2d', { colorSpace: 'srgb' });
                      if (!ctx) return;
                      ctx.clearRect(0, 0, PORTRAIT_W, PORTRAIT_H);
                      ctx.imageSmoothingEnabled = false;

                      const imgW = characterImage.naturalWidth;
                      const imgH = characterImage.naturalHeight;
                      const baseScale = PORTRAIT_W / imgW;
                      const finalScale = baseScale * charAlign.scale;
                      const drawW = imgW * finalScale;
                      const drawH = imgH * finalScale;
                      const drawX = (PORTRAIT_W - drawW) / 2 + charAlign.offsetX;
                      const drawY = charAlign.offsetY;

                      ctx.beginPath();
                      ctx.rect(0, 0, PORTRAIT_W, PORTRAIT_H);
                      ctx.clip();
                      ctx.drawImage(characterImage, drawX, drawY, drawW, drawH);
                    }}
                  />
                ) : (
                  <div className="flex items-center justify-center h-full text-xs text-muted-foreground">
                    Sem personagem
                  </div>
                )}
              </div>

              {/* Info boxes stacked vertically on the right */}
              <div className="flex flex-col gap-2 flex-1 justify-center">
                <div className="rounded-lg border border-border bg-muted/20 px-3 py-2">
                  <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Zoom</div>
                  <div className="text-sm font-medium text-foreground">{charAlign.scale.toFixed(2)}x</div>
                </div>
                <div className="rounded-lg border border-border bg-muted/20 px-3 py-2">
                  <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Offset X</div>
                  <div className="text-sm font-medium text-foreground">{Math.round(charAlign.offsetX)} px</div>
                </div>
                <div className="rounded-lg border border-border bg-muted/20 px-3 py-2">
                  <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Offset Y</div>
                  <div className="text-sm font-medium text-foreground">{Math.round(charAlign.offsetY)} px</div>
                </div>
              </div>
            </div>

            {/* Sliders */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <label className="text-sm font-medium text-foreground">Zoom</label>
                <span className="text-xs text-muted-foreground">Aumenta ou diminui</span>
              </div>
              <Slider
                min={0.5}
                max={3}
                step={0.01}
                value={[charAlign.scale]}
                onValueChange={([v]) => setCharAlign((prev) => ({ ...prev, scale: v ?? 1 }))}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <label className="text-sm font-medium text-foreground">Mover horizontalmente</label>
                <span className="text-xs text-muted-foreground">Esquerda / direita</span>
              </div>
              <Slider
                min={-150}
                max={150}
                step={1}
                value={[charAlign.offsetX]}
                onValueChange={([v]) => setCharAlign((prev) => ({ ...prev, offsetX: v ?? 0 }))}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <label className="text-sm font-medium text-foreground">Mover verticalmente</label>
                <span className="text-xs text-muted-foreground">Cima / baixo</span>
              </div>
              <Slider
                min={-200}
                max={200}
                step={1}
                value={[charAlign.offsetY]}
                onValueChange={([v]) => setCharAlign((prev) => ({ ...prev, offsetY: v ?? 0 }))}
              />
            </div>

            {/* Buttons */}
            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setCharAlign({ ...DEFAULT_CHAR_ALIGN })}
              >
                Centralizar
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCharAlign({ ...RESET_CHAR_ALIGN })}
              >
                Resetar posição
              </Button>
            </div>
          </div>
        </div>

        {/* Name container */}
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border bg-muted/30">
            <h3 className="text-sm font-semibold text-foreground">Nome do Personagem</h3>
            <p className="text-[11px] text-muted-foreground">Esquerda normal · Direita invertido</p>
          </div>
          <div className="p-4 space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">Nome</label>
              <input
                type="text"
                value={nameText}
                onChange={(e) => setNameText(e.target.value)}
                placeholder={characterName || 'Digite o nome...'}
                className="w-full rounded-lg border border-border bg-muted/20 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
              />
            </div>

            <div className="rounded-lg border border-border bg-muted/20 px-4 py-3 text-sm text-muted-foreground">
              O nome aparece dentro dos moldes azuis (523×143). No lado esquerdo fica normal, no lado direito o texto é invertido horizontalmente.
            </div>

            {/* Name preview */}
            <div className="space-y-2">
              <div className="text-xs text-muted-foreground font-medium">Preview dos nomes:</div>
              <div className="flex gap-3">
                <div className="flex-1 rounded-lg border border-border bg-muted/10 px-3 py-2 text-center">
                  <div className="text-[10px] text-muted-foreground mb-1">Esquerdo (normal)</div>
                  <div className="text-sm font-bold text-foreground truncate">
                    {displayName || '—'}
                  </div>
                </div>
                <div className="flex-1 rounded-lg border border-border bg-muted/10 px-3 py-2 text-center">
                  <div className="text-[10px] text-muted-foreground mb-1">Direito (invertido)</div>
                  <div className="text-sm font-bold text-foreground truncate" style={{ transform: 'scaleX(-1)' }}>
                    {displayName || '—'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
