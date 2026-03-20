import type { PsdLayerInfo } from '@/lib/psdParser';

export interface PortraitLayerImage {
  element: HTMLImageElement;
  width: number;
  height: number;
  source: 'cloud' | 'local';
  objectUrl?: string;
}

export type LayerImageMap = Record<string, PortraitLayerImage>;

export interface PortraitRenderPlanItem {
  id: string;
  name: string;
  kind: 'image' | 'text';
  opacity: number;
  left: number;
  top: number;
  width: number;
  height: number;
  source?: CanvasImageSource;
  sourceWidth?: number;
  sourceHeight?: number;
  previewUrl?: string;
  transform?: {
    a: number;
    b: number;
    c: number;
    d: number;
    tx: number;
    ty: number;
  };
  text?: string;
  textStyle?: PsdLayerInfo['textStyle'];
}

const canvasPreviewCache = new WeakMap<HTMLCanvasElement, string>();

export function normalizeLayerName(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function flattenLayers(layers: PsdLayerInfo[]): PsdLayerInfo[] {
  const result: PsdLayerInfo[] = [];

  for (const layer of layers) {
    result.push(layer);
    if (layer.children) {
      result.push(...flattenLayers(layer.children));
    }
  }

  return result;
}

export function getLayerPersistKey(layer: PsdLayerInfo) {
  const raw = [
    normalizeLayerName(layer.name),
    layer.left,
    layer.top,
    layer.width,
    layer.height,
    layer.isSmartObject ? 'so' : 'img',
    layer.isTextLayer ? 'txt' : 'art',
  ].join('_');

  return raw
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, 160);
}

export function mapStoredFilesToLayerIds(
  layers: PsdLayerInfo[],
  fileNames: string[],
): Record<string, string> {
  const lookup = new Map<string, string>();

  for (const layer of layers) {
    lookup.set(layer.id, layer.id);
    lookup.set(getLayerPersistKey(layer), layer.id);
  }

  const resolved: Record<string, string> = {};

  for (const fileName of fileNames) {
    const key = fileName.replace(/\.png$/i, '');
    const layerId = lookup.get(key);

    if (layerId && !resolved[layerId]) {
      resolved[layerId] = fileName;
    }
  }

  return resolved;
}

function getCanvasPreviewUrl(canvas: HTMLCanvasElement) {
  const cached = canvasPreviewCache.get(canvas);
  if (cached) return cached;

  const url = canvas.toDataURL('image/png');
  canvasPreviewCache.set(canvas, url);
  return url;
}

function shouldRenderLayer(
  layer: PsdLayerInfo,
  images: LayerImageMap,
  textOverrides: Record<string, string>,
  visibility: Record<string, boolean>,
) {
  if (visibility[layer.id] === false) return false;

  const hasImage = Boolean(images[layer.id]);
  const hasCanvasFallback = Boolean(layer.canvas && layer.hasImageData);
  const hasText = Boolean(layer.isTextLayer && textOverrides[layer.id]?.trim());

  if (layer.type === 'group') return true;
  return layer.visible || hasImage || hasCanvasFallback || hasText;
}

function buildImagePlanItem(
  layer: PsdLayerInfo,
  opacity: number,
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  previewUrl?: string,
): PortraitRenderPlanItem {
  if (
    layer.isSmartObject &&
    layer.placedLayerTransform &&
    layer.placedLayerTransform.length >= 8 &&
    layer.placedLayerWidth &&
    layer.placedLayerHeight
  ) {
    const [tlX, tlY, trX, trY, , , blX, blY] = layer.placedLayerTransform;
    const a = (trX - tlX) / layer.placedLayerWidth;
    const b = (trY - tlY) / layer.placedLayerWidth;
    const c = (blX - tlX) / layer.placedLayerHeight;
    const d = (blY - tlY) / layer.placedLayerHeight;

    return {
      id: layer.id,
      name: layer.name,
      kind: 'image',
      opacity,
      left: 0,
      top: 0,
      width: layer.placedLayerWidth,
      height: layer.placedLayerHeight,
      source,
      sourceWidth,
      sourceHeight,
      previewUrl,
      transform: { a, b, c, d, tx: tlX, ty: tlY },
    };
  }

  return {
    id: layer.id,
    name: layer.name,
    kind: 'image',
    opacity,
    left: layer.left,
    top: layer.top,
    width: layer.width > 0 ? layer.width : sourceWidth,
    height: layer.height > 0 ? layer.height : sourceHeight,
    source,
    sourceWidth,
    sourceHeight,
    previewUrl,
  };
}

