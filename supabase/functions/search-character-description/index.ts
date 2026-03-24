import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

/**
 * search-character-description v3.1 — PIPELINE: Perplexity (web) + OpenAI (cruzamento)
 *
 * ETAPA 1: Dados locais chegam do frontend (localDescription, characterName, author)
 * ETAPA 2: Perplexity faz busca REAL na internet (SEMPRE, obrigatória)
 * ETAPA 3: OpenAI cruza dados locais + web e retorna resultado final
 */

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// ─── ETAPA 2: Busca web REAL via Perplexity ───

interface WebSearchResult {
  content: string;
  citations: string[];
  error?: string;
}

async function searchWeb(
  perplexityKey: string,
  queries: string[],
): Promise<WebSearchResult> {
  const combinedQuery = queries.join("\n");

  try {
    const res = await fetch("https://api.perplexity.ai/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${perplexityKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "sonar",
        messages: [
          {
            role: "system",
            content:
              "You are a MUGEN fighting game character researcher. Return all relevant information you find: character origin, franchise, story/lore, author/creator, and any known alternate names. Be factual and cite sources. If the character is from a known franchise (Street Fighter, KOF, Marvel, etc), include canon lore. For original MUGEN creations, include whatever community info exists.",
          },
          {
            role: "user",
            content: `Search for information about this MUGEN character:\n\n${combinedQuery}\n\nReturn everything you find: origin, story, author, franchise, alternate names.`,
          },
        ],
        temperature: 0.1,
      }),
    });

    if (!res.ok) {
      const t = await res.text();
      console.error("Perplexity error:", res.status, t);
      if (res.status === 429) return { content: "", citations: [], error: "Perplexity rate limited" };
      if (res.status === 402) return { content: "", citations: [], error: "Perplexity credits exhausted" };
      return { content: "", citations: [], error: `Perplexity ${res.status}` };
    }

    const data = await res.json();
    const content = data.choices?.[0]?.message?.content || "";
    const citations = data.citations || [];
    return { content, citations };
  } catch (err) {
    console.error("Perplexity fetch error:", err);
    return { content: "", citations: [], error: String(err) };
  }
}

// ─── ETAPA 3: Cruzamento via OpenAI ───

interface CrossReferenceInput {
  characterName: string;
  franchise?: string;
  author?: string;
  localDescription?: string;
  webData: string;
  webCitations: string[];
}

async function crossReference(
  openaiKey: string,
  input: CrossReferenceInput,
): Promise<{ found: boolean; description?: string; author?: string; knownAs?: string; source?: string; confidence?: number }> {
  const localBlock = [
    input.characterName ? `Character Name: ${input.characterName}` : "",
    input.author ? `Author (from .def file): ${input.author}` : "",
    input.franchise ? `Franchise hint: ${input.franchise}` : "",
    input.localDescription ? `Local description (from files):\n${input.localDescription.slice(0, 8000)}` : "No local description found.",
  ].filter(Boolean).join("\n\n");

  const webBlock = input.webData
    ? `Web search results:\n${input.webData.slice(0, 8000)}${input.webCitations.length > 0 ? `\n\nSources: ${input.webCitations.join(", ")}` : ""}`
    : "No web results found.";

  const systemPrompt = `You are a MUGEN character archivist. You have TWO sources of information:
1) LOCAL DATA — extracted from the character's own files (HIGHEST priority for author and technical data)
2) WEB DATA — found via internet search (good for story, lore, franchise info)

CROSSREFERENCING RULES:
- Author: ALWAYS prefer the .def file author. Only use web if .def is empty.
- Story/Description: Combine local + web. Local first, web complements. Write in English.
- Character Name: Use the most consistent between sources.
- KnownAs: Check both sources. If the character has alternate names, list them.
- Moves/Commands: NEVER include (handled separately).
- If local description exists in a foreign language, translate it to English and enrich with web data.
- If no local description, use web data entirely.
- NEVER fabricate information. If unsure, say so.

CONFIDENCE SCORING:
+40 if local files have useful data
+40 if web search found relevant results  
+20 if both sources agree/complement each other
If total < 60, mark as "uncertain data"

Respond with JSON only:
{"found":true,"description":"...","author":"...","knownAs":"...","source":"local+web","confidence":80}
or {"found":false,"reason":"..."}`;

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${openaiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4.1",
      temperature: 0.2,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: `LOCAL DATA:\n${localBlock}\n\n---\n\nWEB DATA:\n${webBlock}` },
      ],
    }),
  });

  if (!res.ok) {
    const t = await res.text();
    console.error("OpenAI crossref error:", res.status, t);
    if (res.status === 429) throw new Error("OpenAI rate limited");
    if (res.status === 402) throw new Error("OpenAI credits exhausted");
    throw new Error(`OpenAI error ${res.status}`);
  }

  const data = await res.json();
  const content = data.choices?.[0]?.message?.content || "";
  const jsonMatch = content.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return { found: false };

  try {
    return JSON.parse(jsonMatch[0]);
  } catch {
    console.error("Failed to parse crossref JSON:", content);
    return { found: false };
  }
}

// ─── MAIN HANDLER ───

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { characterName, franchise, author, localDescription, documentUrls } = await req.json();

    if (!characterName && !localDescription) {
      return json({ error: "characterName or localDescription is required" }, 400);
    }

    const PERPLEXITY_API_KEY = Deno.env.get("PERPLEXITY_API_KEY");
    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");

    if (!OPENAI_API_KEY) {
      return json({ error: "OPENAI_API_KEY not configured" }, 500);
    }

    const name = characterName || "Unknown";

    // ─── ETAPA 2: Busca web OBRIGATÓRIA via Perplexity ───
    let webResult: WebSearchResult = { content: "", citations: [] };

    if (PERPLEXITY_API_KEY) {
      const queries = [
        `${name} MUGEN character`,
        `${name} fighting game character story lore`,
        author ? `${name} MUGEN author ${author}` : "",
        franchise ? `${name} ${franchise}` : "",
      ].filter(Boolean);

      // Add document URLs found in the character's TXT files
      const urls = Array.isArray(documentUrls) ? documentUrls : [];
      if (urls.length > 0) {
        queries.push(`Check these URLs related to this character: ${urls.join(" ")}`);
      }

      console.log("Perplexity queries:", queries);
      webResult = await searchWeb(PERPLEXITY_API_KEY, queries);
      console.log("Perplexity result length:", webResult.content.length, "citations:", webResult.citations.length);
      if (webResult.error) {
        console.warn("Perplexity warning:", webResult.error);
      }
    } else {
      console.warn("PERPLEXITY_API_KEY not set — skipping web search, using OpenAI only");
    }

    // ─── ETAPA 3: Cruzamento via OpenAI ───
    const result = await crossReference(OPENAI_API_KEY, {
      characterName: name,
      franchise,
      author,
      localDescription,
      webData: webResult.content,
      webCitations: webResult.citations,
    });

    return json({
      ...result,
      _debug: {
        perplexityUsed: !!PERPLEXITY_API_KEY,
        perplexityError: webResult.error || null,
        webContentLength: webResult.content.length,
        webCitationsCount: webResult.citations.length,
      },
    });
  } catch (e) {
    console.error("search-character-description error:", e);
    const msg = e instanceof Error ? e.message : "Unknown error";
    if (msg.includes("rate limited")) return json({ error: msg }, 429);
    if (msg.includes("credits exhausted")) return json({ error: msg }, 402);
    return json({ error: msg }, 500);
  }
});
