import { useRef, useEffect, useCallback, useState } from 'react';
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { PsdInfo, PsdLayerInfo } from '@/lib/psdParser';

interface PsdCanvasRendererProps {
  psdInfo: PsdInfo;
  visibilityOverrides: Record<string, boolean>;
}

function drawLayersToCanvas(
  ctx: CanvasRenderingContext2D,
  layers: PsdLayerInfo[],
  visibilityOverrides: Record<string, boolean>
) {
  // Layers in PSD are bottom-to-top, but ag-psd returns them top-to-bottom
  // We iterate in reverse to draw bottom layers first
  const reversed = [...layers].reverse();

  for (const layer of reversed) {
    // Check visibility: override takes precedence, then original
    const isVisible = visibilityOverrides[layer.id] ?? layer.visible;
    if (!isVisible) continue;

    const alpha = layer.opacity / 100;

    if (layer.type === 'group' && layer.children) {
      // For groups, save state, apply group opacity, draw children
      ctx.save();
      ctx.globalAlpha *= alpha;
      drawLayersToCanvas(ctx, layer.children, visibilityOverrides);
      ctx.restore();
    } else if (layer.canvas && layer.hasImageData) {
      ctx.save();
      ctx.globalAlpha *= alpha;
      ctx.drawImage(layer.canvas, layer.left, layer.top);
      ctx.restore();
    }
  }
}

function hasVisiblePixels(sourceCanvas: HTMLCanvasElement): boolean {
  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = 64;
  sampleCanvas.height = 64;

  const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
  if (!sampleCtx) return false;

  sampleCtx.clearRect(0, 0, 64, 64);
  sampleCtx.drawImage(sourceCanvas, 0, 0, 64, 64);

  const { data } = sampleCtx.getImageData(0, 0, 64, 64);
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] > 0) return true;
  }

  return false;
}

export function PsdCanvasRenderer({ psdInfo, visibilityOverrides }: PsdCanvasRendererProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [autoFitZoom, setAutoFitZoom] = useState(1);

  // Calculate fit zoom on mount / resize
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateFit = () => {
      const cw = container.clientWidth - 32; // padding
      const ch = container.clientHeight - 32;
      const fitZoom = Math.min(cw / psdInfo.width, ch / psdInfo.height, 1);
      setAutoFitZoom(fitZoom);
      setZoom(fitZoom);
    };

    updateFit();
    const ro = new ResizeObserver(updateFit);
    ro.observe(container);
    return () => ro.disconnect();
  }, [psdInfo]);

  // Render layers
  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    canvas.width = psdInfo.width;
    canvas.height = psdInfo.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, psdInfo.width, psdInfo.height);

    const is16bit = psdInfo.bitDepth > 8;

    if (is16bit && psdInfo.compositeCanvas) {
      // 16-bit PSDs have corrupted layer canvases in ag-psd — use composite directly
      console.log('[PSD Render] 16-bit PSD detected, using composite (flattened) image for accurate preview');
      ctx.drawImage(psdInfo.compositeCanvas, 0, 0);
    } else {
      // 8-bit: render layer by layer
      function countCanvasLayers(layers: PsdLayerInfo[]): number {
        return layers.reduce((acc, l) => {
          const has = l.canvas && l.hasImageData ? 1 : 0;
          return acc + has + (l.children ? countCanvasLayers(l.children) : 0);
        }, 0);
      }

      const canvasLayerCount = countCanvasLayers(psdInfo.layers);

      if (canvasLayerCount > 0) {
        drawLayersToCanvas(ctx, psdInfo.layers, visibilityOverrides);
      }

      // Fallback to composite if layer render is blank
      if (!hasVisiblePixels(canvas) && psdInfo.compositeCanvas) {
        console.warn('[PSD Render] Layer render blank, using composite fallback');
        ctx.clearRect(0, 0, psdInfo.width, psdInfo.height);
        ctx.drawImage(psdInfo.compositeCanvas, 0, 0);
      } else if (canvasLayerCount === 0 && psdInfo.compositeCanvas) {
        ctx.drawImage(psdInfo.compositeCanvas, 0, 0);
      }
    }
  }, [psdInfo, visibilityOverrides]);

  useEffect(() => {
    render();
  }, [render]);

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={() => setZoom(z => Math.max(0.1, z - 0.1))}
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </Button>
          <span className="text-xs font-mono text-muted-foreground w-12 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={() => setZoom(z => Math.min(3, z + 0.1))}
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={() => setZoom(autoFitZoom)}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </Button>
        </div>
        <span className="text-xs text-muted-foreground font-mono">
          {psdInfo.width}×{psdInfo.height}px
        </span>
      </div>

      {/* Canvas Container */}
      <div
        ref={containerRef}
        className="flex-1 overflow-auto rounded-lg border border-border"
        style={{
          background: `repeating-conic-gradient(hsl(var(--muted)) 0% 25%, hsl(var(--background)) 0% 50%) 50% / 16px 16px`,
          minHeight: 300,
        }}
      >
        <div
          className="flex items-center justify-center p-4"
          style={{ minHeight: '100%' }}
        >
          <canvas
            ref={canvasRef}
            style={{
              width: psdInfo.width * zoom,
              height: psdInfo.height * zoom,
              imageRendering: zoom > 1.5 ? 'pixelated' : 'auto',
            }}
            className="shadow-lg"
          />
        </div>
      </div>
    </div>
  );
}
