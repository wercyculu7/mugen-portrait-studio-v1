/**
 * Hardcoded template manifests extracted from PSD files.
 * No PSD parsing needed at runtime — this IS the blueprint.
 */

export interface ManifestLayer {
  id: string;
  name: string;
  kind: 'image' | 'text';
  left: number;
  top: number;
  width: number;
  height: number;
  opacity: number; // 0–1
  visible: boolean;
  renderOrder: number;

  // Smart Object transform (if any)
  transform?: {
    a: number; b: number; c: number; d: number; tx: number; ty: number;
  };
  soWidth?: number;
  soHeight?: number;

  // Text style (if text layer)
  textDefault?: string;
  textStyle?: {
    fontSize: number;
    fontFamily: string;
    color: { r: number; g: number; b: number };
    justification: 'left' | 'center' | 'right';
  };
  /** Multi-line text with different fonts per line */
  textLines?: Array<{
    text: string;
    fontSize: number;
    fontFamily: string;
    color?: { r: number; g: number; b: number };
  }>;
  /** Whether this layer should be rendered mirrored (horizontally flipped) for MUGEN */
  mirrored?: boolean;

  // Role tags for dynamic behaviour
  role?: 'static' | 'character' | 'name' | 'difficulty' | 'status-text' | 'ability-text' | 'logo';
  /** For difficulty layers, which difficulty this represents */
  difficultyValue?: 'normal' | 'hard' | 'extreme' | 'god';
  /** Player slot (1 = left, 2 = right) */
  playerSlot?: 1 | 2;

  /** Path to a clip-mask PNG (transparent shape). Character is clipped to this shape. */
  clipMaskAsset?: string;
  /** Maximum Y coordinate — character image is clipped above this line */
  clipTopY?: number;
  /** Rotation angle in radians (applied around top-left of the layer box) */
  rotation?: number;
  /** Inset from left edge of SO space for name text centering (avoids Burst Level overlap) */
  nameInsetLeft?: number;
  /** Inset from right edge of SO space for name text centering */
  nameInsetRight?: number;
  /** Accent color for label portion of status lines (text before "=") */
  statusLabelColor?: { r: number; g: number; b: number };
}

export interface PortraitManifest {
  id: string;
  label: string;
  description: string;
  canvasWidth: number;
  canvasHeight: number;
  layers: ManifestLayer[];
  /** Cloud storage folder for layer PNGs */
  storagePath: string;
}

function computeSoTransform(
  transform: number[],
  soWidth: number,
  soHeight: number,
): ManifestLayer['transform'] {
  const [tlX, tlY, trX, trY, , , blX, blY] = transform;
  return {
    a: (trX - tlX) / soWidth,
    b: (trY - tlY) / soWidth,
    c: (blX - tlX) / soHeight,
    d: (blY - tlY) / soHeight,
    tx: tlX,
    ty: tlY,
  };
}

// ─── GROUP 9000,0 — Banner / Character Select (portrait grande) ─────────────
// Canvas: 3840×476   (PSD confirmed)
// Known layers from PSD:
//   molde rosa:        (0,0)   3840×285  — guia, não renderiza
//   molde preto:       (0,0)   3840×210  — barra preta estática
//   000 MOLDE DO NOME: (107,252) 523×143 — slot de nome esquerdo
//   000 MOLDE DO NOME: (2027,252) 523×143 — slot de nome direito
//   Retângulo layers:  guides decorativos (ignorados)

const GROUP_9000_0_LAYERS: ManifestLayer[] = [
  // Black bar background
  {
    id: 'layer-9000-molde-preto', name: 'Molde Preto', kind: 'image',
    left: 0, top: 0, width: 3840, height: 210,
    opacity: 1, visible: true, renderOrder: 1, role: 'static',
  },
  // Name mold left
  {
    id: 'layer-9000-nome-1', name: '000 MOLDE DO NOME 1', kind: 'image',
    left: 107, top: 252, width: 523, height: 143,
    opacity: 1, visible: true, renderOrder: 5, role: 'name', playerSlot: 1,
  },
  // Name mold right
  {
    id: 'layer-9000-nome-2', name: '000 MOLDE DO NOME 2', kind: 'image',
    left: 2027, top: 252, width: 523, height: 143,
    opacity: 1, visible: true, renderOrder: 5, role: 'name', playerSlot: 2,
  },
  // Name text left (rendered on top of the name mold)
  {
    id: 'layer-9000-name-text-1', name: 'Nome 1', kind: 'text',
    left: 107, top: 252, width: 523, height: 143,
    opacity: 1, visible: true, renderOrder: 6, role: 'status-text', playerSlot: 1,
    textDefault: 'CHARACTER',
    textStyle: { fontSize: 36, fontFamily: 'GillSans-CondensedBold', color: { r: 255, g: 255, b: 255 }, justification: 'center' },
  },
  // Name text right
  {
    id: 'layer-9000-name-text-2', name: 'Nome 2', kind: 'text',
    left: 2027, top: 252, width: 523, height: 143,
    opacity: 1, visible: true, renderOrder: 6, role: 'status-text', playerSlot: 2,
    textDefault: 'CHARACTER',
    textStyle: { fontSize: 36, fontFamily: 'GillSans-CondensedBold', color: { r: 255, g: 255, b: 255 }, justification: 'center' },
  },
];

