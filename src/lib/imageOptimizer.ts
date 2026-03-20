/**
 * Image Optimizer — reduz peso de PNGs antes de enviar ao Photopea
 * Usa Canvas API para redimensionar mantendo proporção e qualidade
 */

export interface OptimizeResult {
  buffer: ArrayBuffer;
  originalSize: number;
  optimizedSize: number;
  width: number;
  height: number;
  wasResized: boolean;
}

const MAX_SIZE_BYTES = 8 * 1024 * 1024; // 8MB
const MAX_DIMENSION = 2048;

/**
 * Carrega um ArrayBuffer como HTMLImageElement
 */
function loadImage(buffer: ArrayBuffer): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const blob = new Blob([buffer]);
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Falha ao carregar imagem para otimização'));
    };
    img.src = url;
  });
}

/**
 * Renderiza imagem no canvas com dimensões específicas e retorna como ArrayBuffer PNG
 */
function canvasToBuffer(
  img: HTMLImageElement,
  width: number,
  height: number
): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      reject(new Error('Canvas 2D não suportado'));
      return;
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Falha ao gerar blob PNG'));
          return;
        }
        blob.arrayBuffer().then(resolve).catch(reject);
      },
      'image/png'
    );
  });
}

/**
 * Calcula dimensões respeitando o limite máximo e proporção
 */
function fitDimensions(
  w: number,
  h: number,
  maxDim: number
): { width: number; height: number } {
  if (w <= maxDim && h <= maxDim) return { width: w, height: h };
  const ratio = Math.min(maxDim / w, maxDim / h);
  return {
    width: Math.round(w * ratio),
    height: Math.round(h * ratio),
  };
}

/**
 * Otimiza uma imagem (ArrayBuffer) para ficar dentro do limite de 8MB
 * Reduz progressivamente a resolução se necessário, mantendo proporção
 */
export async function optimizeImage(buffer: ArrayBuffer): Promise<OptimizeResult> {
  const originalSize = buffer.byteLength;

  const img = await loadImage(buffer);
  const origW = img.naturalWidth;
  const origH = img.naturalHeight;

  // Primeiro: redimensionar se excede dimensão máxima
  let { width, height } = fitDimensions(origW, origH, MAX_DIMENSION);
  let wasResized = width !== origW || height !== origH;

  // Se já está dentro do limite de tamanho e dimensões, retorna original
  if (!wasResized && originalSize <= MAX_SIZE_BYTES) {
    return {
      buffer,
      originalSize,
      optimizedSize: originalSize,
      width: origW,
      height: origH,
      wasResized: false,
    };
  }

  // Renderiza com as dimensões ajustadas
  let result = await canvasToBuffer(img, width, height);

  // Se ainda excede 8MB, reduz progressivamente (90%, 80%, 70%... até 30%)
  let scale = 0.9;
  while (result.byteLength > MAX_SIZE_BYTES && scale >= 0.3) {
    const newW = Math.round(width * scale);
    const newH = Math.round(height * scale);
    if (newW < 64 || newH < 64) break; // não reduzir abaixo de 64px
    result = await canvasToBuffer(img, newW, newH);
    width = newW;
    height = newH;
    wasResized = true;
    scale -= 0.1;
  }

  return {
    buffer: result,
    originalSize,
    optimizedSize: result.byteLength,
    width,
    height,
    wasResized,
  };
}

/**
 * Formata bytes para exibição legível
 */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
