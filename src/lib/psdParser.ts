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

function mapLayer(layer: any): PsdLayerInfo {
  const isGroup = !!(layer.children && layer.children.length > 0);
  const id = `layer-${layerCounter++}`;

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
    opacity: Math.round(((layer.opacity ?? 255) / 255) * 100),
    width: (layer.right ?? 0) - (layer.left ?? 0),
    height: (layer.bottom ?? 0) - (layer.top ?? 0),
    left: layer.left ?? 0,
    top: layer.top ?? 0,
    blendMode: layer.blendMode || 'normal',
    children: isGroup ? layer.children.map(mapLayer) : undefined,
    hasImageData: ((layer.right ?? 0) - (layer.left ?? 0)) > 0 && ((layer.bottom ?? 0) - (layer.top ?? 0)) > 0,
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
