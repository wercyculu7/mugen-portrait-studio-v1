import { useRef, useState, useCallback, useEffect } from 'react';
import { Download, Loader2, ZoomIn, ZoomOut, RotateCcw, Upload, Eye, EyeOff } from 'lucide-react';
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

const PORTRAIT_W = 206;
const PORTRAIT_H = 206;

const PORTRAIT_1 = { x: 6, y: 0 };
const PORTRAIT_2 = { x: 1926, y: 0 };

const NAME_1 = { x: 107, y: 252, w: 523, h: 143 };
const NAME_2 = { x: 2027, y: 252, w: 523, h: 143 };

// Ret2 lateral positions (name PNG aligns to these edges)
const RET2_LAT = { x: 101, y: 247 };
const RET2_LAT2 = { x: 2021, y: 247 };
const RET1_TOPO_Y = 247;

const DEFAULT_CHAR_ALIGN = { scale: 2.40, offsetX: 0, offsetY: -75 };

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

/** Trim transparent pixels from an image, returns the trimmed region as a new canvas */
function trimTransparency(img: HTMLImageElement): { canvas: HTMLCanvasElement; tx: number; ty: number } {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, c.width, c.height).data;

  let top = c.height, left = c.width, right = 0, bottom = 0;
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      if (data[(y * c.width + x) * 4 + 3] > 0) {
        if (y < top) top = y;
        if (y > bottom) bottom = y;
        if (x < left) left = x;
        if (x > right) right = x;
      }
    }
  }

  if (right < left) return { canvas: c, tx: 0, ty: 0 };

  const tw = right - left + 1;
  const th = bottom - top + 1;
  const trimmed = document.createElement('canvas');
  trimmed.width = tw;
  trimmed.height = th;
  const tctx = trimmed.getContext('2d')!;
  tctx.drawImage(c, left, top, tw, th, 0, 0, tw, th);
  return { canvas: trimmed, tx: left, ty: top };
}

/**
 * Trim only left and top transparency from a name image.
 * Keeps right and bottom space intact (relative to content bounds).
 * Returns the trimmed canvas at original pixel size.
 */
function trimNameTransparency(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, c.width, c.height).data;

  let top = c.height, left = c.width;
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      if (data[(y * c.width + x) * 4 + 3] > 0) {
        if (y < top) top = y;
        if (x < left) left = x;
      }
    }
  }

  if (top >= c.height) return c; // fully transparent

  // Keep from content start to original right/bottom edges
  const tw = c.width - left;
  const th = c.height - top;
  const trimmed = document.createElement('canvas');
  trimmed.width = tw;
  trimmed.height = th;
  const tctx = trimmed.getContext('2d')!;
  tctx.drawImage(c, left, top, tw, th, 0, 0, tw, th);
  return trimmed;
}

interface Props {
  characterImage: HTMLImageElement | null;
  characterName: string;
  className?: string;
  onCharAlignChange?: (align: { scale: number; offsetX: number; offsetY: number }) => void;
}

