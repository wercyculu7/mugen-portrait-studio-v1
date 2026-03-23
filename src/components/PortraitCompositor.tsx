import { useRef, useState, useCallback, useEffect, useMemo } from 'react';
import {
  Upload, Download, AlertCircle, Loader2,
  ZoomIn, ZoomOut, RotateCcw, Eye, EyeOff,
  ChevronDown, ChevronRight, Layers, Type, Shield, SlidersHorizontal,
  Hand, Save, Gamepad2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Slider } from '@/components/ui/slider';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import {
  type PortraitManifest,
  type ManifestLayer,
  getCharacterSlots,
  getLogoSlots,
  getDifficultyLayers,
} from '@/lib/portraitManifest';
import tracado1Png from '@/assets/tracado_1.png';
import moldePng from '@/assets/molde_do_personagem.png';
import moldeOverlay01 from '@/assets/molde_overlay_01.png';
import moldeOverlay02 from '@/assets/molde_overlay_02.png';
import moldeOverlay03 from '@/assets/molde_overlay_03.png';
import moldeOverlay04 from '@/assets/molde_overlay_04.png';
import moldeOverlay05 from '@/assets/molde_overlay_05.png';
import moldeOverlay06 from '@/assets/molde_overlay_06.png';
import abilityBarPng from '@/assets/ability_bar.png';

// --- Base icons ---
import iconFire from '@/assets/icons/type-fire.png';
import iconIce from '@/assets/icons/type-ice.png';
import iconThunder from '@/assets/icons/type-thunder.png';
import iconWind from '@/assets/icons/type-wind.png';
import iconAqua from '@/assets/icons/type-aqua.png';
import iconDark from '@/assets/icons/type-dark.png';
import iconLight from '@/assets/icons/type-light.png';
import iconSpirit from '@/assets/icons/type-spirit.png';
import iconEdge from '@/assets/icons/type-edge.png';
import iconRanger from '@/assets/icons/type-ranger.png';
import iconBrawler from '@/assets/icons/type-brawler.png';
import iconPsycho from '@/assets/icons/type-psycho.png';
import iconSpeed from '@/assets/icons/type-speed.png';
import iconGuard from '@/assets/icons/type-guard.png';
import iconFlux from '@/assets/icons/type-flux.png';
// --- Extra icons ---
import iconNature from '@/assets/icons/type-nature.png';
import iconPoison from '@/assets/icons/type-poison.png';
import iconEarth from '@/assets/icons/type-earth.png';
import iconSolar from '@/assets/icons/type-solar.png';
import iconLunar from '@/assets/icons/type-lunar.png';
import iconCosmic from '@/assets/icons/type-cosmic.png';
import iconBio from '@/assets/icons/type-bio.png';
import iconToxic from '@/assets/icons/type-toxic.png';
import iconFrost from '@/assets/icons/type-frost.png';
import iconHellfire from '@/assets/icons/type-hellfire.png';
import iconTech from '@/assets/icons/type-tech.png';
import iconArcane from '@/assets/icons/type-arcane.png';
import iconEnergy from '@/assets/icons/type-energy.png';
import iconMind from '@/assets/icons/type-mind.png';
import iconStealth from '@/assets/icons/type-stealth.png';
import iconVital from '@/assets/icons/type-vital.png';
import iconHex from '@/assets/icons/type-hex.png';
import iconDragon from '@/assets/icons/type-dragon.png';
import iconHoly from '@/assets/icons/type-holy.png';
import iconStorm from '@/assets/icons/type-storm.png';
import iconDefense from '@/assets/icons/type-defense.png';
import iconPrecision from '@/assets/icons/type-precision.png';
import iconBurst from '@/assets/icons/type-burst.png';
// --- Bonus icons ---
import iconAlchemy from '@/assets/icons/type-alchemy.png';
import iconRune from '@/assets/icons/type-rune.png';
import iconGravity from '@/assets/icons/type-gravity.png';
import iconVoid from '@/assets/icons/type-void.png';
import iconShadow from '@/assets/icons/type-shadow.png';
import iconRadiant from '@/assets/icons/type-radiant.png';
import iconCrystal from '@/assets/icons/type-crystal.png';
import iconWood from '@/assets/icons/type-wood.png';
import iconMagma from '@/assets/icons/type-magma.png';
import iconGlacier from '@/assets/icons/type-glacier.png';
import iconTempest from '@/assets/icons/type-tempest.png';
import iconAbyss from '@/assets/icons/type-abyss.png';
import iconCurseEye from '@/assets/icons/type-curse-eye.png';
import iconControl from '@/assets/icons/type-control.png';
import iconTrickster from '@/assets/icons/type-trickster.png';
// --- New icons ---
import iconKi from '@/assets/icons/type-ki.png';
import iconMartial from '@/assets/icons/type-martial.png';
import iconMecha from '@/assets/icons/type-mecha.png';
import iconBlood from '@/assets/icons/type-blood.png';
import iconTime from '@/assets/icons/type-time.png';
import iconSpace from '@/assets/icons/type-space.png';
import iconSound from '@/assets/icons/type-sound.png';
import iconMirror from '@/assets/icons/type-mirror.png';
import iconBone from '@/assets/icons/type-bone.png';
import iconPaper from '@/assets/icons/type-paper.png';
import iconSand from '@/assets/icons/type-sand.png';
import iconMetal from '@/assets/icons/type-metal.png';
import iconChakra from '@/assets/icons/type-chakra.png';
import iconCosmo from '@/assets/icons/type-cosmo.png';
import iconFatality from '@/assets/icons/type-fatality.png';
import iconDemon from '@/assets/icons/type-demon.png';
import iconDivine from '@/assets/icons/type-divine.png';
import iconPlasma from '@/assets/icons/type-plasma.png';

const ABILITY_TYPE_ICONS: Record<string, { src: string; label: string }> = {
  abyss:      { src: iconAbyss,      label: 'Abyss' },
  alchemy:    { src: iconAlchemy,    label: 'Alchemy' },
  aqua:       { src: iconAqua,       label: 'Aqua' },
  arcane:     { src: iconArcane,     label: 'Arcane' },
  bio:        { src: iconBio,        label: 'Bio' },
  blood:      { src: iconBlood,      label: 'Blood' },
  bone:       { src: iconBone,       label: 'Bone' },
  brawler:    { src: iconBrawler,    label: 'Brawler' },
  burst:      { src: iconBurst,      label: 'Burst' },
  chakra:     { src: iconChakra,     label: 'Chakra' },
  control:    { src: iconControl,    label: 'Control' },
  cosmic:     { src: iconCosmic,     label: 'Cosmic' },
  cosmo:      { src: iconCosmo,      label: 'Cosmo' },
  crystal:    { src: iconCrystal,    label: 'Crystal' },
  curse_eye:  { src: iconCurseEye,   label: 'Curse Eye' },
  dark:       { src: iconDark,       label: 'Dark' },
  defense:    { src: iconDefense,    label: 'Defense' },
  demon:      { src: iconDemon,      label: 'Demon' },
  divine:     { src: iconDivine,     label: 'Divine' },
  dragon:     { src: iconDragon,     label: 'Dragon' },
  earth:      { src: iconEarth,      label: 'Earth' },
  edge:       { src: iconEdge,       label: 'Edge' },
  energy:     { src: iconEnergy,     label: 'Energy' },
  fatality:   { src: iconFatality,   label: 'Fatality' },
  fire:       { src: iconFire,       label: 'Fire' },
  flux:       { src: iconFlux,       label: 'Flux' },
  frost:      { src: iconFrost,      label: 'Frost' },
  glacier:    { src: iconGlacier,    label: 'Glacier' },
  gravity:    { src: iconGravity,    label: 'Gravity' },
  guard:      { src: iconGuard,      label: 'Guard' },
  hellfire:   { src: iconHellfire,   label: 'Hellfire' },
  hex:        { src: iconHex,        label: 'Hex' },
  holy:       { src: iconHoly,       label: 'Holy' },
  ice:        { src: iconIce,        label: 'Ice' },
  ki:         { src: iconKi,         label: 'Ki' },
  light:      { src: iconLight,      label: 'Light' },
  lunar:      { src: iconLunar,      label: 'Lunar' },
  magma:      { src: iconMagma,      label: 'Magma' },
  martial:    { src: iconMartial,    label: 'Martial' },
  mecha:      { src: iconMecha,      label: 'Mecha' },
  metal:      { src: iconMetal,      label: 'Metal' },
  mind:       { src: iconMind,       label: 'Mind' },
  mirror:     { src: iconMirror,     label: 'Mirror' },
  nature:     { src: iconNature,     label: 'Nature' },
  paper:      { src: iconPaper,      label: 'Paper' },
  plasma:     { src: iconPlasma,     label: 'Plasma' },
  poison:     { src: iconPoison,     label: 'Poison' },
  precision:  { src: iconPrecision,  label: 'Precision' },
  psycho:     { src: iconPsycho,     label: 'Psycho' },
  radiant:    { src: iconRadiant,    label: 'Radiant' },
  ranger:     { src: iconRanger,     label: 'Ranger' },
  rune:       { src: iconRune,       label: 'Rune' },
  sand:       { src: iconSand,       label: 'Sand' },
  shadow:     { src: iconShadow,     label: 'Shadow' },
  solar:      { src: iconSolar,      label: 'Solar' },
  sound:      { src: iconSound,      label: 'Sound' },
  space:      { src: iconSpace,      label: 'Space' },
  speed:      { src: iconSpeed,      label: 'Speed' },
  spirit:     { src: iconSpirit,     label: 'Spirit' },
  stealth:    { src: iconStealth,    label: 'Stealth' },
  storm:      { src: iconStorm,      label: 'Storm' },
  tech:       { src: iconTech,       label: 'Tech' },
  tempest:    { src: iconTempest,    label: 'Tempest' },
  thunder:    { src: iconThunder,    label: 'Thunder' },
  time:       { src: iconTime,       label: 'Time' },
  toxic:      { src: iconToxic,      label: 'Toxic' },
  trickster:  { src: iconTrickster,  label: 'Trickster' },
  vital:      { src: iconVital,      label: 'Vital' },
  void:       { src: iconVoid,       label: 'Void' },
  wind:       { src: iconWind,       label: 'Wind' },
  wood:       { src: iconWood,       label: 'Wood' },
};

/**
 * Overlay mold variants — each is a half-cut version of the silver mold
 * placed ON TOP of the character to create a 3D depth illusion.
 * Variants 1-6 represent different horizontal cut positions.
 */
const OVERLAY_MOLD_VARIANTS: Record<number, string> = {
  1: moldeOverlay01,
  2: moldeOverlay02,
  3: moldeOverlay03,
  4: moldeOverlay04,
  5: moldeOverlay05,
  6: moldeOverlay06,
};
const DEFAULT_OVERLAY_VARIANT = -1; // -1 means "off"

interface LoadedImage {
  element: HTMLImageElement;
  width: number;
  height: number;
  objectUrl: string;
}

interface CharacterAlignment {
  scale: number;
  offsetX: number;
  offsetY: number;
}

type ContentBounds = { top: number; bottom: number; left: number; right: number };
type ImageMap = Record<string, LoadedImage>;
type CharacterAlignmentMap = Record<string, CharacterAlignment>;