// ─── GROUP 9001 — VS Screen (portrait pequeno) ─────────────────────────────

const GROUP_9001_LAYERS: ManifestLayer[] = [
  // ── Render order: back to front. Lower renderOrder = drawn first (behind) ──

  // === Level / Difficulty backgrounds (only one visible at a time) ===
  { id: 'layer-28', name: 'Normal', kind: 'image', left: 497, top: 266, width: 2140, height: 216, opacity: 1, visible: true, renderOrder: 15, role: 'difficulty', difficultyValue: 'normal' },
  { id: 'layer-29', name: 'Hard', kind: 'image', left: 499, top: 267, width: 2136, height: 213, opacity: 1, visible: false, renderOrder: 15, role: 'difficulty', difficultyValue: 'hard' },
  { id: 'layer-30', name: 'Extreme', kind: 'image', left: 498, top: 267, width: 2138, height: 215, opacity: 1, visible: false, renderOrder: 15, role: 'difficulty', difficultyValue: 'extreme' },
  { id: 'layer-31', name: 'God', kind: 'image', left: 499, top: 268, width: 2136, height: 213, opacity: 1, visible: false, renderOrder: 15, role: 'difficulty', difficultyValue: 'god' },

  // === Triangles ===
  { id: 'layer-26', name: 'Triangulo Vermelho', kind: 'image', left: 569, top: 212, width: 166, height: 324, opacity: 1, visible: true, renderOrder: 2, role: 'static', playerSlot: 1 },
  { id: 'layer-27', name: 'Triangulo Azul', kind: 'image', left: 2490, top: 212, width: 166, height: 324, opacity: 1, visible: true, renderOrder: 2, role: 'static', playerSlot: 2 },

  // === Backgrounds (behind characters) ===
  { id: 'layer-7', name: 'Fundo 1', kind: 'image', left: 101, top: 100, width: 424, height: 915, opacity: 0.749, visible: true, renderOrder: 3, role: 'static', playerSlot: 1 },
  { id: 'layer-1', name: 'Fundo 2', kind: 'image', left: 2024, top: 100, width: 425, height: 914, opacity: 0.749, visible: true, renderOrder: 3, role: 'static', playerSlot: 2 },

  // === Front of background (transparent overlay) ===
  {
    id: 'layer-8', name: 'Frente do fundo 1', kind: 'image', left: 97, top: 99, width: 427, height: 917, opacity: 0.459, visible: true, renderOrder: 4, role: 'static', playerSlot: 1,
    transform: computeSoTransform([96.6003190300633, 99.02622958733392, 523.9860207744736, 99.02622958733392, 523.9860207744736, 1015.9735730135199, 96.6003190300633, 1015.9735730135199], 896, 1189),
    soWidth: 896, soHeight: 1189,
  },
  {
    id: 'layer-2', name: 'Frente do fundo 2', kind: 'image', left: 2019, top: 102, width: 427, height: 917, opacity: 0.459, visible: true, renderOrder: 4, role: 'static', playerSlot: 2,
    transform: computeSoTransform([2019.1527648988033, 102.04031595111364, 2446.5581489852375, 102.04031595111364, 2446.5581489852375, 1019.0153917170553, 2019.1527648988033, 1019.0153917170553], 896, 1189),
    soWidth: 896, soHeight: 1189,
  },

  // === Character slots (Traçado = the character PNG goes here) ===
  // Original PSD points (rectangle, no skew)
  {
    id: 'layer-10', name: 'Traçado 1', kind: 'image', left: 80, top: 72, width: 458, height: 973, opacity: 1, visible: true, renderOrder: 5, role: 'character', playerSlot: 1,
    transform: computeSoTransform([80.09, 67.78, 538.78, 67.78, 538.78, 1049.39, 80.09, 1049.39], 475, 971),
    soWidth: 475, soHeight: 971,
    clipMaskAsset: 'molde_do_personagem', clipTopY: 210,
  },
  {
    id: 'layer-4', name: 'Traçado 2', kind: 'image', left: 2002, top: 72, width: 458, height: 973, opacity: 1, visible: true, renderOrder: 5, role: 'character', playerSlot: 2,
    transform: computeSoTransform([2002.24, 68.06, 2460.01, 68.06, 2460.01, 1049.67, 2002.24, 1049.67], 475, 971),
    soWidth: 475, soHeight: 971,
    clipMaskAsset: 'molde_do_personagem', clipTopY: 210,
  },

  // === Silver mold frame (on top of character) ===
  { id: 'layer-9', name: 'Molde prata 1', kind: 'image', left: 80, top: 70, width: 458, height: 975, opacity: 1, visible: true, renderOrder: 6, role: 'static', playerSlot: 1 },
  { id: 'layer-3', name: 'Molde prata 2', kind: 'image', left: 2002, top: 70, width: 460, height: 974, opacity: 1, visible: true, renderOrder: 6, role: 'static', playerSlot: 2 },

  // === Name box (perspective transform) ===
  {
    id: 'layer-11', name: 'Box do Nome 1', kind: 'image', left: 144, top: 165, width: 481, height: 94, opacity: 1, visible: true, renderOrder: 7, role: 'name', playerSlot: 1,
    transform: computeSoTransform([143.75209873279383, 164.92746146586975, 624.6601191789892, 220.68235294117642, 624.6601191789892, 259.6823529411765, 143.75209873279383, 203.92746146586975], 499, 39),
    soWidth: 499, soHeight: 39,
  },
  {
    id: 'layer-5', name: 'Box do Nome 2', kind: 'image', left: 2068, top: 165, width: 482, height: 92, opacity: 1, visible: true, renderOrder: 7, role: 'name', playerSlot: 2,
    transform: computeSoTransform([2067.879881228894, 164.8306631402579, 2550.087194454579, 218.93385214007787, 2550.087194454579, 257.9338521400779, 2067.879881228894, 203.8306631402579], 499, 39),
    soWidth: 499, soHeight: 39,
  },

  // === Name text (inside Box do Nome, same transform/perspective) ===
  // Offset from left edge to avoid overlapping with Burst Level text (~80px reserved)
  {
    id: 'layer-name-text-1', name: 'Nome 1', kind: 'text', left: 0, top: 0, width: 499, height: 39, opacity: 1, visible: true, renderOrder: 7.5, role: 'status-text', playerSlot: 1,
    textDefault: 'CHARACTER',
    textStyle: { fontSize: 23, fontFamily: 'GillSans-CondensedBold', color: { r: 255, g: 255, b: 255 }, justification: 'center' },
    transform: computeSoTransform([143.75209873279383, 164.92746146586975, 624.6601191789892, 220.68235294117642, 624.6601191789892, 259.6823529411765, 143.75209873279383, 203.92746146586975], 499, 39),
    soWidth: 499, soHeight: 39,
    nameInsetLeft: 50,
    nameInsetRight: 0,
  },
  {
    id: 'layer-name-text-2', name: 'Nome 2', kind: 'text', left: 0, top: 0, width: 499, height: 39, opacity: 1, visible: true, renderOrder: 7.5, role: 'status-text', playerSlot: 2,
    textDefault: 'CHARACTER',
    textStyle: { fontSize: 23, fontFamily: 'GillSans-CondensedBold', color: { r: 255, g: 255, b: 255 }, justification: 'center' },
    transform: computeSoTransform([2067.879881228894, 164.8306631402579, 2550.087194454579, 218.93385214007787, 2550.087194454579, 257.9338521400779, 2067.879881228894, 203.8306631402579], 499, 39),
    soWidth: 499, soHeight: 39,
    mirrored: true,
    nameInsetLeft: 0,
    nameInsetRight: 50,
  },

  // === Logo backgrounds ===
  {
    id: 'layer-19', name: 'Fundo do Logo 1', kind: 'image', left: 172, top: 18, width: 312, height: 178, opacity: 1, visible: true, renderOrder: 8, role: 'static', playerSlot: 1,
    transform: computeSoTransform([172, 15, 484.3824138405415, 50.168688845401164, 484.3824138405415, 213.16868884540116, 172, 178], 312, 163),
    soWidth: 312, soHeight: 163,
  },
  {
    id: 'layer-14', name: 'Fundo do Logo 2', kind: 'image', left: 2093, top: 19, width: 311, height: 178, opacity: 1, visible: true, renderOrder: 8, role: 'static', playerSlot: 2,
    transform: computeSoTransform([2093, 16, 2404.3841399379144, 51.71050337943393, 2404.3841399379144, 214.71050337943393, 2093, 179], 312, 163),
    soWidth: 312, soHeight: 163,
  },

  // === Logo slots (on top of logo backgrounds, same transform) ===
  {
    id: 'layer-logo-1', name: 'Logo 1', kind: 'image', left: 172, top: 18, width: 312, height: 178, opacity: 1, visible: true, renderOrder: 8.5, role: 'logo', playerSlot: 1,
    transform: computeSoTransform([172, 15, 484.3824138405415, 50.168688845401164, 484.3824138405415, 213.16868884540116, 172, 178], 312, 163),
    soWidth: 312, soHeight: 163,
  },
  {
    id: 'layer-logo-2', name: 'Logo 2', kind: 'image', left: 2093, top: 19, width: 311, height: 178, opacity: 1, visible: true, renderOrder: 8.5, role: 'logo', playerSlot: 2,
    transform: computeSoTransform([2093, 16, 2404.3841399379144, 51.71050337943393, 2404.3841399379144, 214.71050337943393, 2093, 179], 312, 163),
    soWidth: 312, soHeight: 163,
    mirrored: true,
  },

  // === Status area ===
  { id: 'layer-20', name: 'Fundo Status 1', kind: 'image', left: 504, top: 87, width: 167, height: 109, opacity: 1, visible: true, renderOrder: 9, role: 'static', playerSlot: 1 },
  { id: 'layer-15', name: 'Fundo Status 2', kind: 'image', left: 2424, top: 88, width: 166, height: 109, opacity: 1, visible: true, renderOrder: 9, role: 'static', playerSlot: 2 },
  { id: 'layer-21', name: 'Seta vermelho', kind: 'image', left: 619, top: 149, width: 63, height: 63, opacity: 1, visible: true, renderOrder: 10, role: 'static', playerSlot: 1 },
  { id: 'layer-16', name: 'Seta azul', kind: 'image', left: 2540, top: 149, width: 63, height: 63, opacity: 1, visible: true, renderOrder: 10, role: 'static', playerSlot: 2 },
  { id: 'layer-23', name: 'Setas e soco 1', kind: 'image', left: 464, top: 64, width: 54, height: 131, opacity: 1, visible: true, renderOrder: 11, role: 'static', playerSlot: 1 },
  { id: 'layer-18', name: 'Setas e soco 2', kind: 'image', left: 2384, top: 64, width: 53, height: 131, opacity: 1, visible: true, renderOrder: 11, role: 'static', playerSlot: 2 },

  // === Ability bars (handled programmatically via ability_bar.png) ===

  // === Text layers ===
  {
    id: 'layer-22', name: 'Lista Status 1', kind: 'text', left: 0, top: 0, width: 114, height: 66, opacity: 1, visible: true, renderOrder: 13, role: 'status-text', playerSlot: 1,
    textDefault: 'Life        = 1000\nPower  = 3000\nAttack = 100',
    textStyle: { fontSize: 14, fontFamily: 'Poppins-SemiBold', color: { r: 255, g: 255, b: 255 }, justification: 'center' },
    transform: computeSoTransform([534, 101, 648, 113.8, 648, 179.8, 534, 167], 114, 66),
    soWidth: 114, soHeight: 66,
    statusLabelColor: { r: 255, g: 0, b: 13 },
  },
  {
    id: 'layer-17', name: 'Lista Status 2', kind: 'text', left: 0, top: 0, width: 114, height: 68, opacity: 1, visible: true, renderOrder: 13, role: 'status-text', playerSlot: 2,
    textDefault: 'Life        = 1000\nPower  = 3000\nAttack = 100',
    textStyle: { fontSize: 14, fontFamily: 'Poppins-SemiBold', color: { r: 255, g: 255, b: 255 }, justification: 'center' },
    transform: computeSoTransform([2451, 100, 2565, 112.8, 2565, 180.8, 2451, 168], 114, 68),
    soWidth: 114, soHeight: 68,
    mirrored: true,
    statusLabelColor: { r: 0, g: 170, b: 255 },
  },
  {
    id: 'layer-6', name: '⚡Burst Lv 2', kind: 'text', left: 0, top: 0, width: 75, height: 57, opacity: 1, visible: true, renderOrder: 16, role: 'status-text', playerSlot: 2,
    textDefault: '⚡Burst\nLv 3',
    textStyle: { fontSize: 25, fontFamily: 'GillSans-CondensedBold', color: { r: 0, g: 0, b: 0 }, justification: 'center' },
    textLines: [
      { text: '⚡Burst', fontSize: 25, fontFamily: 'GillSans-CondensedBold', color: { r: 0, g: 0, b: 0 } },
      { text: 'Lv 3', fontSize: 40, fontFamily: 'Poppins-Black', color: { r: 51, g: 146, b: 226 } },
    ],
    // Transform derived from Box do Nome 2: TL(2067.88,164.83) TR(2550.09,218.93) BL(2067.88,203.83)
    // a=(2550.09-2067.88)/499=0.9662, b=(218.93-164.83)/499=0.1084, c=0, d=(203.83-164.83)/39=1.0
    // Position at the LEFT end of Box do Nome 2 (near TL)
    transform: { a: 0.9662, b: 0.1084, c: 0, d: 1.0, tx: 2045, ty: 155 },
    soWidth: 75, soHeight: 57,
    mirrored: true,
  },
  {
    id: 'layer-12', name: '⚡Burst Lv 1', kind: 'text', left: 0, top: 0, width: 74, height: 61, opacity: 1, visible: true, renderOrder: 16, role: 'status-text', playerSlot: 1,
    textDefault: '⚡Burst\nLv 3',
    textStyle: { fontSize: 25, fontFamily: 'GillSans-CondensedBold', color: { r: 0, g: 0, b: 0 }, justification: 'center' },
    textLines: [
      { text: '⚡Burst', fontSize: 25, fontFamily: 'GillSans-CondensedBold', color: { r: 0, g: 0, b: 0 } },
      { text: 'Lv 3', fontSize: 40, fontFamily: 'Poppins-Black', color: { r: 234, g: 59, b: 49 } },
    ],
    // Transform derived from Box do Nome 1: TL(143.75,164.93) TR(624.66,220.68) BL(143.75,203.93)
    // a=(624.66-143.75)/499=0.9638, b=(220.68-164.93)/499=0.1117, c=0, d=(203.93-164.93)/39=1.0
    // Position at the RIGHT end of Box do Nome 1 (near TR)
    transform: { a: 0.9638, b: 0.1117, c: 0, d: 1.0, tx: 122, ty: 152 },
    soWidth: 74, soHeight: 61,
  },
  // Ability text layers removed — text is now rendered programmatically on the black ability bar
];

