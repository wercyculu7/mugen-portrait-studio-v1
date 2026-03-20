import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

/* ═══════════════════════════════════════════════
   SFF v2 binary types
   ═══════════════════════════════════════════════ */

interface SpriteNode {
  groupNo: number;
  itemNo: number;
  width: number;
  height: number;
  axisX: number;
  axisY: number;
  linkedIndex: number;
  format: number;
  colorDepth: number;
  dataOffset: number;
  dataLength: number;
  paletteIndex: number;
  flags: number;
}

interface PaletteNode {
  groupNo: number;
  itemNo: number;
  numColors: number;
  linkedIndex: number;
  dataOffset: number;
  dataLength: number;
}

interface SpriteInfo {
  node: SpriteNode;
  data: Uint8Array | null;
  useTdata: boolean;
  originalIndex: number;
}

interface PaletteInfo {
  node: PaletteNode;
  data: Uint8Array | null;
}

/* ═══════════════════════════════════════════════
   PNG dimension reader
   ═══════════════════════════════════════════════ */

function getPngDimensions(data: Uint8Array): { width: number; height: number } {
  if (data.length < 24) throw new Error("PNG data too small");
  // Verify PNG signature
  if (data[0] !== 0x89 || data[1] !== 0x50 || data[2] !== 0x4e || data[3] !== 0x47) {
    throw new Error("Not a valid PNG file");
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return {
    width: view.getUint32(16, false),   // big-endian
    height: view.getUint32(20, false),
  };
}

/* ═══════════════════════════════════════════════
   SFF v2 processor
   ═══════════════════════════════════════════════ */

function processSffV2(
  sffBytes: Uint8Array,
  newPortraits: Map<number, Uint8Array>,
): Uint8Array {
  if (sffBytes.length < 512) throw new Error("File too small to be SFF");

  const buf = new DataView(sffBytes.buffer, sffBytes.byteOffset, sffBytes.byteLength);

  // ── Validate signature ──
  const sig = new TextDecoder().decode(sffBytes.slice(0, 11));
  if (sig !== "ElecbyteSpr") throw new Error("Invalid SFF file — signature mismatch");

  const verHi = buf.getUint8(15);
  if (verHi < 2) {
    throw new Error(
      `SFF v1 detected. This tool only supports SFF v2 (MUGEN 1.0/1.1). ` +
      `Please convert your SFF to v2 format using Fighter Factory first.`
    );
  }

  // ── Read header ──
  const spriteOffset  = buf.getUint32(36, true);
  const spriteTotal   = buf.getUint32(40, true);
  const paletteOffset = buf.getUint32(44, true);
  const paletteTotal  = buf.getUint32(48, true);
  const ldataOffset   = buf.getUint32(52, true);
  const ldataLength   = buf.getUint32(56, true);
  const tdataOffset   = buf.getUint32(60, true);
  const tdataLength   = buf.getUint32(64, true);

  console.log(`SFF v2: ${spriteTotal} sprites, ${paletteTotal} palettes`);
  console.log(`LData: offset=${ldataOffset} len=${ldataLength}`);
  console.log(`TData: offset=${tdataOffset} len=${tdataLength}`);

  // ── Read all sprite nodes ──
  const sprites: SpriteInfo[] = [];
  for (let i = 0; i < spriteTotal; i++) {
    const off = spriteOffset + i * 28;
    if (off + 28 > sffBytes.length) break;

    const node: SpriteNode = {
      groupNo:     buf.getUint16(off, true),
      itemNo:      buf.getUint16(off + 2, true),
      width:       buf.getUint16(off + 4, true),
      height:      buf.getUint16(off + 6, true),
      axisX:       buf.getUint16(off + 8, true),
      axisY:       buf.getUint16(off + 10, true),
      linkedIndex: buf.getUint16(off + 12, true),
      format:      buf.getUint8(off + 14),
      colorDepth:  buf.getUint8(off + 15),
      dataOffset:  buf.getUint32(off + 16, true),
      dataLength:  buf.getUint32(off + 20, true),
      paletteIndex: buf.getUint16(off + 24, true),
      flags:       buf.getUint16(off + 26, true),
    };

    const useTdata = (node.flags & 1) === 1;
    let data: Uint8Array | null = null;

    if (node.dataLength > 0) {
      const base = useTdata ? tdataOffset : ldataOffset;
      const start = base + node.dataOffset;
      const end = start + node.dataLength;
      if (end <= sffBytes.length) {
        data = sffBytes.slice(start, end);
      }
    }

    sprites.push({ node, data, useTdata, originalIndex: i });
  }

  // ── Read all palette nodes ──
  const palettes: PaletteInfo[] = [];
  for (let i = 0; i < paletteTotal; i++) {
    const off = paletteOffset + i * 16;
    if (off + 16 > sffBytes.length) break;

    const pNode: PaletteNode = {
      groupNo:     buf.getUint16(off, true),
      itemNo:      buf.getUint16(off + 2, true),
      numColors:   buf.getUint16(off + 4, true),
      linkedIndex: buf.getUint16(off + 6, true),
      dataOffset:  buf.getUint32(off + 8, true),
      dataLength:  buf.getUint32(off + 12, true),
    };

    let pData: Uint8Array | null = null;
    if (pNode.dataLength > 0) {
      const start = ldataOffset + pNode.dataOffset;
      const end = start + pNode.dataLength;
      if (end <= sffBytes.length) {
        pData = sffBytes.slice(start, end);
      }
    }

    palettes.push({ node: pNode, data: pData });
  }

  // ── Find & remove group 9000 items 0-3 ──
  const removedIndices = new Set<number>();
  const keptSprites: SpriteInfo[] = [];

  for (const s of sprites) {
    if (s.node.groupNo === 9000 && s.node.itemNo >= 0 && s.node.itemNo <= 3) {
      removedIndices.add(s.originalIndex);
      console.log(`Removing sprite group=${s.node.groupNo} item=${s.node.itemNo} (${s.node.width}x${s.node.height})`);
    } else {
      keptSprites.push(s);
    }
  }

  // Also remove sprites linked to removed sprites
  const finalKept = keptSprites.filter(s => {
    if (s.data === null) {
      if (removedIndices.has(s.node.linkedIndex)) {
        console.log(`Removing linked sprite (was linked to removed index ${s.node.linkedIndex})`);
        removedIndices.add(s.originalIndex);
        return false;
      }
    }
    return true;
  });

  // ── Build old→new index mapping ──
  const indexMap = new Map<number, number>();
  finalKept.forEach((s, newIdx) => {
    indexMap.set(s.originalIndex, newIdx);
  });

  // ── Create new portrait sprites ──
  const newPortraitSprites: SpriteInfo[] = [];
  for (const [itemNo, pngData] of newPortraits) {
    const dims = getPngDimensions(pngData);
    console.log(`Adding portrait 9000,${itemNo}: ${dims.width}x${dims.height} (${pngData.length} bytes)`);

    newPortraitSprites.push({
      node: {
        groupNo: 9000,
        itemNo,
        width: dims.width,
        height: dims.height,
        axisX: 0,
        axisY: 0,
        linkedIndex: 0,
        format: 12,      // PNG32
        colorDepth: 32,
        dataOffset: 0,    // will be set during rebuild
        dataLength: pngData.length,
        paletteIndex: 0,
        flags: 0,         // ldata
      },
      data: pngData,
      useTdata: false,
      originalIndex: -1,
    });
  }

  // ── Final sprite list ──
  const allSprites = [...finalKept, ...newPortraitSprites];

  // Update linked indices for kept sprites
  for (const s of allSprites) {
    if (s.data === null && s.originalIndex >= 0) {
      const newIdx = indexMap.get(s.node.linkedIndex);
      if (newIdx !== undefined) {
        s.node.linkedIndex = newIdx;
      }
    }
  }

  // ── Rebuild ldata ──
  const ldataChunks: Uint8Array[] = [];
  let ldataPos = 0;

  // Palette data first
  for (const p of palettes) {
    if (p.data) {
      p.node.dataOffset = ldataPos;
      ldataChunks.push(p.data);
      ldataPos += p.data.length;
    }
  }

  // Sprite ldata (non-tdata sprites)
  for (const s of allSprites) {
    if (s.data && !s.useTdata) {
      s.node.dataOffset = ldataPos;
      s.node.dataLength = s.data.length;
      ldataChunks.push(s.data);
      ldataPos += s.data.length;
    }
  }

  const newLDataLen = ldataPos;

  // ── Rebuild tdata ──
  const tdataChunks: Uint8Array[] = [];
  let tdataPos = 0;

  for (const s of allSprites) {
    if (s.data && s.useTdata) {
      s.node.dataOffset = tdataPos;
      s.node.dataLength = s.data.length;
      tdataChunks.push(s.data);
      tdataPos += s.data.length;
    }
  }

  const newTDataLen = tdataPos;

  // ── Calculate new file layout ──
  const newSpriteOffset  = 512;
  const newSpriteCount   = allSprites.length;
  const newPaletteOffset = newSpriteOffset + newSpriteCount * 28;
  const newPaletteCount  = palettes.length;
  const newLDataOffset   = newPaletteOffset + newPaletteCount * 16;
  const newTDataOffset   = newLDataOffset + newLDataLen;
  const totalSize        = newTDataOffset + newTDataLen;

  console.log(`Output: ${totalSize} bytes, ${newSpriteCount} sprites`);

  // ── Write output ──
  const output  = new Uint8Array(totalSize);
  const outView = new DataView(output.buffer);

  // Copy original header (first 512 bytes)
  output.set(sffBytes.slice(0, Math.min(512, sffBytes.length)));

  // Update header fields
  outView.setUint32(36, newSpriteOffset, true);
  outView.setUint32(40, newSpriteCount, true);
  outView.setUint32(44, newPaletteOffset, true);
  outView.setUint32(48, newPaletteCount, true);
  outView.setUint32(52, newLDataOffset, true);
  outView.setUint32(56, newLDataLen, true);
  outView.setUint32(60, newTDataOffset, true);
  outView.setUint32(64, newTDataLen, true);

  // Write sprite nodes
  for (let i = 0; i < allSprites.length; i++) {
    const s = allSprites[i].node;
    const off = newSpriteOffset + i * 28;
    outView.setUint16(off, s.groupNo, true);
    outView.setUint16(off + 2, s.itemNo, true);
    outView.setUint16(off + 4, s.width, true);
    outView.setUint16(off + 6, s.height, true);
    outView.setUint16(off + 8, s.axisX, true);
    outView.setUint16(off + 10, s.axisY, true);
    outView.setUint16(off + 12, s.linkedIndex, true);
    outView.setUint8(off + 14, s.format);
    outView.setUint8(off + 15, s.colorDepth);
    outView.setUint32(off + 16, s.dataOffset, true);
    outView.setUint32(off + 20, s.dataLength, true);
    outView.setUint16(off + 24, s.paletteIndex, true);
    outView.setUint16(off + 26, s.flags, true);
  }

  // Write palette nodes
  for (let i = 0; i < palettes.length; i++) {
    const p = palettes[i].node;
    const off = newPaletteOffset + i * 16;
    outView.setUint16(off, p.groupNo, true);
    outView.setUint16(off + 2, p.itemNo, true);
    outView.setUint16(off + 4, p.numColors, true);
    outView.setUint16(off + 6, p.linkedIndex, true);
    outView.setUint32(off + 8, p.dataOffset, true);
    outView.setUint32(off + 12, p.dataLength, true);
  }

  // Write ldata
  let writePos = newLDataOffset;
  for (const chunk of ldataChunks) {
    output.set(chunk, writePos);
    writePos += chunk.length;
  }

  // Write tdata
  writePos = newTDataOffset;
  for (const chunk of tdataChunks) {
    output.set(chunk, writePos);
    writePos += chunk.length;
  }

  return output;
}

/* ═══════════════════════════════════════════════
   HTTP handler
   ═══════════════════════════════════════════════ */

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const formData = await req.formData();

    const sffFile = formData.get("sff") as File | null;
    if (!sffFile) {
      throw new Error("No SFF file provided. Send the file as 'sff' in multipart form data.");
    }

    // Size check (~25MB limit for safe processing)
    if (sffFile.size > 25 * 1024 * 1024) {
      throw new Error(
        `SFF file too large (${(sffFile.size / 1024 / 1024).toFixed(1)}MB). ` +
        `Maximum supported: 25MB. Please use Fighter Factory for larger files.`
      );
    }

    const sffBytes = new Uint8Array(await sffFile.arrayBuffer());

    // Collect portrait PNGs
    const portraits = new Map<number, Uint8Array>();
    for (let i = 0; i <= 3; i++) {
      const png = formData.get(`portrait_${i}`) as File | null;
      if (png) {
        portraits.set(i, new Uint8Array(await png.arrayBuffer()));
      }
    }

    if (portraits.size === 0) {
      throw new Error("At least one portrait PNG is required (portrait_0 through portrait_3).");
    }

    console.log(`Processing SFF: ${sffFile.name} (${(sffFile.size / 1024).toFixed(0)}KB), ${portraits.size} portrait(s)`);

    const result = processSffV2(sffBytes, portraits);

    const filename = sffFile.name?.replace(/\.sff$/i, "-edited.sff") || "edited.sff";

    return new Response(result.buffer, {
      headers: {
        ...corsHeaders,
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("SFF processing error:", message);
    return new Response(JSON.stringify({ error: message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