/** Game preset — stores logo as data URL so it persists across sessions */
export interface GamePreset {
  id: string;
  name: string;
  logoDataUrl: string;
  createdAt: number;
}

const GAME_PRESETS_KEY = 'mugen-game-presets';

export function loadGamePresets(): GamePreset[] {
  try {
    const raw = localStorage.getItem(GAME_PRESETS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function saveGamePresets(presets: GamePreset[]) {
  localStorage.setItem(GAME_PRESETS_KEY, JSON.stringify(presets));
}

const BUCKET = 'layer-pngs';
const ALIGNMENT_STORAGE_PREFIX = 'portrait-character-alignments';
const SHARED_CHARACTER_ALIGNMENT_KEY = 'shared-character';
const DEFAULT_CHARACTER_ALIGNMENT: CharacterAlignment = {
  scale: 0.80,
  offsetX: 0,
  offsetY: 66,
};
const ALIGNMENT_PREVIEW_HEIGHT = 420;
const CHARACTER_CLIP_NORMALIZED_POINTS = [
  { x: 23 / 475, y: 7 / 971 },
  { x: 452 / 475, y: 15 / 971 },
  { x: 456 / 475, y: 951 / 971 },
  { x: 23 / 475, y: 967 / 971 },
] as const;
const CHARACTER_CLIP_PATH_CSS = `polygon(${CHARACTER_CLIP_NORMALIZED_POINTS.map(point => `${(point.x * 100).toFixed(2)}% ${(point.y * 100).toFixed(2)}%`).join(', ')})`;
const SILVER_MOLD_LAYER_IDS = new Set(['layer-9', 'layer-3']);

let clipMaskImageCache: HTMLImageElement | null = null;
let clipMaskImagePromise: Promise<HTMLImageElement> | null = null;
let moldeMaskImageCache: HTMLImageElement | null = null;
let moldeMaskImagePromise: Promise<HTMLImageElement> | null = null;

function getClipMaskImage(): Promise<HTMLImageElement> {
  if (clipMaskImageCache) return Promise.resolve(clipMaskImageCache);
  if (clipMaskImagePromise) return clipMaskImagePromise;

  clipMaskImagePromise = new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      clipMaskImageCache = img;
      resolve(img);
    };
    img.onerror = () => reject(new Error('Failed to load clip mask'));
    img.src = tracado1Png;
  });

  return clipMaskImagePromise;
}

function getMoldeMaskImage(): Promise<HTMLImageElement> {
  if (moldeMaskImageCache) return Promise.resolve(moldeMaskImageCache);
  if (moldeMaskImagePromise) return moldeMaskImagePromise;

  moldeMaskImagePromise = new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      moldeMaskImageCache = img;
      resolve(img);
    };
    img.onerror = () => reject(new Error('Failed to load molde mask'));
    img.src = moldePng;
  });

  return moldeMaskImagePromise;
}

function normalizeCharacterAlignment(value?: Partial<CharacterAlignment>): CharacterAlignment {
  return {
    scale: typeof value?.scale === 'number' && Number.isFinite(value.scale) ? Math.max(0.5, Math.min(3, value.scale)) : DEFAULT_CHARACTER_ALIGNMENT.scale,
    offsetX: typeof value?.offsetX === 'number' && Number.isFinite(value.offsetX) ? value.offsetX : DEFAULT_CHARACTER_ALIGNMENT.offsetX,
    offsetY: typeof value?.offsetY === 'number' && Number.isFinite(value.offsetY) ? value.offsetY : DEFAULT_CHARACTER_ALIGNMENT.offsetY,
  };
}

function getSharedCharacterAlignment(alignments: CharacterAlignmentMap) {
  return normalizeCharacterAlignment(alignments[SHARED_CHARACTER_ALIGNMENT_KEY]);
}

