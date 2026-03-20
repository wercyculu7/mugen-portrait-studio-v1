import { readPsd } from 'ag-psd';

export interface PsdLayerInfo {
  name: string;
  type: 'layer' | 'group';
  visible: boolean;
  opacity: number;
  width: number;
  height: number;
  left: number;
  top: number;
  blendMode: string;
  children?: PsdLayerInfo[];
  hasImageData: boolean;
  canvas?: HTMLCanvasElement | null;
  id: string;
  // Smart Object info
  isSmartObject: boolean;
  placedLayerTransform?: number[]; // 8 numbers: [tl_x, tl_y, tr_x, tr_y, br_x, br_y, bl_x, bl_y]
  placedLayerWidth?: number;
  placedLayerHeight?: number;
  // Text layer info
  isTextLayer: boolean;
  textContent?: string;
  textStyle?: {
    fontSize: number;
    fontFamily: string;
    color: { r: number; g: number; b: number };
    justification: string;
  };
  textTransform?: number[];
}

export interface PsdInfo {
  width: number;
  height: number;
  layers: PsdLayerInfo[];
  layerCount: number;
  colorMode: string;
  bitDepth: number;
  compositeCanvas?: HTMLCanvasElement | null;
}

let layerCounter = 0;

type LayerBounds = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

function normalizeOpacity(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 100;
  const pct = value <= 1 ? value * 100 : value <= 255 ? (value / 255) * 100 : value;
  return Math.max(0, Math.min(100, Math.round(pct)));
}

function getOwnBounds(layer: any): LayerBounds | null {
  const left = typeof layer.left === 'number' ? layer.left : 0;
  const top = typeof layer.top === 'number' ? layer.top : 0;
  const right = typeof layer.right === 'number' ? layer.right : undefined;
  const bottom = typeof layer.bottom === 'number' ? layer.bottom : undefined;

  if (typeof right === 'number' && typeof bottom === 'number' && right > left && bottom > top) {
    return { left, top, right, bottom };
  }

  if (layer.canvas?.width > 0 && layer.canvas?.height > 0) {
    return {
      left,
      top,
      right: left + layer.canvas.width,
      bottom: top + layer.canvas.height,
    };
  }

  return null;
}

function infoToBounds(info: PsdLayerInfo): LayerBounds | null {
  if (info.width <= 0 || info.height <= 0) return null;
  return {
    left: info.left,
    top: info.top,
    right: info.left + info.width,
    bottom: info.top + info.height,
  };
}

function mergeBounds(items: Array<LayerBounds | null>): LayerBounds | null {
  const valid = items.filter((item): item is LayerBounds => Boolean(item));
  if (valid.length === 0) return null;

  return valid.reduce((acc, item) => ({
    left: Math.min(acc.left, item.left),
    top: Math.min(acc.top, item.top),
    right: Math.max(acc.right, item.right),
    bottom: Math.max(acc.bottom, item.bottom),
  }));
}

function mapLayer(layer: any): PsdLayerInfo {
  const isGroup = !!(layer.children && layer.children.length > 0);
  const id = `layer-${layerCounter++}`;

  const mappedChildren = isGroup ? layer.children.map(mapLayer) : undefined;
  const ownBounds = getOwnBounds(layer);
  const childBounds = mappedChildren ? mergeBounds(mappedChildren.map(infoToBounds)) : null;
  const resolvedBounds = ownBounds ?? childBounds;

  const left = resolvedBounds?.left ?? (layer.left ?? 0);
  const top = resolvedBounds?.top ?? (layer.top ?? 0);
  const width = resolvedBounds ? Math.max(0, resolvedBounds.right - resolvedBounds.left) : 0;
  const height = resolvedBounds ? Math.max(0, resolvedBounds.bottom - resolvedBounds.top) : 0;

  // Smart Object detection
  const isSmartObject = !!(layer.placedLayer);
  const placedLayer = layer.placedLayer;

  // Text layer detection
  const isTextLayer = !!(layer.text);
  let textStyle: PsdLayerInfo['textStyle'] = undefined;
  let textContent: string | undefined = undefined;
  let textTransform: number[] | undefined = undefined;

  if (isTextLayer && layer.text) {
    textContent = layer.text.text || '';
    textTransform = layer.text.transform;

    // Extract style from first style run or overall style
    const style = layer.text.style || {};
    const font = style.font;
    const fillColor = style.fillColor;

    textStyle = {
      fontSize: style.fontSize || 24,
      fontFamily: font?.name || 'Arial',
      color: fillColor
        ? { r: Math.round((fillColor.r ?? 0) * 255), g: Math.round((fillColor.g ?? 0) * 255), b: Math.round((fillColor.b ?? 0) * 255) }
        : { r: 255, g: 255, b: 255 },
      justification: layer.text.paragraphStyle?.justification || 'left',
    };
  }

  return {
    name: layer.name || '(sem nome)',
    type: isGroup ? 'group' : 'layer',
    visible: !layer.hidden,
    opacity: normalizeOpacity(layer.opacity),
    width,
    height,
    left,
    top,
    blendMode: layer.blendMode || 'normal',
    children: mappedChildren,
    hasImageData: width > 0 && height > 0,
    canvas: layer.canvas || null,
    id,
    isSmartObject,
    placedLayerTransform: placedLayer?.transform,
    placedLayerWidth: placedLayer?.width,
    placedLayerHeight: placedLayer?.height,
    isTextLayer,
    textContent,
    textStyle,
    textTransform,
  };
}

const COLOR_MODES: Record<number, string> = {
  0: 'Bitmap',
  1: 'Grayscale',
  2: 'Indexed',
  3: 'RGB',
  4: 'CMYK',
  7: 'Multichannel',
  8: 'Duotone',
  9: 'Lab',
};

export async function parsePsdFile(file: File): Promise<PsdInfo> {
  const buffer = await file.arrayBuffer();
  layerCounter = 0;

  // Read WITH image data so we can render on canvas
  const psd = readPsd(new Uint8Array(buffer), {
    skipLayerImageData: false,
    skipCompositeImageData: false,
    skipThumbnail: true,
  });

  const layers = psd.children ? psd.children.map(mapLayer) : [];

  function countLayers(items: PsdLayerInfo[]): number {
    return items.reduce((acc, item) => {
      return acc + 1 + (item.children ? countLayers(item.children) : 0);
    }, 0);
  }

  return {
    width: psd.width,
    height: psd.height,
    layers,
    layerCount: countLayers(layers),
    colorMode: COLOR_MODES[psd.colorMode ?? 3] || 'Unknown',
    bitDepth: psd.bitsPerChannel ?? 8,
    compositeCanvas: psd.canvas || null,
  };
}