export function PortraitBanner9000({ characterImage, characterName, className, onCharAlignChange }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const panRef = useRef<{ pid: number; sx: number; sy: number; sl: number; st: number } | null>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const [zoom, setZoom] = useState(0.35);
  const [autoFit, setAutoFit] = useState(0.35);
  const [isPanning, setIsPanning] = useState(false);
  const [loadedLayers, setLoadedLayers] = useState<{ img: HTMLImageElement; def: LayerDef }[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('Carregando assets...');

  const [charAlign, setCharAlign] = useState({ ...DEFAULT_CHAR_ALIGN });
  const [showMoldeRosa, setShowMoldeRosa] = useState(true);

  // Notify parent of charAlign changes
  useEffect(() => {
    onCharAlignChange?.(charAlign);
  }, [charAlign, onCharAlignChange]);

  // Name offset per side
  const [nameOffsetL, setNameOffsetL] = useState({ x: 0, y: 0 });
  const [nameOffsetR, setNameOffsetR] = useState({ x: 0, y: 0 });

  // Name PNG image
  const [nameImage, setNameImage] = useState<HTMLImageElement | null>(null);
  const [nameTrimmed, setNameTrimmed] = useState<HTMLCanvasElement | null>(null);

  // Load layers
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
          setStatus('Pronto · coordenadas PSD aplicadas');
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

  // Auto-fit zoom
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

  // When nameImage changes, trim only left+top transparency (keep right/bottom)
  useEffect(() => {
    if (!nameImage) { setNameTrimmed(null); return; }
    const canvas = trimNameTransparency(nameImage);
    setNameTrimmed(canvas);
  }, [nameImage]);

  const handleNameUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => setNameImage(img);
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }, []);

  const drawCharInBox = useCallback((
    ctx: CanvasRenderingContext2D,
    boxX: number,
    boxY: number,
  ) => {
    if (!characterImage) return;

    const imgW = characterImage.naturalWidth;
    const imgH = characterImage.naturalHeight;
    const baseScale = PORTRAIT_W / imgW;
    const finalScale = baseScale * charAlign.scale;
    const drawW = imgW * finalScale;
    const drawH = imgH * finalScale;
    const drawX = boxX + (PORTRAIT_W - drawW) / 2 + charAlign.offsetX;
    const drawY = boxY + charAlign.offsetY;

    ctx.save();
    ctx.beginPath();
    ctx.rect(boxX, boxY, PORTRAIT_W, PORTRAIT_H);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(characterImage, drawX, drawY, drawW, drawH);
    ctx.restore();
  }, [characterImage, charAlign]);

  /**
   * Draw the name PNG aligned to the guide edges.
   * Left side: normal, touching ret2-lateral right edge (x:107) and ret1-topo (y:252 = NAME_1.y)
   * Right side: mirrored, touching ret2-lateral2 left edge (x:2021+6=2027 right edge) and ret1-topo
   */
  const drawNamePng = useCallback((ctx: CanvasRenderingContext2D) => {
    if (!nameTrimmed) return;

    const nw = nameTrimmed.width;
    const nh = nameTrimmed.height;

    ctx.imageSmoothingEnabled = false;

    // Left name
    {
      const drawX = NAME_1.x + nameOffsetL.x;
      const drawY = NAME_1.y + nameOffsetL.y;
      ctx.save();
      ctx.drawImage(nameTrimmed, drawX, drawY, nw, nh);
      ctx.restore();
    }

    // Right name — mirrored
    {
      const drawX = NAME_2.x + nameOffsetR.x;
      const drawY = NAME_2.y + nameOffsetR.y;
      ctx.save();
      ctx.translate(drawX + nw, drawY);
      ctx.scale(-1, 1);
      ctx.drawImage(nameTrimmed, 0, 0, nw, nh);
      ctx.restore();
    }
  }, [nameTrimmed, nameOffsetL, nameOffsetR]);

  // IDs of guide/decoration layers to skip on export
  const GUIDE_LAYER_IDS = new Set([
    'molde-preto', 'molde-rosa',
    'ret3-img', 'ret3-img2',
    'ret2-lat', 'ret2-lat2', 'ret1-topo',
    'nome-1', 'nome-2',
    'portrait-1', 'portrait-2',
  ]);

  const drawScene = useCallback((ctx: CanvasRenderingContext2D, forExport = false) => {
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.imageSmoothingEnabled = false;

    const moldeRosaLayer = loadedLayers.find(l => l.def.id === 'molde-rosa');

    if (!forExport) {
      // Preview: draw all visible layers (guides, molds, etc.)
      for (const { img, def } of loadedLayers) {
        if (def.id === 'molde-rosa') continue;

        if (def.id === 'portrait-1' || def.id === 'portrait-2') {
          if (!characterImage) ctx.drawImage(img, def.x, def.y, def.w, def.h);
          continue;
        }

        if ((def.id === 'nome-1' || def.id === 'nome-2') && nameTrimmed) continue;

        ctx.save();
        ctx.drawImage(img, def.x, def.y, def.w, def.h);
        ctx.restore();
      }
    }

    // Draw characters (both preview and export)
    if (characterImage) {
      drawCharInBox(ctx, PORTRAIT_1.x, PORTRAIT_1.y);
      drawCharInBox(ctx, PORTRAIT_2.x, PORTRAIT_2.y);
    }

    // Draw name PNG (both preview and export)
    if (nameTrimmed) {
      drawNamePng(ctx);
    }

    // Molde rosa handling
    if (moldeRosaLayer) {
      if (forExport) {
        // Export: use molde rosa as mask — erase where pink is opaque
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.drawImage(moldeRosaLayer.img, 0, 0, CANVAS_W, moldeRosaLayer.def.h);
        ctx.restore();
      } else if (showMoldeRosa) {
        ctx.save();
        ctx.globalAlpha = 0.6;
        ctx.drawImage(moldeRosaLayer.img, 0, 0, CANVAS_W, moldeRosaLayer.def.h);
        ctx.restore();
      }
    }
  }, [loadedLayers, characterImage, nameTrimmed, drawCharInBox, drawNamePng, showMoldeRosa]);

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
    const out = document.createElement('canvas');
    out.width = CANVAS_W;
    out.height = CANVAS_H;
    const ctx = out.getContext('2d', { colorSpace: 'srgb' });
    if (!ctx) return;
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

      {/* Controls: Character alignment + Name PNG */}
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
                      ctx.imageSmoothingEnabled = true;
                      ctx.imageSmoothingQuality = 'high';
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
              <Slider min={0.5} max={3} step={0.01} value={[charAlign.scale]}
                onValueChange={([v]) => setCharAlign((prev) => ({ ...prev, scale: v ?? 1 }))} />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <label className="text-sm font-medium text-foreground">Mover horizontalmente</label>
                <span className="text-xs text-muted-foreground">Esquerda / direita</span>
              </div>
              <Slider min={-150} max={150} step={1} value={[charAlign.offsetX]}
                onValueChange={([v]) => setCharAlign((prev) => ({ ...prev, offsetX: v ?? 0 }))} />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <label className="text-sm font-medium text-foreground">Mover verticalmente</label>
                <span className="text-xs text-muted-foreground">Cima / baixo</span>
              </div>
              <Slider min={-200} max={200} step={1} value={[charAlign.offsetY]}
                onValueChange={([v]) => setCharAlign((prev) => ({ ...prev, offsetY: v ?? 0 }))} />
            </div>

            {/* Buttons */}
            <div className="flex flex-wrap gap-2 pt-1">
              <Button variant="secondary" size="sm" onClick={() => setCharAlign({ ...DEFAULT_CHAR_ALIGN })}>
                Centralizar
              </Button>
              <Button
                variant={showMoldeRosa ? 'default' : 'outline'}
                size="sm"
                className="gap-1.5"
                onClick={() => setShowMoldeRosa((prev) => !prev)}
              >
                {showMoldeRosa ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                Molde Rosa
              </Button>
            </div>
          </div>
        </div>

        {/* Name PNG upload container */}
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border bg-muted/30">
            <h3 className="text-sm font-semibold text-foreground">Nome do Personagem (PNG)</h3>
            <p className="text-[11px] text-muted-foreground">Suba o PNG do nome · Esquerda normal · Direita invertido</p>
          </div>
          <div className="p-4 space-y-4">
            {/* Upload area */}
            <div className="flex gap-4 items-start">
              {nameTrimmed ? (
                <div
                  className="relative shrink-0 rounded-lg border border-border overflow-hidden"
                  style={{
                    maxWidth: 300,
                    background: 'repeating-conic-gradient(hsl(var(--muted)) 0% 25%, hsl(var(--background)) 0% 50%) 50% / 12px 12px',
                  }}
                >
                  <img
                    src={nameTrimmed.toDataURL('image/png')}
                    alt="Nome"
                    className="block max-w-[300px] h-auto"
                    style={{ imageRendering: 'pixelated' }}
                  />
                </div>
              ) : (
                <div
                  className="flex items-center justify-center rounded-lg border-2 border-dashed border-border bg-muted/10 text-muted-foreground text-xs"
                  style={{ width: 200, height: 80 }}
                >
                  Sem nome PNG
                </div>
              )}

              <div className="flex flex-col gap-2">
                <input ref={nameInputRef} type="file" accept="image/png" className="hidden" onChange={handleNameUpload} />
                <Button variant="secondary" size="sm" className="gap-1.5" onClick={() => nameInputRef.current?.click()}>
                  <Upload className="w-3.5 h-3.5" />
                  {nameImage ? 'Trocar PNG' : 'Subir PNG'}
                </Button>
                {nameImage && (
                  <Button variant="outline" size="sm" onClick={() => { setNameImage(null); setNameTrimmed(null); }}>
                    Remover
                  </Button>
                )}
                {nameTrimmed && (
                  <div className="text-[10px] text-muted-foreground">
                    {nameTrimmed.width}×{nameTrimmed.height}px
                  </div>
                )}
              </div>
            </div>

            {/* Name offset sliders */}
            {nameTrimmed && (
              <div className="grid gap-4 sm:grid-cols-2">
                {/* Left side */}
                <div className="space-y-2 rounded-lg border border-border bg-muted/10 p-3">
                  <h4 className="text-xs font-semibold text-foreground">Lado Esquerdo</h4>
                  <div>
                    <label className="text-[11px] text-muted-foreground">Horizontal</label>
                    <Slider min={-200} max={200} step={1} value={[nameOffsetL.x]}
                      onValueChange={([v]) => setNameOffsetL(p => ({ ...p, x: v ?? 0 }))} />
                  </div>
                  <div>
                    <label className="text-[11px] text-muted-foreground">Vertical</label>
                    <Slider min={-200} max={200} step={1} value={[nameOffsetL.y]}
                      onValueChange={([v]) => setNameOffsetL(p => ({ ...p, y: v ?? 0 }))} />
                  </div>
                </div>
                {/* Right side */}
                <div className="space-y-2 rounded-lg border border-border bg-muted/10 p-3">
                  <h4 className="text-xs font-semibold text-foreground">Lado Direito</h4>
                  <div>
                    <label className="text-[11px] text-muted-foreground">Horizontal</label>
                    <Slider min={-200} max={200} step={1} value={[nameOffsetR.x]}
                      onValueChange={([v]) => setNameOffsetR(p => ({ ...p, x: v ?? 0 }))} />
                  </div>
                  <div>
                    <label className="text-[11px] text-muted-foreground">Vertical</label>
                    <Slider min={-200} max={200} step={1} value={[nameOffsetR.y]}
                      onValueChange={([v]) => setNameOffsetR(p => ({ ...p, y: v ?? 0 }))} />
                  </div>
                </div>
              </div>
            )}

            <div className="rounded-lg border border-border bg-muted/20 px-4 py-3 text-sm text-muted-foreground">
              O PNG do nome é posicionado encostado nos retângulos guia (ret2-lateral + ret1-topo). No lado direito o nome é invertido horizontalmente.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