function loadSavedAlignments(manifestId: string): CharacterAlignmentMap {
  if (typeof window === 'undefined') return {};

  try {
    const raw = window.localStorage.getItem(`${ALIGNMENT_STORAGE_PREFIX}:${manifestId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Partial<CharacterAlignment>>;
    return Object.fromEntries(
      Object.entries(parsed).map(([layerId, value]) => [layerId, normalizeCharacterAlignment(value)]),
    );
  } catch {
    return {};
  }
}

function saveAlignments(manifestId: string, alignments: CharacterAlignmentMap) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(`${ALIGNMENT_STORAGE_PREFIX}:${manifestId}`, JSON.stringify(alignments));
}

function loadImageFromUrl(url: string): Promise<LoadedImage> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!url.startsWith('data:')) img.crossOrigin = 'anonymous';
    img.onload = () => resolve({
      element: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      objectUrl: url,
    });
    img.onerror = () => reject(new Error('Falha ao carregar imagem'));
    img.src = url;
  });
}

function loadImageFromBlob(blob: Blob): Promise<LoadedImage> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => resolve({
      element: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      objectUrl,
    });
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Falha ao carregar imagem'));
    };
    img.src = objectUrl;
  });
}

/** Extra safety margin (in local slot pixels) so the clip line sits a bit lower */
const CLIP_TOP_MARGIN = 15;

function getLocalClipY(layer: ManifestLayer) {
  if (!layer.transform || layer.clipTopY == null) return 0;

  const { d, ty } = layer.transform;
  if (!d) return 0;

  return Math.max(0, (layer.clipTopY - ty) / d + CLIP_TOP_MARGIN);
}

/**
 * Scan alpha channel to find the bounding box of non-transparent pixels.
 * Returns fractions (0-1) relative to image dimensions.
 */
function getContentBounds(img: HTMLImageElement): ContentBounds {
  const w = Math.min(img.naturalWidth, 512);
  const h = Math.round(w * (img.naturalHeight / img.naturalWidth));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { colorSpace: 'srgb' })!;
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;

  let minY = h, maxY = 0, minX = w, maxX = 0;
  const alphaThreshold = 10;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > alphaThreshold) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
      }
    }
  }

  if (maxY < minY) return { top: 0, bottom: 1, left: 0, right: 1 };

  return {
    top: minY / h,
    bottom: (maxY + 1) / h,
    left: minX / w,
    right: (maxX + 1) / w,
  };
}

function clipCharacterToShape(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  clipTopY: number,
) {
  const points = CHARACTER_CLIP_NORMALIZED_POINTS.map(point => ({
    x: point.x * width,
    y: point.y * height,
  }));

  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let index = 1; index < points.length; index += 1) {
    ctx.lineTo(points[index].x, points[index].y);
  }
  ctx.closePath();
  ctx.clip();

  if (clipTopY > 0) {
    ctx.beginPath();
    ctx.rect(0, clipTopY, width, Math.max(height - clipTopY, 0));
    ctx.clip();
  }
}

function getCoverPlacement(
  imageWidth: number,
  imageHeight: number,
  boxWidth: number,
  boxHeight: number,
  alignment: CharacterAlignment,
) {
  const imageAspect = imageWidth / imageHeight;
  const boxAspect = boxWidth / boxHeight;

  let baseWidth = boxWidth;
  let baseHeight = boxHeight;

  if (imageAspect > boxAspect) {
    baseHeight = boxHeight;
    baseWidth = boxHeight * imageAspect;
  } else {
    baseWidth = boxWidth;
    baseHeight = boxWidth / imageAspect;
  }

  const drawWidth = baseWidth * alignment.scale;
  const drawHeight = baseHeight * alignment.scale;
  const drawX = (boxWidth - drawWidth) / 2 + alignment.offsetX;
  const drawY = (boxHeight - drawHeight) / 2 + alignment.offsetY;

  return { drawX, drawY, drawWidth, drawHeight };
}

function drawImageCoverAligned(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  alignment: CharacterAlignment,
  contentBounds?: ContentBounds | null,
) {
  const bounds = contentBounds ?? { top: 0, bottom: 1, left: 0, right: 1 };
  const srcX = Math.max(0, Math.floor(bounds.left * img.naturalWidth));
  const srcY = Math.max(0, Math.floor(bounds.top * img.naturalHeight));
  const srcW = Math.max(1, Math.ceil((bounds.right - bounds.left) * img.naturalWidth));
  const srcH = Math.max(1, Math.ceil((bounds.bottom - bounds.top) * img.naturalHeight));

  const { drawX, drawY, drawWidth, drawHeight } = getCoverPlacement(
    srcW,
    srcH,
    dw,
    dh,
    alignment,
  );

  ctx.drawImage(img, srcX, srcY, srcW, srcH, dx + drawX, dy + drawY, drawWidth, drawHeight);
}

function drawToCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  layers: ManifestLayer[],
  images: ImageMap,
  texts: Record<string, string>,
  visibleDifficulty: string,
  moldeMask: HTMLImageElement | null,
  alignments: CharacterAlignmentMap,
  overlayMold: HTMLImageElement | null,
  abilityIconImgs: (HTMLImageElement | null)[],
  abilityBarImg: HTMLImageElement | null,
  characterContentBounds: ContentBounds | null,
  abilityTexts: string[],
  renderScale = 1,
) {
  ctx.clearRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const sharedAlignment = getSharedCharacterAlignment(alignments);
  const orderedLayers = [...layers].sort((left, right) => {
    const leftOrder = SILVER_MOLD_LAYER_IDS.has(left.id) ? 4.5 : left.renderOrder;
    const rightOrder = SILVER_MOLD_LAYER_IDS.has(right.id) ? 4.5 : right.renderOrder;
    return leftOrder - rightOrder;
  });

  // Track whether we already drew the overlay mold (drawn once after character layers, before logos)
  let overlayMoldDrawn = false;

  for (const layer of orderedLayers) {
    if (layer.role === 'difficulty' && layer.difficultyValue !== visibleDifficulty) continue;

    // Draw overlay mold AFTER characters (renderOrder 5) but BEFORE logos/arrows (renderOrder 8+)
    // We use the silver mold layers' transforms for perfect perspective alignment
    const effectiveOrder = SILVER_MOLD_LAYER_IDS.has(layer.id) ? 4.5 : layer.renderOrder;
    if (!overlayMoldDrawn && overlayMold && effectiveOrder > 5) {
      overlayMoldDrawn = true;
      // Use silver mold layer positions for perfect perspective match
      const silverMoldLayers = layers.filter(l => SILVER_MOLD_LAYER_IDS.has(l.id));
      for (const moldLayer of silverMoldLayers) {
        ctx.save();
        ctx.globalAlpha = 1;
        // Player 2 (layer-3) needs +1px vertical offset for perfect alignment
        const isPlayer2 = moldLayer.id === 'layer-3';
        const yAdjust = isPlayer2 ? 1 : 0;
        if (moldLayer.transform) {
          const { a, b, c, d, tx, ty } = moldLayer.transform;
          ctx.transform(a, b, c, d, tx, ty + yAdjust);
          const drawW = moldLayer.soWidth ?? moldLayer.width;
          const drawH = moldLayer.soHeight ?? moldLayer.height;
          ctx.drawImage(overlayMold, 0, 0, drawW, drawH);
        } else {
          ctx.drawImage(overlayMold, moldLayer.left, moldLayer.top + yAdjust, moldLayer.width, moldLayer.height);
        }
        ctx.restore();
      }
    }

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity));

    if (layer.kind === 'image') {
      const img = images[layer.id];
      if (!img) {
        ctx.restore();
        continue;
      }

      if (layer.role === 'character' && layer.transform) {
        const slotWidth = layer.soWidth ?? layer.width;
        const slotHeight = layer.soHeight ?? layer.height;
        const localClipY = Math.min(getLocalClipY(layer), slotHeight);

        // Extra width on the right so the character can bleed past the slot
        const extraRight = Math.round(slotWidth * 0.6);
        const offscreenWidth = slotWidth + extraRight;
        const offscreenHeight = slotHeight;
        const offscreenScale = Number.isFinite(renderScale) ? Math.max(1, renderScale) : 1;
        const offscreen = document.createElement('canvas');
        offscreen.width = Math.max(1, Math.round(offscreenWidth * offscreenScale));
        offscreen.height = Math.max(1, Math.round(offscreenHeight * offscreenScale));
        const offCtx = offscreen.getContext('2d', { willReadFrequently: false, colorSpace: 'srgb' });
        if (!offCtx) {
          ctx.restore();
          continue;
        }

        offCtx.imageSmoothingEnabled = true;
        offCtx.imageSmoothingQuality = 'high';
        offCtx.scale(offscreenScale, offscreenScale);
        offCtx.clearRect(0, 0, offscreenWidth, offscreenHeight);
        offCtx.save();

        // Only clip the top — no trapezoidal clip, right side is free
        if (localClipY > 0) {
          offCtx.beginPath();
          offCtx.rect(0, localClipY, offscreenWidth, Math.max(offscreenHeight - localClipY, 0));
          offCtx.clip();
        }

        // Apply shear transform (half of Box do Nome inclination)
        const halfSkewY = -0.1159 * 0.65;
        const yOffset = (slotWidth * halfSkewY) / 2;
        offCtx.transform(1, halfSkewY, 0, 1, 0, -yOffset);

        drawImageCoverAligned(offCtx, img.element, 0, 0, slotWidth, slotHeight, sharedAlignment, characterContentBounds);
        offCtx.restore();

        const { a, b, c, d, tx, ty } = layer.transform;
        ctx.transform(a, b, c, d, tx, ty);
        ctx.drawImage(offscreen, 0, 0, offscreen.width, offscreen.height, 0, 0, offscreenWidth, offscreenHeight);
      } else if (layer.transform) {
        const { a, b, c, d, tx, ty } = layer.transform;
        ctx.transform(a, b, c, d, tx, ty);

        const drawW = layer.soWidth ?? layer.width;
        const drawH = layer.soHeight ?? layer.height;

        if (layer.mirrored) {
          // Flip horizontally within the SO coordinate space
          ctx.translate(drawW, 0);
          ctx.scale(-1, 1);
        }

        ctx.drawImage(img.element, 0, 0, drawW, drawH);
      } else {
        if (layer.mirrored) {
          ctx.translate(layer.left + layer.width, layer.top);
          ctx.scale(-1, 1);
          ctx.drawImage(img.element, 0, 0, layer.width, layer.height);
        } else {
          ctx.drawImage(img.element, layer.left, layer.top, layer.width, layer.height);
        }
      }
    }

    if (layer.kind === 'text') {
      // Resolve text from unified keys
      let text = texts[layer.id] ?? '';
      if (!text) {
        // Check unified shared keys
        if (layer.name.startsWith('Nome')) {
          text = texts['shared-name'] || layer.textDefault || '';
        } else if (layer.name.startsWith('Lista Status')) {
          const life = texts['shared-life'] || '1000';
          const power = texts['shared-power'] || '3000';
          const attack = texts['shared-attack'] || '100';
          text = `Life        = ${life}\nPower  = ${power}\nAttack = ${attack}`;
        } else if (layer.name.startsWith('Ability')) {
          text = texts['shared-ability-0'] || layer.textDefault || '';
        } else if (layer.name.includes('Burst')) {
          // Burst level: replace "Lv 3" with "Lv X"
          const lvl = texts['shared-burst-level'] || '3';
          text = `⚡Burst\nLv ${lvl}`;
        } else {
          text = layer.textDefault ?? '';
        }
      }
      if (text) {
        const s = layer.textStyle;
        const fontSize = s?.fontSize ?? 24;
        const just = s?.justification ?? 'left';

        const textTransform = layer.transform;
        if (textTransform) {
          const { a, b, c, d, tx, ty } = textTransform;
          ctx.transform(a, b, c, d, tx, ty);
        } else if (layer.rotation) {
          ctx.translate(layer.left, layer.top);
          ctx.rotate(layer.rotation);
          ctx.translate(-layer.left, -layer.top);
        }

        if (layer.mirrored) {
          if (textTransform) {
            const localWidth = layer.soWidth ?? layer.width;
            ctx.translate(localWidth, 0);
            ctx.scale(-1, 1);
          } else {
            const cx = layer.left + layer.width / 2;
            const cy = layer.top + layer.height / 2;
            ctx.translate(cx, cy);
            ctx.scale(-1, 1);
            ctx.translate(-cx, -cy);
          }
        }

        // Multi-font text lines
        if (layer.textLines && layer.textLines.length > 0) {
          ctx.textBaseline = 'top';
          ctx.textAlign = just;
          const x = textTransform
            ? (just === 'center' ? (layer.soWidth ?? layer.width) / 2 : just === 'right' ? (layer.soWidth ?? layer.width) : 0)
            : just === 'center'
              ? layer.left + layer.width / 2
              : just === 'right'
                ? layer.left + layer.width
                : layer.left;

          const baseY = textTransform ? 0 : layer.top;

          const isBurst = layer.name.includes('Burst');

          let yOff = baseY;
          const burstLvl = texts['shared-burst-level'] || '';
          for (const line of layer.textLines) {
            // Dynamic burst level replacement
            let lineText = line.text;
            if (isBurst && burstLvl && lineText.startsWith('Lv')) {
              lineText = `Lv ${burstLvl}`;
            }
            const lColor = line.color ?? s?.color ?? { r: 255, g: 255, b: 255 };
            ctx.font = `${line.fontSize}px "${line.fontFamily}", Arial, sans-serif`;

            if (isBurst) {
              const shadowAngle = (52 * Math.PI) / 180;
              ctx.shadowColor = 'rgba(0, 0, 0, 1)';
              ctx.shadowOffsetX = Math.cos(shadowAngle) * 3;
              ctx.shadowOffsetY = Math.sin(shadowAngle) * 3;
              ctx.shadowBlur = 7;

              ctx.strokeStyle = 'white';
              ctx.lineWidth = 2;
              ctx.lineJoin = 'round';
              ctx.miterLimit = 2;
              ctx.strokeText(lineText, x, yOff);

              ctx.shadowColor = 'transparent';
              ctx.shadowOffsetX = 0;
              ctx.shadowOffsetY = 0;
              ctx.shadowBlur = 0;
            }

            ctx.fillStyle = `rgb(${lColor.r}, ${lColor.g}, ${lColor.b})`;
            ctx.fillText(lineText, x, yOff);
            yOff += line.fontSize * 0.85;
          }

          if (isBurst) {
            ctx.shadowColor = 'transparent';
            ctx.shadowBlur = 0;
          }
        } else {
          ctx.font = `${fontSize}px "${s?.fontFamily ?? 'Arial'}", Arial, sans-serif`;
          ctx.fillStyle = `rgb(${s?.color?.r ?? 255}, ${s?.color?.g ?? 255}, ${s?.color?.b ?? 255})`;
          ctx.textBaseline = 'middle';
          ctx.textAlign = just;

          // When a transform is applied, use SO-local coordinates
          const useLocal = !!textTransform;
          const localW = useLocal ? (layer.soWidth ?? layer.width) : layer.width;
          const localH = useLocal ? (layer.soHeight ?? layer.height) : layer.height;
          const originX = useLocal ? 0 : layer.left;
          const originY = useLocal ? 0 : layer.top;

          // Apply name insets to avoid overlapping with Burst Level text
          const insetL = layer.nameInsetLeft ?? 0;
          const insetR = layer.nameInsetRight ?? 0;
          const textAreaLeft = originX + insetL;
          const textAreaWidth = localW - insetL - insetR;

          const x = just === 'center'
            ? textAreaLeft + textAreaWidth / 2
            : just === 'right'
              ? textAreaLeft + textAreaWidth
              : textAreaLeft;

          const lines = text.split('\n');
          const totalTextH = lines.length * fontSize * 1.2;
          const startY = originY + (localH - totalTextH) / 2 + fontSize * 0.6 + 1;
          const labelColor = layer.statusLabelColor;
          const valueColor = s?.color ?? { r: 255, g: 255, b: 255 };

          lines.forEach((line, i) => {
            const lineY = startY + i * fontSize * 1.2;

            if (labelColor && line.includes('=')) {
              // Dual-color mantendo alinhamento real (left/center/right)
              const eqIdx = line.indexOf('=');
              const labelPart = line.slice(0, eqIdx);
              const valuePart = line.slice(eqIdx);

              const labelWidth = ctx.measureText(labelPart).width;
              const valueWidth = ctx.measureText(valuePart).width;
              const totalWidth = labelWidth + valueWidth;

              const startX = just === 'center'
                ? x - totalWidth / 2
                : just === 'right'
                  ? x - totalWidth
                  : x;

              ctx.textAlign = 'left';
              ctx.fillStyle = `rgb(${labelColor.r}, ${labelColor.g}, ${labelColor.b})`;
              ctx.fillText(labelPart, startX, lineY);

              ctx.fillStyle = `rgb(${valueColor.r}, ${valueColor.g}, ${valueColor.b})`;
              ctx.fillText(valuePart, startX + labelWidth, lineY);
            } else {
              ctx.fillText(line, x, lineY);
            }
          });
        }
      }
    }

    ctx.restore();
  }

  // If overlay mold wasn't drawn yet (all layers had renderOrder <= 5), draw it now
  if (!overlayMoldDrawn && overlayMold) {
    const silverMoldLayers = layers.filter(l => SILVER_MOLD_LAYER_IDS.has(l.id));
    for (const moldLayer of silverMoldLayers) {
      ctx.save();
      ctx.globalAlpha = 1;
      if (moldLayer.transform) {
        const { a, b, c, d, tx, ty } = moldLayer.transform;
        ctx.transform(a, b, c, d, tx, ty - 2);
        const drawW = moldLayer.soWidth ?? moldLayer.width;
        const drawH = moldLayer.soHeight ?? moldLayer.height;
        ctx.drawImage(overlayMold, 0, 0, drawW, drawH);
      } else {
        ctx.drawImage(overlayMold, moldLayer.left, moldLayer.top - 2, moldLayer.width, moldLayer.height);
      }
      ctx.restore();
    }
  }

  // Draw ability bars (up to 3 stacked) + icon + text using absolute PSD coordinates
  if (abilityBarImg) {
    const ICON_BOX_W = 40;
    const BAR_GAP = 5;

    const barPositions = [
      { barLeft: 489, barTop: 498, barW: 215, barH: 40, iconX: 674, iconY: 482, textX: 565, textY: 507, textW: 65, textH: 24 },
      { barLeft: 2413, barTop: 498, barW: 213, barH: 40, iconX: 2597, iconY: 482, textX: 2487, textY: 507, textW: 65, textH: 24 },
    ];

    const activeAbilities: { text: string; iconImg: HTMLImageElement | null }[] = [];
    for (let i = 0; i < 3; i++) {
      const text = abilityTexts[i] || '';
      const iconImg = abilityIconImgs[i] || null;
      if (text || iconImg) activeAbilities.push({ text, iconImg });
    }

    if (activeAbilities.length > 0) {
      for (const baseBar of barPositions) {
        for (let slotIdx = 0; slotIdx < activeAbilities.length; slotIdx++) {
          const ability = activeAbilities[slotIdx];
          const yOffset = slotIdx * (baseBar.barH + BAR_GAP);
          ctx.save();
          ctx.drawImage(abilityBarImg, baseBar.barLeft, baseBar.barTop + yOffset, baseBar.barW, baseBar.barH);

          if (ability.iconImg) {
            const abilityIcon = ability.iconImg;
            const natIW = abilityIcon.naturalWidth;
            const natIH = abilityIcon.naturalHeight;
            const tmpC = document.createElement('canvas');
            tmpC.width = natIW; tmpC.height = natIH;
            const tmpCtx = tmpC.getContext('2d')!;
            tmpCtx.drawImage(abilityIcon, 0, 0);
            const imgData = tmpCtx.getImageData(0, 0, natIW, natIH);
            const d = imgData.data;
            let minX = natIW, minY = natIH, maxX = 0, maxY = 0;
            for (let y = 0; y < natIH; y++) {
              for (let x = 0; x < natIW; x++) {
                if (d[(y * natIW + x) * 4 + 3] > 10) {
                  if (x < minX) minX = x; if (x > maxX) maxX = x;
                  if (y < minY) minY = y; if (y > maxY) maxY = y;
                }
              }
            }
            if (maxX >= minX && maxY >= minY) {
              const contentW = maxX - minX + 1;
              const contentH = maxY - minY + 1;
              const aspectRatio = contentH / contentW;
              const drawW = ICON_BOX_W;
              const drawH = aspectRatio > 1.15 ? 50 : ICON_BOX_W;
              const barCenterY = baseBar.barTop + yOffset + baseBar.barH / 2;
              const iconDestY = barCenterY - drawH / 2;
              const iconDestX = baseBar.iconX;
              const strokeSize = 3;
              const tmpStroke = document.createElement('canvas');
              tmpStroke.width = contentW + strokeSize * 2;
              tmpStroke.height = contentH + strokeSize * 2;
              const sCtx = tmpStroke.getContext('2d')!;
              for (let dy2 = -strokeSize; dy2 <= strokeSize; dy2++) {
                for (let dx = -strokeSize; dx <= strokeSize; dx++) {
                  if (dx * dx + dy2 * dy2 <= strokeSize * strokeSize + strokeSize) {
                    sCtx.drawImage(abilityIcon, minX, minY, contentW, contentH, strokeSize + dx, strokeSize + dy2, contentW, contentH);
                  }
                }
              }
              sCtx.globalCompositeOperation = 'source-in';
              sCtx.fillStyle = '#ffffff';
              sCtx.fillRect(0, 0, tmpStroke.width, tmpStroke.height);
              ctx.drawImage(tmpStroke, 0, 0, tmpStroke.width, tmpStroke.height,
                iconDestX - strokeSize * (drawW / contentW), iconDestY - strokeSize * (drawH / contentH),
                drawW + strokeSize * 2 * (drawW / contentW), drawH + strokeSize * 2 * (drawH / contentH));
              ctx.drawImage(abilityIcon, minX, minY, contentW, contentH, iconDestX, iconDestY, drawW, drawH);
            }
          }

          if (ability.text) {
            ctx.font = '25px MyriadPro-Regular, sans-serif';
            ctx.fillStyle = '#ffffff';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(ability.text, baseBar.textX + baseBar.textW / 2, baseBar.textY + yOffset + baseBar.textH / 2);
          }
          ctx.restore();
        }
      }
    }
  }
}

interface PortraitCompositorProps {
  manifest: PortraitManifest;
  className?: string;
  initialGameId?: string;
  /** Called when the shared character image changes (upload or initial load) */
  onCharacterImageChange?: (img: HTMLImageElement | null) => void;
  /** Called when any text field changes */
  onTextsChange?: (texts: Record<string, string>) => void;
}

export function PortraitCompositor({ manifest, className, initialGameId, onCharacterImageChange, onTextsChange }: PortraitCompositorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const sharedCharacterInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const panStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);

  const [zoom, setZoom] = useState(1);
  const [autoFitZoom, setAutoFitZoom] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('Carregando assets da nuvem...');
  const [isPanning, setIsPanning] = useState(false);

  const [images, setImages] = useState<ImageMap>({});
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [difficulty, setDifficulty] = useState('normal');
  const [clipMaskImg, setClipMaskImg] = useState<HTMLImageElement | null>(null);
  const [moldeMaskImg, setMoldeMaskImg] = useState<HTMLImageElement | null>(null);
  const [characterAlignments, setCharacterAlignments] = useState<CharacterAlignmentMap>({});
  const [isAlignmentOpen, setIsAlignmentOpen] = useState(false);
  const [isAlignDragging, setIsAlignDragging] = useState(false);
  const alignDragRef = useRef<{ startX: number; startY: number; initOffsetX: number; initOffsetY: number; pointerId: number } | null>(null);
  const [layerPanelOpen, setLayerPanelOpen] = useState(false);
  const [textPanelOpen, setTextPanelOpen] = useState(true);
  const [overlayMoldVariant, setOverlayMoldVariant] = useState(DEFAULT_OVERLAY_VARIANT);
  const [overlayMoldImg, setOverlayMoldImg] = useState<HTMLImageElement | null>(null);
  const [psdExtractResult, setPsdExtractResult] = useState<string | null>(null);
  const [fontsLoaded, setFontsLoaded] = useState(false);
  const [abilityTypeIds, setAbilityTypeIds] = useState<[string, string, string]>(['', '', '']);
  const [abilityDropdownOpen, setAbilityDropdownOpen] = useState<number | null>(null);
  const [abilityIconImgs, setAbilityIconImgs] = useState<(HTMLImageElement | null)[]>([null, null, null]);
  const [abilityBarImgEl, setAbilityBarImgEl] = useState<HTMLImageElement | null>(null);
  const [sharedCharacterContentBounds, setSharedCharacterContentBounds] = useState<ContentBounds | null>(null);

  // Game preset state
  const [gamePresets, setGamePresets] = useState<GamePreset[]>(() => loadGamePresets());
  const [activeGameId, setActiveGameId] = useState<string | null>(initialGameId ?? null);
  const [gameNameInput, setGameNameInput] = useState('');
  const [gameToDelete, setGameToDelete] = useState<string | null>(null);
  

  useEffect(() => {
    const families = ['MyriadPro-Regular', 'MyriadPro-Bold', 'MyriadPro-SemiBold', 'MyriadPro-Light', 'Poppins-SemiBold', 'Poppins-Black', 'GillSans-CondensedBold'];
    Promise.all(families.map(f => document.fonts.load(`16px "${f}"`).catch(() => null)))
      .then(() => setFontsLoaded(true));
  }, []);

  // Load ability type icon images when selections change
  useEffect(() => {
    const newImgs: (HTMLImageElement | null)[] = [null, null, null];
    let loaded = 0;
    const total = abilityTypeIds.filter(id => id && ABILITY_TYPE_ICONS[id]).length;
    if (total === 0) { setAbilityIconImgs([null, null, null]); return; }

    abilityTypeIds.forEach((typeId, idx) => {
      if (!typeId || !ABILITY_TYPE_ICONS[typeId]) {
        newImgs[idx] = null;
        loaded++;
        if (loaded >= total) setAbilityIconImgs([...newImgs]);
        return;
      }
      const img = new Image();
      img.onload = () => { newImgs[idx] = img; loaded++; if (loaded >= total) setAbilityIconImgs([...newImgs]); };
      img.onerror = () => { newImgs[idx] = null; loaded++; if (loaded >= total) setAbilityIconImgs([...newImgs]); };
      img.src = ABILITY_TYPE_ICONS[typeId].src;
    });
  }, [abilityTypeIds]);

  // Load ability bar image once
  useEffect(() => {
    const img = new Image();
    img.onload = () => setAbilityBarImgEl(img);
    img.src = abilityBarPng;
  }, []);


  const characterSlots = useMemo(() => getCharacterSlots(manifest), [manifest]);
  const logoSlots = useMemo(() => getLogoSlots(manifest), [manifest]);
  const difficultyLayers = useMemo(() => getDifficultyLayers(manifest), [manifest]);
  const imageLayers = useMemo(() => manifest.layers.filter(l => l.kind === 'image'), [manifest]);
  const textLayers = useMemo(() => manifest.layers.filter(l => l.kind === 'text'), [manifest]);
  const primaryCharacterSlot = characterSlots[0] ?? null;

  const sharedCharacterImage = useMemo(() => {
    for (const slot of characterSlots) {
      if (images[slot.id]) return images[slot.id];
    }
    return null;
  }, [characterSlots, images]);

  const sharedLogoImage = useMemo(() => {
    for (const slot of logoSlots) {
      if (images[slot.id]) return images[slot.id];
    }
    return null;
  }, [logoSlots, images]);

  const sharedCharacterAlignment = useMemo(
    () => getSharedCharacterAlignment(characterAlignments),
    [characterAlignments],
  );

  const alignmentPreview = useMemo(() => {
    if (!primaryCharacterSlot || !sharedCharacterImage) return null;

    const slotWidth = primaryCharacterSlot.soWidth ?? primaryCharacterSlot.width;
    const slotHeight = primaryCharacterSlot.soHeight ?? primaryCharacterSlot.height;
    const previewScale = ALIGNMENT_PREVIEW_HEIGHT / slotHeight;
    const previewWidth = slotWidth * previewScale;
    const previewHeight = slotHeight * previewScale;
    const placement = getCoverPlacement(
      sharedCharacterImage.width,
      sharedCharacterImage.height,
      slotWidth,
      slotHeight,
      sharedCharacterAlignment,
    );

    return {
      previewScale,
      previewWidth,
      previewHeight,
      slotHeight,
      localClipY: Math.min(getLocalClipY(primaryCharacterSlot), slotHeight),
      placement,
    };
  }, [primaryCharacterSlot, sharedCharacterImage, sharedCharacterAlignment]);
  // Sync character image to parent
  useEffect(() => {
    onCharacterImageChange?.(sharedCharacterImage?.element ?? null);
  }, [sharedCharacterImage, onCharacterImageChange]);

  // Sync texts to parent
  useEffect(() => {
    onTextsChange?.(texts);
  }, [texts, onTextsChange]);

  useEffect(() => {
    setCharacterAlignments(loadSavedAlignments(manifest.id));
  }, [manifest.id]);

  useEffect(() => {
    saveAlignments(manifest.id, characterAlignments);
  }, [manifest.id, characterAlignments]);

  useEffect(() => {
    getClipMaskImage().then(img => setClipMaskImg(img)).catch(() => {});
    getMoldeMaskImage().then(img => setMoldeMaskImg(img)).catch(() => {});
  }, []);

  // Load the selected overlay mold variant
  useEffect(() => {
    if (overlayMoldVariant < 0) {
      setOverlayMoldImg(null);
      return;
    }
    const src = OVERLAY_MOLD_VARIANTS[overlayMoldVariant];
    if (!src) {
      setOverlayMoldImg(null);
      return;
    }
    const img = new Image();
    img.onload = () => setOverlayMoldImg(img);
    img.onerror = () => setOverlayMoldImg(null);
    img.src = src;
  }, [overlayMoldVariant]);

  useEffect(() => {
    let cancelled = false;

    async function loadAll() {
      setLoading(true);
      setError(null);

      try {
        const { data: files, error: listErr } = await supabase.storage
          .from(BUCKET)
          .list(manifest.storagePath, { limit: 500 });

        if (listErr) throw listErr;
        if (!files || files.length === 0) {
          setStatus('Nenhum asset encontrado — associe PNGs aos slots');
          setLoading(false);
          return;
        }

        const loaded: ImageMap = {};
        let count = 0;

        await Promise.all(
          files.map(async (file) => {
            const layerId = file.name.replace(/\.png$/i, '');
            const layerExists = manifest.layers.some(l => l.id === layerId);
            if (!layerExists) return;

            try {
              const { data } = supabase.storage.from(BUCKET).getPublicUrl(`${manifest.storagePath}/${file.name}`);
              const img = await loadImageFromUrl(data.publicUrl + '?t=' + Date.now());
              if (!cancelled) {
                loaded[layerId] = img;
                count++;
              }
            } catch {
              // skip broken
            }
          }),
        );

        if (cancelled) return;

        const sharedLoadedCharacter = characterSlots
          .map(slot => loaded[slot.id])
          .find(Boolean);

        if (sharedLoadedCharacter) {
          characterSlots.forEach(slot => {
            loaded[slot.id] = sharedLoadedCharacter;
          });
          setSharedCharacterContentBounds(getContentBounds(sharedLoadedCharacter.element));
        } else {
          setSharedCharacterContentBounds(null);
        }

        // Share logo across both slots
        const sharedLoadedLogo = logoSlots
          .map(slot => loaded[slot.id])
          .find(Boolean);

        if (sharedLoadedLogo) {
          logoSlots.forEach(slot => {
            loaded[slot.id] = sharedLoadedLogo;
          });
        }

        setImages(loaded);
        setStatus(`Pronto · ${manifest.canvasWidth}×${manifest.canvasHeight}px`);
      } catch (err: any) {
        if (!cancelled) setError(err.message || 'Erro ao carregar assets');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadAll();
    return () => {
      cancelled = true;
    };
  }, [manifest, characterSlots, logoSlots]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const cw = Math.max(el.clientWidth - 32, 1);
      const ch = Math.max(el.clientHeight - 32, 1);
      const fit = Math.min(cw / manifest.canvasWidth, ch / manifest.canvasHeight, 1);
      setAutoFitZoom(fit);
      setZoom(prev => (prev === 1 ? 0.4 : prev));
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [manifest.canvasWidth, manifest.canvasHeight]);

  const renderToCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    canvas.width = manifest.canvasWidth;
    canvas.height = manifest.canvasHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: false, colorSpace: 'srgb' });
    if (!ctx) return;

    const abilityTextArr = [
      texts['shared-ability-0'] || '',
      texts['shared-ability-1'] || '',
      texts['shared-ability-2'] || '',
    ];

    drawToCanvas(
      ctx,
      manifest.canvasWidth,
      manifest.canvasHeight,
      manifest.layers,
      images,
      texts,
      difficulty,
      moldeMaskImg,
      characterAlignments,
      overlayMoldImg,
      abilityIconImgs,
      abilityBarImgEl,
      sharedCharacterContentBounds,
      abilityTextArr,
    );
  }, [manifest, images, texts, difficulty, moldeMaskImg, characterAlignments, overlayMoldImg, abilityIconImgs, abilityBarImgEl, sharedCharacterContentBounds]);

  useEffect(() => {
    renderToCanvas();
  }, [renderToCanvas]);

  const applyZoom = useCallback((nextZoom: number) => {
    const viewport = containerRef.current;
    const clampedZoom = Math.max(0.05, Math.min(3, nextZoom));

    if (!viewport) {
      setZoom(clampedZoom);
      return;
    }

    const focusX = viewport.scrollLeft + viewport.clientWidth / 2;
    const focusY = viewport.scrollTop + viewport.clientHeight / 2;
    const canvasX = focusX / Math.max(zoom, 0.0001);
    const canvasY = focusY / Math.max(zoom, 0.0001);

    setZoom(clampedZoom);

    requestAnimationFrame(() => {
      const nextViewport = containerRef.current;
      if (!nextViewport) return;
      nextViewport.scrollLeft = Math.max(canvasX * clampedZoom - nextViewport.clientWidth / 2, 0);
      nextViewport.scrollTop = Math.max(canvasY * clampedZoom - nextViewport.clientHeight / 2, 0);
    });
  }, [zoom]);

  const stopPanning = useCallback(() => {
    panStateRef.current = null;
    setIsPanning(false);
  }, []);

  const handlePreviewPointerDown = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0) return;

    const viewport = containerRef.current;
    if (!viewport) return;

    panStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      scrollLeft: viewport.scrollLeft,
      scrollTop: viewport.scrollTop,
    };

    setIsPanning(true);
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  }, []);

  const handlePreviewPointerMove = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    const viewport = containerRef.current;
    const panState = panStateRef.current;
    if (!viewport || !panState || panState.pointerId !== event.pointerId) return;

    viewport.scrollLeft = panState.scrollLeft - (event.clientX - panState.startX);
    viewport.scrollTop = panState.scrollTop - (event.clientY - panState.startY);
  }, []);

  const handlePreviewPointerEnd = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    if (panStateRef.current?.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    stopPanning();
  }, [stopPanning]);

  const handleViewportWheel = useCallback((event: React.WheelEvent<HTMLDivElement>) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    applyZoom(zoom + (event.deltaY < 0 ? 0.2 : -0.2));
  }, [applyZoom, zoom]);

  const handleSharedCharacterUpload = useCallback(async (file: File) => {
    setError(null);
    try {
      const rawImage = await loadImageFromBlob(file);
      const bounds = getContentBounds(rawImage.element);

      await Promise.all(
        characterSlots.map(slot => {
          const path = `${manifest.storagePath}/${slot.id}.png`;
          return supabase.storage.from(BUCKET).upload(path, file, {
            upsert: true,
            contentType: file.type || 'image/png',
          });
        }),
      );

      setImages(prev => {
        const next = { ...prev };
        characterSlots.forEach(slot => {
          if (next[slot.id]?.objectUrl?.startsWith('blob:')) {
            URL.revokeObjectURL(next[slot.id].objectUrl);
          }
          next[slot.id] = rawImage;
        });
        return next;
      });

      setSharedCharacterContentBounds(bounds);

      setCharacterAlignments(prev => ({
        ...prev,
        [SHARED_CHARACTER_ALIGNMENT_KEY]: { ...DEFAULT_CHARACTER_ALIGNMENT },
      }));

      setStatus(`"${file.name}" aplicado com recorte inteligente sem perda de qualidade`);
    } catch (err: any) {
      setError(err.message || 'Erro ao carregar PNG');
    }
  }, [characterSlots, manifest.storagePath]);

  const handleLogoUpload = useCallback(async (file: File) => {
    setError(null);
    try {
      const rawImg = await loadImageFromBlob(file);

      // Detect content bounds and center the logo inside the SO dimensions
      const bounds = getContentBounds(rawImg.element);
      const soW = logoSlots[0]?.soWidth ?? 312;
      const soH = logoSlots[0]?.soHeight ?? 163;
      const pad = 24; // generous internal padding so logo doesn't touch edges

      const contentW = rawImg.width * (bounds.right - bounds.left);
      const contentH = rawImg.height * (bounds.bottom - bounds.top);
      const contentAspect = contentW / contentH;
      const availW = soW - pad * 2;
      const availH = soH - pad * 2;

      let drawW: number, drawH: number;
      if (contentAspect > availW / availH) {
        drawW = availW;
        drawH = availW / contentAspect;
      } else {
        drawH = availH;
        drawW = availH * contentAspect;
      }

      const drawX = pad + (availW - drawW) / 2;
      const drawY = pad + (availH - drawH) / 2;

      // Render centered logo onto a canvas of SO dimensions
      const c = document.createElement('canvas');
      c.width = soW;
      c.height = soH;
      const ctx = c.getContext('2d', { colorSpace: 'srgb' })!;
      ctx.clearRect(0, 0, soW, soH);

      // Source crop based on content bounds
      const sx = bounds.left * rawImg.width;
      const sy = bounds.top * rawImg.height;
      const sw = (bounds.right - bounds.left) * rawImg.width;
      const sh = (bounds.bottom - bounds.top) * rawImg.height;
      ctx.drawImage(rawImg.element, sx, sy, sw, sh, drawX, drawY, drawW, drawH);

      const blob = await new Promise<Blob>((resolve, reject) => {
        c.toBlob(b => b ? resolve(b) : reject(new Error('toBlob failed')), 'image/png');
      });

      const centeredImg = await loadImageFromBlob(blob);

      // Upload to all logo slots
      await Promise.all(
        logoSlots.map(slot => {
          const path = `${manifest.storagePath}/${slot.id}.png`;
          return supabase.storage.from(BUCKET).upload(path, blob, { upsert: true, contentType: 'image/png' });
        }),
      );

      setImages(prev => {
        const next = { ...prev };
        logoSlots.forEach(slot => {
          if (next[slot.id]?.objectUrl?.startsWith('blob:')) {
            URL.revokeObjectURL(next[slot.id].objectUrl);
          }
          next[slot.id] = centeredImg;
        });
        return next;
      });

      // Clean up raw image
      if (rawImg.objectUrl?.startsWith('blob:')) URL.revokeObjectURL(rawImg.objectUrl);

      setStatus(`Logo "${file.name}" salvo e aplicado`);
    } catch (err: any) {
      setError(err.message || 'Erro ao carregar logo');
    }
  }, [logoSlots, manifest.storagePath]);

  const updateCharacterAlignment = useCallback((updates: Partial<CharacterAlignment>) => {
    setCharacterAlignments(prev => ({
      ...prev,
      [SHARED_CHARACTER_ALIGNMENT_KEY]: normalizeCharacterAlignment({
        ...getSharedCharacterAlignment(prev),
        ...updates,
      }),
    }));
  }, []);

  const resetCharacterAlignment = useCallback(() => {
    setCharacterAlignments(prev => ({
      ...prev,
      [SHARED_CHARACTER_ALIGNMENT_KEY]: DEFAULT_CHARACTER_ALIGNMENT,
    }));
  }, []);

  const handleAlignPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const current = getSharedCharacterAlignment(characterAlignments);
    alignDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initOffsetX: current.offsetX,
      initOffsetY: current.offsetY,
      pointerId: e.pointerId,
    };
    setIsAlignDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
  }, [characterAlignments]);

  const handleAlignPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const drag = alignDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const slot = primaryCharacterSlot;
    if (!slot) return;
    const slotHeight = slot.soHeight ?? slot.height;
    const previewScale = ALIGNMENT_PREVIEW_HEIGHT / slotHeight;
    const dx = (e.clientX - drag.startX) / previewScale;
    const dy = (e.clientY - drag.startY) / previewScale;
    updateCharacterAlignment({ offsetX: drag.initOffsetX + dx, offsetY: drag.initOffsetY + dy });
  }, [primaryCharacterSlot, updateCharacterAlignment]);

  const handleAlignPointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (alignDragRef.current?.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    alignDragRef.current = null;
    setIsAlignDragging(false);
  }, []);

  const handleExport = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Supersampling: render at 2x and export at 2x (NO downscale) for maximum quality
    const SUPERSAMPLE = 2;
    const outW = manifest.canvasWidth * SUPERSAMPLE;
    const outH = manifest.canvasHeight * SUPERSAMPLE;

    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const outCtx = outCanvas.getContext('2d', { colorSpace: 'srgb' });
    if (!outCtx) return;

    // Scale up so drawToCanvas paints at 2x
    outCtx.scale(SUPERSAMPLE, SUPERSAMPLE);

    const exportAbilityTexts = [
      texts['shared-ability-0'] || '',
      texts['shared-ability-1'] || '',
      texts['shared-ability-2'] || '',
    ];
    drawToCanvas(
      outCtx,
      manifest.canvasWidth,
      manifest.canvasHeight,
      manifest.layers,
      images,
      texts,
      difficulty,
      moldeMaskImg,
      characterAlignments,
      overlayMoldImg,
      abilityIconImgs,
      abilityBarImgEl,
      sharedCharacterContentBounds,
      exportAbilityTexts,
      SUPERSAMPLE,
    );

    // Export the full 2x resolution PNG directly — NO downscale, lossless
    outCanvas.toBlob(blob => {
      if (!blob) {
        setError('Falha ao exportar');
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `portrait-${manifest.id}-export.png`;
      a.click();
      URL.revokeObjectURL(url);
      setStatus(`PNG exportado em ${outW}×${outH}px (2× lossless)!`);
    }, 'image/png');
  }, [manifest.id, manifest.canvasWidth, manifest.canvasHeight, manifest.layers, images, texts, difficulty, moldeMaskImg, characterAlignments, overlayMoldImg, abilityIconImgs, sharedCharacterContentBounds]);

  const loadedImageCount = Object.keys(images).length;
  const previewWidth = Math.max(Math.round(manifest.canvasWidth * zoom), 1);
  const previewHeight = Math.max(Math.round(manifest.canvasHeight * zoom), 1);
  const activeAlignmentSlotHeight = primaryCharacterSlot ? (primaryCharacterSlot.soHeight ?? primaryCharacterSlot.height) : 1;
  const activeAlignmentClipPercent = alignmentPreview
    ? (alignmentPreview.localClipY / activeAlignmentSlotHeight) * 100
    : 0;

  // --- Game preset functions ---
  const saveCurrentAsGamePreset = useCallback(() => {
    if (!gameNameInput.trim()) return;
    if (!sharedLogoImage) {
      setError('Suba um logo antes de salvar o jogo');
      return;
    }
    // Convert current logo to data URL
    const c = document.createElement('canvas');
    c.width = sharedLogoImage.width;
    c.height = sharedLogoImage.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(sharedLogoImage.element, 0, 0);
    const dataUrl = c.toDataURL('image/png');

    const preset: GamePreset = {
      id: crypto.randomUUID(),
      name: gameNameInput.trim(),
      logoDataUrl: dataUrl,
      createdAt: Date.now(),
    };
    const updated = [...gamePresets, preset];
    setGamePresets(updated);
    saveGamePresets(updated);
    setActiveGameId(preset.id);
    setGameNameInput('');
    setStatus(`Jogo "${preset.name}" salvo!`);
  }, [gameNameInput, sharedLogoImage, gamePresets]);

  const loadGamePreset = useCallback(async (preset: GamePreset) => {
    setActiveGameId(preset.id);
    try {
      const img = await loadImageFromUrl(preset.logoDataUrl);
      setImages(prev => {
        const next = { ...prev };
        logoSlots.forEach(slot => {
          if (next[slot.id]?.objectUrl?.startsWith('blob:')) {
            URL.revokeObjectURL(next[slot.id].objectUrl);
          }
          next[slot.id] = img;
        });
        return next;
      });
      setStatus(`Jogo "${preset.name}" carregado`);
    } catch {
      setError('Erro ao carregar logo do preset');
    }
  }, [logoSlots]);

  const deleteGamePreset = useCallback((presetId: string) => {
    const updated = gamePresets.filter(p => p.id !== presetId);
    setGamePresets(updated);
    saveGamePresets(updated);
    if (activeGameId === presetId) setActiveGameId(null);
  }, [gamePresets, activeGameId]);

  // Auto-load game preset on mount
  useEffect(() => {
    if (initialGameId) {
      const preset = gamePresets.find(p => p.id === initialGameId);
      if (preset) loadGamePreset(preset);
    }
  }, []); // only on mount

  return (
    <>
      <div className={cn('flex flex-col gap-4', className)}>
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
            <span className="text-[10px] text-muted-foreground font-mono">
              {manifest.canvasWidth}×{manifest.canvasHeight}
            </span>
            <Button onClick={handleExport} disabled={loading || loadedImageCount === 0} size="sm" className="gap-1.5 text-xs">
              <Download className="w-3.5 h-3.5" />
              Exportar PNG
            </Button>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 text-destructive bg-destructive/10 rounded-lg p-2.5">
            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
            <span className="text-xs">{error}</span>
          </div>
        )}

        {/* === Logo do Jogo (above preview) === */}
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border bg-muted/30 flex items-center justify-between">
            <span className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Gamepad2 className="w-4 h-4 text-primary" />
              Logo do Jogo
              {activeGameId && gamePresets.find(p => p.id === activeGameId) && (
                <span className="text-[10px] bg-primary/15 text-primary px-2 py-0.5 rounded-full font-medium">
                  {gamePresets.find(p => p.id === activeGameId)!.name}
                </span>
              )}
            </span>
          </div>
          <div className="p-4">
            <div className="flex flex-wrap items-end gap-3">
              {/* Logo preview */}
              {sharedLogoImage && (
                <div className="h-14 w-28 rounded border border-border overflow-hidden bg-muted/20 flex-shrink-0">
                  <img
                    src={sharedLogoImage.objectUrl}
                    alt="Logo do jogo"
                    className="h-full w-full object-contain"
                  />
                </div>
              )}

              {/* Upload button */}
              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/*"
                className="hidden"
                onChange={e => {
                  const file = e.target.files?.[0];
                  if (file) handleLogoUpload(file);
                  e.target.value = '';
                }}
              />
              <Button
                variant={sharedLogoImage ? 'secondary' : 'outline'}
                size="sm"
                className="h-8 text-xs gap-1.5"
                onClick={() => logoInputRef.current?.click()}
              >
                <Upload className="w-3 h-3" />
                {sharedLogoImage ? 'Trocar Logo' : 'Subir Logo'}
              </Button>

              {/* Save as game preset */}
              {sharedLogoImage && (
                <div className="flex items-end gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] text-muted-foreground font-medium mr-1">Nome do jogo</label>
                    <input
                      type="text"
                      value={gameNameInput}
                      onChange={e => setGameNameInput(e.target.value)}
                      placeholder="Ex: Originais"
                      className="h-8 w-40 px-2 rounded-md bg-input border border-border text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                    />
                  </div>
                  <Button
                    size="sm"
                    className="h-8 text-xs gap-1.5"
                    disabled={!gameNameInput.trim()}
                    onClick={saveCurrentAsGamePreset}
                  >
                    <Save className="w-3 h-3" />
                    Salvar Jogo
                  </Button>
                </div>
              )}

              {/* Saved presets quick-load */}
              {gamePresets.length > 0 && (
                <div className="flex items-center gap-1.5 ml-auto">
                  <span className="text-[10px] text-muted-foreground">Jogos salvos:</span>
                  {gamePresets.map(preset => (
                    <div key={preset.id} className="flex items-center gap-0.5">
                      <button
                        onClick={() => loadGamePreset(preset)}
                        className={cn(
                          'px-2.5 py-1 rounded text-[11px] font-medium transition-colors',
                          activeGameId === preset.id
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-muted/40 text-muted-foreground hover:bg-muted/60',
                        )}
                      >
                        {preset.name}
                      </button>
                      <button
                        onClick={() => setGameToDelete(preset.id)}
                        className="text-muted-foreground/40 hover:text-destructive text-[10px] px-1 transition-colors"
                        title="Remover jogo"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* === Preview === */}
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
            <div>
              <h3 className="text-sm font-semibold text-foreground">Preview — {manifest.label}</h3>
              <p className="text-[11px] text-muted-foreground">Arraste para navegar quando ampliar · Ctrl/⌘ + scroll também funciona</p>
            </div>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => applyZoom(zoom - 0.2)}>
                <ZoomOut className="w-3.5 h-3.5" />
              </Button>
              <button
                onClick={() => applyZoom(1)}
                className="text-xs font-mono text-muted-foreground w-12 text-center hover:text-foreground transition-colors"
                title="Clique para ir a 100%"
              >
                {Math.round(zoom * 100)}%
              </button>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => applyZoom(zoom + 0.2)}>
                <ZoomIn className="w-3.5 h-3.5" />
              </Button>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => applyZoom(autoFitZoom)}>
                <RotateCcw className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>

          <div
            ref={containerRef}
            className="overflow-auto touch-none"
            onWheel={handleViewportWheel}
            style={{
              background: `repeating-conic-gradient(#c8c8c8 0% 25%, #e8e8e8 0% 50%) 50% / 16px 16px`,
              minHeight: 200,
              height: Math.max(previewHeight + 32, 200),
            }}
          >
            <div className="min-h-full min-w-full p-4">
              {loading ? (
                <div className="flex min-h-[240px] flex-col items-center justify-center gap-3 text-muted-foreground">
                  <Loader2 className="w-8 h-8 animate-spin text-primary" />
                  <span className="text-sm">Carregando assets...</span>
                </div>
              ) : loadedImageCount > 0 ? (
                <div className="relative overflow-hidden" style={{ width: previewWidth, height: previewHeight }}>
                  <canvas
                    ref={canvasRef}
                    className={cn(
                      'block origin-top-left select-none',
                      isPanning ? 'cursor-grabbing' : 'cursor-grab',
                    )}
                    style={{
                      width: previewWidth,
                      height: previewHeight,
                      imageRendering: 'auto',
                    }}
                    onPointerDown={handlePreviewPointerDown}
                    onPointerMove={handlePreviewPointerMove}
                    onPointerUp={handlePreviewPointerEnd}
                    onPointerCancel={handlePreviewPointerEnd}
                  />
                </div>
              ) : (
                <div className="flex min-h-[240px] items-center justify-center py-12 text-xs text-muted-foreground">
                  Nenhum asset carregado — associe PNGs aos slots de personagem
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="px-4 py-3 border-b border-border bg-muted/30">
              <span className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Upload className="w-4 h-4 text-primary" />
                Personagem compartilhado
              </span>
            </div>
            <div className="p-4 space-y-3">
              <input
                ref={sharedCharacterInputRef}
                type="file"
                accept="image/png,image/*"
                className="hidden"
                onChange={e => {
                  const file = e.target.files?.[0];
                  if (file) handleSharedCharacterUpload(file);
                  e.target.value = '';
                }}
              />
              <label className="text-[11px] text-muted-foreground font-medium">
                O mesmo PNG e o mesmo alinhamento serão usados no Player 1 e no Player 2.
              </label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Button
                  variant={sharedCharacterImage ? 'secondary' : 'outline'}
                  size="sm"
                  className="h-8 text-xs gap-1.5 w-full"
                  onClick={() => sharedCharacterInputRef.current?.click()}
                >
                  <Upload className="w-3 h-3" />
                  {sharedCharacterImage ? 'Trocar PNG' : 'Associar PNG'}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs gap-1.5 w-full"
                  disabled={!sharedCharacterImage || !primaryCharacterSlot}
                  onClick={() => setIsAlignmentOpen(true)}
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  Alinhar imagem
                </Button>
              </div>
              {sharedCharacterImage && (
                <>
                  <div className="h-16 rounded border border-border overflow-hidden bg-muted/20">
                    <img
                      src={sharedCharacterImage.objectUrl}
                      alt="Personagem compartilhado"
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <p className="text-[10px] text-muted-foreground font-mono">
                    zoom {sharedCharacterAlignment.scale.toFixed(2)} · x {Math.round(sharedCharacterAlignment.offsetX)} · y {Math.round(sharedCharacterAlignment.offsetY)}
                  </p>
                </>
              )}
            </div>
          </div>




          <div className="relative rounded-xl border border-border bg-card overflow-visible">
            <button
              onClick={() => setTextPanelOpen(!textPanelOpen)}
              className="w-full flex items-center justify-between px-4 py-3 hover:bg-muted/30 transition-colors"
            >
              <span className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Type className="w-4 h-4 text-primary" />
                Textos ({textLayers.length})
              </span>
              {textPanelOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>

            {textPanelOpen && (
          <div className="px-4 pb-4 space-y-3 border-t border-border">
                <div className="pt-3 space-y-1">
                  <label className="text-[11px] text-muted-foreground font-medium">Nome do Personagem</label>
                  <input
                    type="text"
                    value={texts['shared-name'] ?? ''}
                    onChange={e => setTexts(prev => ({ ...prev, 'shared-name': e.target.value }))}
                    placeholder="CHARACTER"
                    maxLength={43}
                    className="w-full h-9 px-3 rounded-md bg-input border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2 pt-2">
                  <div className="space-y-1">
                    <label className="text-[10px] text-muted-foreground font-medium">Life</label>
                    <input
                      type="text"
                      value={texts['shared-life'] ?? ''}
                      onChange={e => setTexts(prev => ({ ...prev, 'shared-life': e.target.value }))}
                      placeholder="1000"
                      className="w-full h-8 px-2 rounded-md bg-input border border-border text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-muted-foreground font-medium">Power</label>
                    <input
                      type="text"
                      value={texts['shared-power'] ?? ''}
                      onChange={e => setTexts(prev => ({ ...prev, 'shared-power': e.target.value }))}
                      placeholder="3000"
                      className="w-full h-8 px-2 rounded-md bg-input border border-border text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-muted-foreground font-medium">Attack</label>
                    <input
                      type="text"
                      value={texts['shared-attack'] ?? ''}
                      onChange={e => setTexts(prev => ({ ...prev, 'shared-attack': e.target.value }))}
                      placeholder="100"
                      className="w-full h-8 px-2 rounded-md bg-input border border-border text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                    />
                  </div>
                </div>
                <div className="pt-2 space-y-1">
                  <label className="text-[11px] text-muted-foreground font-medium">Burst Level</label>
                  <input
                    type="text"
                    value={texts['shared-burst-level'] ?? ''}
                    onChange={e => setTexts(prev => ({ ...prev, 'shared-burst-level': e.target.value }))}
                    placeholder="3"
                    className="w-full h-9 px-3 rounded-md bg-input border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                </div>
                <div className="pt-2 space-y-2">
                  <label className="text-[11px] text-muted-foreground font-medium">Abilities (até 3)</label>
                  {[0, 1, 2].map(slotIdx => (
                    <div key={slotIdx} className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={texts[`shared-ability-${slotIdx}`] ?? ''}
                        onChange={e => setTexts(prev => ({ ...prev, [`shared-ability-${slotIdx}`]: e.target.value }))}
                        placeholder={`Ability ${slotIdx + 1}`}
                        className="w-full h-9 px-3 rounded-md bg-input border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                      />
                      <div className="relative w-full">
                        <button
                          type="button"
                          onClick={() => setAbilityDropdownOpen(prev => prev === slotIdx ? null : slotIdx)}
                          className="w-full h-9 px-2 rounded-md bg-input border border-border text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring flex items-center gap-1"
                        >
                          {abilityTypeIds[slotIdx] && ABILITY_TYPE_ICONS[abilityTypeIds[slotIdx]] ? (
                            <>
                              <img src={ABILITY_TYPE_ICONS[abilityTypeIds[slotIdx]].src} alt="" className="w-5 h-5 object-contain shrink-0" />
                              <span className="truncate text-left">{ABILITY_TYPE_ICONS[abilityTypeIds[slotIdx]].label}</span>
                            </>
                          ) : (
                            <span className="text-muted-foreground">Tipo</span>
                          )}
                          <ChevronDown className="w-3 h-3 ml-auto opacity-50 shrink-0" />
                        </button>
                        {abilityDropdownOpen === slotIdx && (
                          <div className="absolute right-0 bottom-full mb-1 z-[70] w-full rounded-md border border-border bg-popover shadow-lg">
                            <div className="max-h-56 overflow-y-auto p-1">
                              <button
                                type="button"
                                className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground"
                                onClick={() => {
                                  setAbilityTypeIds(prev => { const n = [...prev] as [string, string, string]; n[slotIdx] = ''; return n; });
                                  setTexts(prev => ({ ...prev, [`shared-ability-${slotIdx}`]: '' }));
                                  setAbilityDropdownOpen(null);
                                }}
                              >
                                <span className="text-muted-foreground">Sem ícone</span>
                              </button>
                              {Object.entries(ABILITY_TYPE_ICONS).map(([id, { src, label }]) => (
                                <button
                                  key={id}
                                  type="button"
                                  className={cn(
                                    'flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground',
                                    abilityTypeIds[slotIdx] === id && 'bg-accent text-accent-foreground',
                                  )}
                                  onClick={() => {
                                    setAbilityTypeIds(prev => { const n = [...prev] as [string, string, string]; n[slotIdx] = id; return n; });
                                    setTexts(prev => ({ ...prev, [`shared-ability-${slotIdx}`]: label }));
                                    setAbilityDropdownOpen(null);
                                  }}
                                >
                                  <img src={src} alt={label} className="w-6 h-6 object-contain shrink-0" />
                                  <span className="truncate">{label}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="px-4 py-3 border-b border-border bg-muted/30">
              <span className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Shield className="w-4 h-4 text-primary" />
                Dificuldade
              </span>
            </div>
            <div className="p-4 space-y-2">
              {difficultyLayers.map(layer => (
                <button
                  key={layer.id}
                  onClick={() => setDifficulty(layer.difficultyValue!)}
                  className={cn(
                    'w-full text-left px-3 py-2 rounded-md text-sm font-medium transition-colors',
                    difficulty === layer.difficultyValue
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted/30 text-muted-foreground hover:bg-muted/50',
                  )}
                >
                  {layer.name}
                </button>
              ))}
            </div>
          </div>

          {/* Overlay mold (3D depth) selector */}
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="px-4 py-3 border-b border-border bg-muted/30">
              <span className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Layers className="w-4 h-4 text-primary" />
                Molde 3D
              </span>
            </div>
            <div className="p-4 space-y-2">
              <button
                onClick={() => setOverlayMoldVariant(-1)}
                className={cn(
                  'w-full text-left px-3 py-2 rounded-md text-sm font-medium transition-colors',
                  overlayMoldVariant === -1
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted/30 text-muted-foreground hover:bg-muted/50',
                )}
              >
                Desligado
              </button>
              {[1, 2, 3, 4, 5, 6].map(i => (
                <button
                  key={i}
                  onClick={() => setOverlayMoldVariant(i)}
                  className={cn(
                    'w-full text-left px-3 py-2 rounded-md text-sm font-medium transition-colors',
                    overlayMoldVariant === i
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted/30 text-muted-foreground hover:bg-muted/50',
                  )}
                >
                  Corte {i}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* PSD Transform Extractor */}
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border bg-muted/30">
            <span className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Layers className="w-4 h-4 text-primary" />
              Extrair Transformações do PSD
            </span>
          </div>
          <div className="p-4 space-y-3">
            <label className="text-[11px] text-muted-foreground font-medium">
              Envie o PSD original para extrair os pontos exatos dos Smart Objects (Traçado, etc.)
            </label>
            <input
              type="file"
              accept=".psd"
              className="hidden"
              id="psd-extract-input"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                e.target.value = '';
                setStatus('Processando PSD (só metadados)... aguarde');
                setPsdExtractResult(null);
                try {
                  const { readPsd } = await import('ag-psd');
                  const buffer = await file.arrayBuffer();
                  const psd = readPsd(new Uint8Array(buffer), {
                    skipLayerImageData: true,
                    skipCompositeImageData: true,
                    skipThumbnail: true,
                  });

                  type LayerInfo = { name: string; left: number; top: number; width: number; height: number; visible: boolean; opacity: number; type: string };
                  type TL = { name: string; left: number; top: number; width: number; height: number; text: string; fontSize: number; fontFamily: string; color: string; justification: string };
                  type Bounds = { left: number; top: number; right: number; bottom: number };
                  const allLayers: LayerInfo[] = [];
                  const textResults: TL[] = [];

                  const normalizeOpacity = (value: unknown) => {
                    if (typeof value !== 'number' || !Number.isFinite(value)) return 100;
                    const pct = value <= 1 ? value * 100 : value <= 255 ? (value / 255) * 100 : value;
                    return Math.max(0, Math.min(100, Math.round(pct)));
                  };

                  const mergeBounds = (items: Array<Bounds | null>): Bounds | null => {
                    const valid = items.filter((item): item is Bounds => Boolean(item));
                    if (valid.length === 0) return null;
                    return valid.reduce((acc, item) => ({
                      left: Math.min(acc.left, item.left),
                      top: Math.min(acc.top, item.top),
                      right: Math.max(acc.right, item.right),
                      bottom: Math.max(acc.bottom, item.bottom),
                    }));
                  };

                  const getOwnBounds = (layer: any): Bounds | null => {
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
                  };

                  function walk(children: any[] | undefined, depth = 0): Array<Bounds | null> {
                    if (!children) return [];
                    const results: Array<Bounds | null> = [];

                    for (const layer of children) {
                      const childBoundsList = walk(layer.children, depth + 1);
                      const ownBounds = getOwnBounds(layer);
                      const resolvedBounds = ownBounds ?? mergeBounds(childBoundsList);

                      const left = resolvedBounds?.left ?? (layer.left ?? 0);
                      const top = resolvedBounds?.top ?? (layer.top ?? 0);
                      const width = resolvedBounds ? Math.max(0, resolvedBounds.right - resolvedBounds.left) : 0;
                      const height = resolvedBounds ? Math.max(0, resolvedBounds.bottom - resolvedBounds.top) : 0;
                      const isGroup = !!(layer.children?.length);
                      const prefix = '  '.repeat(depth);

                      allLayers.push({
                        name: `${prefix}${layer.name ?? '(sem nome)'}`,
                        left,
                        top,
                        width,
                        height,
                        visible: !layer.hidden,
                        opacity: normalizeOpacity(layer.opacity),
                        type: isGroup ? 'grupo' : (layer.text?.text ? 'texto' : (layer.placedLayer ? 'smart-object' : 'camada')),
                      });

                      if (layer.text?.text) {
                        const style = layer.text.style ?? {};
                        const runs = layer.text.styleRuns ?? [];
                        const firstRun = runs[0]?.style ?? style;
                        const color = firstRun.fillColor ?? firstRun.color ?? style.fillColor ?? style.color;
                        const toC = (v: number) => {
                          if (v > 1) return Math.round(v / 257);
                          return Math.round(v * 255);
                        };
                        const colorStr = color
                          ? `rgb(${toC(color.r ?? color.l ?? 0)}, ${toC(color.g ?? color.a ?? 0)}, ${toC(color.b ?? 0)})`
                          : 'branco';

                        textResults.push({
                          name: layer.name ?? '(sem nome)',
                          left,
                          top,
                          width,
                          height,
                          text: (layer.text.text ?? '').replace(/\r/g, '\\n').trim(),
                          fontSize: firstRun.fontSize ?? style.fontSize ?? 0,
                          fontFamily: firstRun.font?.name ?? style.font?.name ?? '?',
                          color: colorStr,
                          justification: layer.text.paragraphStyle?.justification ?? style.justification ?? 'left',
                        });
                      }

                      results.push(resolvedBounds ?? null);
                    }

                    return results;
                  }

                  walk(psd.children);

                  const layerLines = allLayers.map(l => {
                    const vis = l.visible ? '👁' : '🚫';
                    return `${vis} [${l.type}] ${l.name}\n   pos:(${l.left}, ${l.top})  tam:${l.width}×${l.height}  opac:${l.opacity}%`;
                  });

                  const textLines = textResults.map(t => {
                    return `"${t.name}" pos:(${t.left}, ${t.top}) ${t.width}×${t.height}\n  texto: "${t.text}"\n  fonte: ${t.fontFamily} ${t.fontSize.toFixed(2)}pt | cor: ${t.color} | align: ${t.justification}`;
                  });

                  const output: string[] = [];
                  output.push(`📋 ${allLayers.length} Camadas:\n\n${layerLines.join('\n\n')}`);
                  if (textLines.length > 0) output.push(`✏️ ${textResults.length} Textos (detalhe):\n\n${textLines.join('\n\n')}`);

                  setPsdExtractResult(output.join('\n\n─────────────────\n\n'));
                  setStatus('PSD processado com sucesso!');
                } catch (err: any) {
                  setError(err.message || 'Erro ao processar PSD');
                  setStatus('Erro no PSD');
                }
              }}
            />
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs gap-1.5 w-full"
              onClick={() => document.getElementById('psd-extract-input')?.click()}
            >
              <Upload className="w-3 h-3" />
              Enviar PSD e Extrair Pontos
            </Button>
            {psdExtractResult && (
              <pre className="text-[10px] text-foreground bg-muted/30 rounded-lg p-3 overflow-auto max-h-[300px] whitespace-pre-wrap font-mono border border-border">
                {psdExtractResult}
              </pre>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <button
            onClick={() => setLayerPanelOpen(!layerPanelOpen)}
            className="w-full flex items-center justify-between px-4 py-3 hover:bg-muted/30 transition-colors"
          >
            <span className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Layers className="w-4 h-4 text-primary" />
              Todas as Camadas ({imageLayers.length})
              <span className="text-[10px] text-muted-foreground font-normal">
                — {loadedImageCount} com PNG
              </span>
            </span>
            {layerPanelOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>

          {layerPanelOpen && (
            <div className="max-h-[40vh] overflow-y-auto border-t border-border">
              {imageLayers.map(layer => {
                const hasImage = Boolean(images[layer.id]);
                return (
                  <div
                    key={layer.id}
                    className={cn(
                      'px-4 py-2 border-b border-border/50 last:border-b-0 flex items-center justify-between',
                      hasImage ? 'bg-primary/5' : '',
                    )}
                  >
                    <div>
                      <span className="text-[11px] text-foreground font-medium">{layer.name}</span>
                      <p className="text-[10px] text-muted-foreground/70 font-mono">
                        {layer.left},{layer.top} · {layer.width}×{layer.height} · {layer.role}
                        {layer.transform && ' · transform ✓'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {hasImage ? (
                        <Eye className="w-3 h-3 text-primary" />
                      ) : (
                        <EyeOff className="w-3 h-3 text-muted-foreground/40" />
                      )}
                      <span className={cn('text-[9px] px-1.5 py-0.5 rounded font-semibold',
                        layer.role === 'character' ? 'bg-chart-1/20 text-chart-1' :
                        layer.role === 'difficulty' ? 'bg-chart-2/20 text-chart-2' :
                        'bg-muted text-muted-foreground'
                      )}>
                        {layer.role?.toUpperCase() ?? 'STATIC'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <Dialog open={isAlignmentOpen} onOpenChange={setIsAlignmentOpen}>
        <DialogContent className="max-w-5xl border border-border bg-card">
          <DialogHeader>
            <DialogTitle>Alinhar imagem</DialogTitle>
            <DialogDescription>
              Aqui você ajusta no Traçado 1 reto. Arraste o personagem com a mão para posicionar. O mesmo alinhamento será aplicado nos dois lados.
            </DialogDescription>
          </DialogHeader>

          {primaryCharacterSlot && sharedCharacterImage && alignmentPreview ? (
            <div className="grid gap-6 lg:grid-cols-[minmax(0,auto),1fr]">
              <div className="flex justify-center">
                <div
                  className={cn(
                    'relative rounded-xl border border-border overflow-hidden shadow-sm touch-none select-none',
                    isAlignDragging ? 'cursor-grabbing' : 'cursor-grab',
                  )}
                  style={{
                    width: alignmentPreview.previewWidth,
                    height: alignmentPreview.previewHeight,
                    background: `repeating-conic-gradient(hsl(var(--muted)) 0% 25%, hsl(var(--background)) 0% 50%) 50% / 12px 12px`,
                  }}
                  onPointerDown={handleAlignPointerDown}
                  onPointerMove={handleAlignPointerMove}
                  onPointerUp={handleAlignPointerUp}
                  onPointerCancel={handleAlignPointerUp}
                >
                  {/* Character image behind the straight guide */}
                  <img
                    src={moldePng}
                    alt="Molde do personagem"
                    className="absolute inset-0 h-full w-full pointer-events-none select-none"
                    draggable={false}
                    style={{ opacity: 0.9 }}
                  />

                  <img
                    src={tracado1Png}
                    alt="Guia reto Traçado 1"
                    className="absolute inset-0 h-full w-full pointer-events-none select-none"
                    draggable={false}
                    style={{ opacity: 0.85 }}
                  />

                  <div
                    className="absolute inset-0 overflow-hidden rounded-xl"
                    style={{
                      clipPath: activeAlignmentClipPercent > 0
                        ? `inset(${activeAlignmentClipPercent}% 0 0 0 round 12px)`
                        : undefined,
                    }}
                  >
                    <img
                      src={sharedCharacterImage.objectUrl}
                      alt="Personagem alinhado"
                      draggable={false}
                      className="absolute max-w-none select-none pointer-events-none"
                      style={{
                        left: alignmentPreview.placement.drawX * alignmentPreview.previewScale,
                        top: alignmentPreview.placement.drawY * alignmentPreview.previewScale,
                        width: alignmentPreview.placement.drawWidth * alignmentPreview.previewScale,
                        height: alignmentPreview.placement.drawHeight * alignmentPreview.previewScale,
                      }}
                    />
                  </div>

                  <div
                    className="absolute left-0 right-0 border-t-2 border-destructive/80 pointer-events-none"
                    style={{ top: alignmentPreview.localClipY * alignmentPreview.previewScale }}
                  />
                </div>
              </div>

              <div className="space-y-5">
                <div className="grid gap-2 sm:grid-cols-3">
                  <div className="rounded-lg border border-border bg-muted/20 px-3 py-2">
                    <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Zoom</div>
                    <div className="text-sm font-medium text-foreground">{sharedCharacterAlignment.scale.toFixed(2)}x</div>
                  </div>
                  <div className="rounded-lg border border-border bg-muted/20 px-3 py-2">
                    <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Offset X</div>
                    <div className="text-sm font-medium text-foreground">{Math.round(sharedCharacterAlignment.offsetX)} px</div>
                  </div>
                  <div className="rounded-lg border border-border bg-muted/20 px-3 py-2">
                    <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Offset Y</div>
                    <div className="text-sm font-medium text-foreground">{Math.round(sharedCharacterAlignment.offsetY)} px</div>
                  </div>
                </div>

                <div className="rounded-lg border border-border bg-muted/20 px-4 py-3 text-sm text-muted-foreground">
                  O ajuste é feito no slot reto 475×971, e esse mesmo resultado entra automaticamente no Player 1 e no Player 2.
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <label className="text-sm font-medium text-foreground">Zoom</label>
                    <span className="text-xs text-muted-foreground">Aumenta ou diminui a personagem</span>
                  </div>
                  <Slider
                    min={0.5}
                    max={2.5}
                    step={0.01}
                    value={[sharedCharacterAlignment.scale]}
                    onValueChange={([value]) => updateCharacterAlignment({ scale: value ?? 1 })}
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <label className="text-sm font-medium text-foreground">Mover horizontalmente</label>
                    <span className="text-xs text-muted-foreground">Esquerda / direita</span>
                  </div>
                  <Slider
                    min={-220}
                    max={220}
                    step={1}
                    value={[sharedCharacterAlignment.offsetX]}
                    onValueChange={([value]) => updateCharacterAlignment({ offsetX: value ?? 0 })}
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <label className="text-sm font-medium text-foreground">Mover verticalmente</label>
                    <span className="text-xs text-muted-foreground">Cima / baixo</span>
                  </div>
                  <Slider
                    min={-320}
                    max={320}
                    step={1}
                    value={[sharedCharacterAlignment.offsetY]}
                    onValueChange={([value]) => updateCharacterAlignment({ offsetY: value ?? 0 })}
                  />
                </div>

                <div className="flex flex-wrap gap-2 pt-2">
                  <Button
                    variant="secondary"
                    onClick={() => {
                      updateCharacterAlignment({ ...DEFAULT_CHARACTER_ALIGNMENT });
                    }}
                  >
                    Centralizar
                  </Button>
                  <Button variant="outline" onClick={resetCharacterAlignment}>
                    Resetar posição
                  </Button>
                  <Button onClick={() => setIsAlignmentOpen(false)}>
                    Aplicar
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-border bg-muted/20 p-4 text-sm text-muted-foreground">
              Suba um PNG para abrir a tela de alinhamento.
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Confirmation dialog for deleting a game preset */}
      <AlertDialog open={!!gameToDelete} onOpenChange={(open) => { if (!open) setGameToDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar jogo?</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja apagar este jogo salvo? Essa ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (gameToDelete) deleteGamePreset(gameToDelete);
                setGameToDelete(null);
              }}
            >
              Apagar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