export const PORTRAIT_MANIFESTS: Record<string, PortraitManifest> = {
  '9000': {
    id: '9000',
    label: 'Grupo 9000,0',
    description: 'Banner / Character Select — 3840×476',
    canvasWidth: 3840,
    canvasHeight: 476,
    storagePath: 'group-9000',
    layers: GROUP_9000_0_LAYERS.sort((a, b) => a.renderOrder - b.renderOrder),
  },
  '9001': {
    id: '9001',
    label: 'Grupo 9000,1',
    description: 'Portrait pequeno (VS screen) — 3840×1080',
    canvasWidth: 3840,
    canvasHeight: 1080,
    storagePath: 'group-9001',
    layers: GROUP_9001_LAYERS.sort((a, b) => a.renderOrder - b.renderOrder),
  },
};

export function getManifest(groupId: string): PortraitManifest | null {
  return PORTRAIT_MANIFESTS[groupId] ?? null;
}

export function getImageLayers(manifest: PortraitManifest): ManifestLayer[] {
  return manifest.layers.filter(l => l.kind === 'image');
}

export function getTextLayers(manifest: PortraitManifest): ManifestLayer[] {
  return manifest.layers.filter(l => l.kind === 'text');
}

export function getCharacterSlots(manifest: PortraitManifest): ManifestLayer[] {
  return manifest.layers.filter(l => l.role === 'character');
}

export function getLogoSlots(manifest: PortraitManifest): ManifestLayer[] {
  return manifest.layers.filter(l => l.role === 'logo');
}

export function getDifficultyLayers(manifest: PortraitManifest): ManifestLayer[] {
  return manifest.layers.filter(l => l.role === 'difficulty');
}