export function buildPortraitRenderPlan(
  layers: PsdLayerInfo[],
  images: LayerImageMap,
  textOverrides: Record<string, string>,
  visibility: Record<string, boolean>,
): PortraitRenderPlanItem[] {
  const plan: PortraitRenderPlanItem[] = [];

  function visit(items: PsdLayerInfo[], parentOpacity = 1) {
    for (const layer of [...items].reverse()) {
      if (!shouldRenderLayer(layer, images, textOverrides, visibility)) continue;

      const opacity = parentOpacity * ((layer.opacity ?? 100) / 100);

      if (layer.type === 'group' && layer.children) {
        visit(layer.children, opacity);
        continue;
      }

      const uploadedImage = images[layer.id];
      if (uploadedImage) {
        plan.push(
          buildImagePlanItem(
            layer,
            opacity,
            uploadedImage.element,
            uploadedImage.width,
            uploadedImage.height,
            uploadedImage.objectUrl || uploadedImage.element.currentSrc || uploadedImage.element.src,
          ),
        );
        continue;
      }

      if (layer.canvas && layer.hasImageData) {
        plan.push(
          buildImagePlanItem(
            layer,
            opacity,
            layer.canvas,
            layer.canvas.width,
            layer.canvas.height,
            getCanvasPreviewUrl(layer.canvas),
          ),
        );
        continue;
      }

      const text = textOverrides[layer.id]?.trim();
      if (layer.isTextLayer && text) {
        plan.push({
          id: layer.id,
          name: layer.name,
          kind: 'text',
          opacity,
          left: layer.left,
          top: layer.top,
          width: layer.width,
          height: layer.height,
          text,
          textStyle: layer.textStyle,
        });
      }
    }
  }

  visit(layers);
  return plan;
}

export function drawPortraitRenderPlanToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  plan: PortraitRenderPlanItem[],
) {
  ctx.clearRect(0, 0, width, height);

  for (const item of plan) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, item.opacity));

    if (item.kind === 'image' && item.source) {
      if (item.transform) {
        ctx.transform(
          item.transform.a,
          item.transform.b,
          item.transform.c,
          item.transform.d,
          item.transform.tx,
          item.transform.ty,
        );
        ctx.drawImage(
          item.source,
          0,
          0,
          item.sourceWidth ?? item.width,
          item.sourceHeight ?? item.height,
          0,
          0,
          item.width,
          item.height,
        );
      } else {
        ctx.drawImage(item.source, item.left, item.top, item.width, item.height);
      }
    }

    if (item.kind === 'text' && item.text) {
      const style = item.textStyle;
      const fontSize = style?.fontSize || 24;
      const fontFamily = style?.fontFamily || 'Arial';
      const color = style?.color || { r: 255, g: 255, b: 255 };
      const justification = style?.justification || 'left';

      ctx.font = `${fontSize}px "${fontFamily}", Arial, sans-serif`;
      ctx.fillStyle = `rgb(${color.r}, ${color.g}, ${color.b})`;
      ctx.textBaseline = 'top';
      ctx.textAlign = justification === 'center' ? 'center' : justification === 'right' ? 'right' : 'left';

      const textX = justification === 'center'
        ? item.left + item.width / 2
        : justification === 'right'
          ? item.left + item.width
          : item.left;

      ctx.fillText(item.text, textX, item.top);
    }

    ctx.restore();
  }
}
