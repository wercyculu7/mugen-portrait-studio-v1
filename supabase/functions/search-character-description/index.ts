import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const characterName: string = body.characterName || "Unknown";
    const franchise: string = body.franchise || "";
    const author: string = body.author || "";
    const localDescription: string = body.localDescription || "";
    const documentUrls: string[] = Array.isArray(body.documentUrls) ? body.documentUrls : [];

    if (!characterName && !localDescription) {
      return new Response(JSON.stringify({ error: "characterName or localDescription is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const PERPLEXITY_API_KEY = Deno.env.get("PERPLEXITY_API_KEY");
    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");

    if (!OPENAI_API_KEY) {
      return new Response(JSON.stringify({ error: "OPENAI_API_KEY not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ─── ETAPA 2: Busca web via Perplexity ───
    let webContent = "";
    let webCitations: string[] = [];
    let perplexityError: string | null = null;

    if (PERPLEXITY_API_KEY) {
      const queryParts = [
        `${characterName} MUGEN character`,
        `${characterName} fighting game character story lore`,
        author ? `${characterName} MUGEN author ${author}` : "",
        franchise ? `${characterName} ${franchise}` : "",
        documentUrls.length > 0 ? `Check these URLs related to this character: ${documentUrls.join(" ")}` : "",
      ].filter(Boolean);

      const combinedQuery = queryParts.join("\n");

      console.log("Perplexity search for:", characterName, "with", documentUrls.length, "URLs");

      try {
        const pxRes = await fetch("https://api.perplexity.ai/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${PERPLEXITY_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "sonar",
            messages: [
              {
                role: "system",
                content: "You are a MUGEN fighting game character researcher. Return all relevant information you find: character origin, franchise, story/lore, author/creator, and any known alternate names. Be factual and cite sources.",
              },
              {
                role: "user",
                content: `Search for information about this MUGEN character:\n\n${combinedQuery}\n\nReturn everything you find: origin, story, author, franchise, alternate names.`,
              },
            ],
            temperature: 0.1,
          }),
        });

        if (pxRes.ok) {
          const pxData = await pxRes.json();
          webContent = pxData.choices?.[0]?.message?.content || "";
          webCitations = pxData.citations || [];
          console.log("Perplexity OK, content length:", webContent.length, "citations:", webCitations.length);
        } else {
          const errText = await pxRes.text();
          console.error("Perplexity error:", pxRes.status, errText);
          perplexityError = `Perplexity ${pxRes.status}`;
        }
      } catch (pxErr) {
        console.error("Perplexity fetch error:", pxErr);
        perplexityError = String(pxErr);
      }
    } else {
      console.warn("PERPLEXITY_API_KEY not set");
      perplexityError = "No API key";
    }

    // ─── ETAPA 3: Cruzamento via OpenAI ───
    const localBlock = [
      `Character Name: ${characterName}`,
      author ? `Author (from .def file): ${author}` : "",
      franchise ? `Franchise hint: ${franchise}` : "",
      localDescription ? `Local description:\n${localDescription.slice(0, 8000)}` : "No local description found.",
    ].filter(Boolean).join("\n\n");

    const webBlock = webContent
      ? `Web search results:\n${webContent.slice(0, 8000)}${webCitations.length > 0 ? `\n\nSources: ${webCitations.join(", ")}` : ""}`
      : "No web results found.";

    const systemPrompt = `You are a MUGEN character archivist. You have TWO sources:
1) LOCAL DATA — from character files (HIGHEST priority for author)
2) WEB DATA — from internet search (good for story, lore)

RULES:
- Author: ALWAYS prefer .def file author. Only use web if .def is empty.
- Story: Combine local + web. Local first. Write in English.
- KnownAs: MANDATORY field. Follow this priority:
  1) If character has known alternate names or titles, list them (e.g. "The King of Fighters", "Lone Wolf")
  2) If no alternate names exist but you know the character's lore, create a short epic title in ENGLISH based on their powers/story (e.g. "The Water Guardian", "The Shadow Fury", "The Iron Fist")
  3) If you know absolutely nothing, create a creative title in ENGLISH based on the character name and any hints from move names or franchise (e.g. "The Mysterious Fighter")
  The knownAs field must NEVER be empty or null.
- knownAsReason: Explain briefly in ENGLISH why you chose that knownAs title (e.g. "Based on water-themed special moves" or "Official title from Street Fighter series")
- knownAsTranslation: Translate the knownAs title to Brazilian Portuguese (e.g. "O Guardião das Águas", "A Fúria Sombria")
- NEVER include move commands.
- NEVER fabricate info.

CONFIDENCE: +40 local data useful, +40 web found results, +20 sources agree.

Respond JSON only:
{"found":true,"description":"...","author":"...","knownAs":"...","knownAsReason":"...","knownAsTranslation":"...","source":"local+web","confidence":80}`;

    const oaiRes = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${OPENAI_API_KEY}`,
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

    if (!oaiRes.ok) {
      const errText = await oaiRes.text();
      console.error("OpenAI error:", oaiRes.status, errText);
      return new Response(JSON.stringify({ error: `OpenAI error ${oaiRes.status}` }), {
        status: oaiRes.status === 429 ? 429 : 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const oaiData = await oaiRes.json();
    const content = oaiData.choices?.[0]?.message?.content || "";
    const jsonMatch = content.match(/\{[\s\S]*\}/);

    let result: Record<string, unknown> = { found: false };
    if (jsonMatch) {
      try {
        result = JSON.parse(jsonMatch[0]);
      } catch {
        console.error("Failed to parse JSON:", content);
      }
    }

    return new Response(JSON.stringify({
      ...result,
      _debug: {
        perplexityUsed: !!PERPLEXITY_API_KEY,
        perplexityError,
        webContentLength: webContent.length,
        webCitationsCount: webCitations.length,
        webCitations: webCitations.slice(0, 10),
        documentUrlsSent: documentUrls.slice(0, 10),
        queriesSent: [characterName, franchise, author].filter(Boolean),
      },
    }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("search-character-description error:", e);
    const msg = e instanceof Error ? e.message : "Unknown error";
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
