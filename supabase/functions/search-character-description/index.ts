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
    const characterVersion: string = body.characterVersion || "";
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

    // ─── Build version-aware name for queries ───
    const versionedName = characterVersion
      ? `${characterName} ${characterVersion}`
      : characterName;

    // ─── ETAPA 2: Busca web via Perplexity (queries mais direcionadas) ───
    let webContent = "";
    let webCitations: string[] = [];
    let perplexityError: string | null = null;

    if (PERPLEXITY_API_KEY) {
      const queryParts = [
        `"${versionedName}" wiki character`,
        `"${characterName}" nickname title "known as"`,
        `"${characterName}" MUGEN character origin story lore`,
        `"${characterName}" fighting game character`,
        author ? `"${characterName}" MUGEN author "${author}"` : "",
        franchise ? `"${characterName}" ${franchise} wiki` : "",
        documentUrls.length > 0 ? `PRIORITY — Check these URLs first for character info: ${documentUrls.join(" ")}` : "",
      ].filter(Boolean);

      const combinedQuery = queryParts.join("\n");

      console.log("Perplexity search for:", versionedName, "with", documentUrls.length, "URLs");

      try {
        const pxRes = await fetch("https://api.perplexity.ai/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${PERPLEXITY_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "sonar",
            search_domain_filter: [
              "wikipedia.org",
              "fandom.com",
              "snk-capcom.fandom.com",
              "supercombo.gg",
              "mugen.fandom.com",
              "mugenfreeforall.com",
              "mugenarchive.com",
            ],
            messages: [
              {
                role: "system",
                content: `You are a fighting game character researcher specializing in MUGEN and official fighting game wikis.
Your PRIMARY task is to find:
1) The character's OFFICIAL nickname/title/epithet (e.g. "Scion of the Flame" for Kyo Kusanagi)
2) The character's story/lore — focusing on the SPECIFIC VERSION if one is mentioned
3) Origin franchise and author
4) Any alternate names

PRIORITIZE wiki sources (Wikipedia, Fandom wikis, SNK wiki, Capcom wiki).
Be factual. Cite sources. Never fabricate.`,
              },
              {
                role: "user",
                content: `Search for complete information about this character:\n\n${combinedQuery}\n\nIMPORTANT: Find the character's OFFICIAL nickname/title/epithet if one exists. Look in wiki infoboxes, character profiles, and game descriptions. Also find their full story/lore.`,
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
      characterVersion ? `Character Version: ${characterVersion}` : "",
      author ? `Author (from .def file): ${author}` : "",
      franchise ? `Franchise hint: ${franchise}` : "",
      localDescription ? `Local description:\n${localDescription.slice(0, 8000)}` : "No local description found.",
    ].filter(Boolean).join("\n\n");

    const webBlock = webContent
      ? `Web search results:\n${webContent.slice(0, 8000)}${webCitations.length > 0 ? `\n\nSources: ${webCitations.join(", ")}` : ""}`
      : "No web results found.";

    const systemPrompt = `You are a MUGEN character archivist. You have TWO sources:
1) LOCAL DATA — from character files (HIGHEST priority for author)
2) WEB DATA — from internet search (good for story, lore, official nicknames)

RULES:
- Author: ALWAYS prefer .def file author. Only use web if .def is empty.
- Story: Combine local + web. Local first. Write in English. Make it RICH and DETAILED — wiki-quality level. If the character has a specific version (e.g. "Kyo 94"), write the story focusing on THAT version.
- KnownAs: MANDATORY field. Follow this STRICT priority:
  1) FIRST: Look for the character's OFFICIAL nickname/title/epithet from wiki or game data (e.g. "Scion of the Flame", "The Lone Wolf", "The King of Iron Fist"). This is the REAL nickname.
  2) SECOND: Look in the character's local files for nicknames, titles, or "known as" references.
  3) THIRD: Look in MUGEN community pages/forums for community-given titles.
  4) LAST RESORT ONLY: If NOTHING was found in ANY source above, then create a creative title based on the character's powers, moves, or story.
- knownAsSource: CRITICAL field. Must be one of:
  - "official" — if the nickname came from a wiki, game data, or official source
  - "local" — if the nickname came from the character's files
  - "community" — if the nickname came from MUGEN community/forums
  - "created" — ONLY if you had to invent it because nothing was found anywhere
- knownAsReason: Explain briefly in ENGLISH why you chose that knownAs title AND where you found it (e.g. "Official title from The King of Fighters wiki" or "Created based on fire-themed special moves — no official nickname found")
- knownAsTranslation: Translate the knownAs title to Brazilian Portuguese (e.g. "O Guardião das Águas", "A Fúria Sombria")
- NEVER include move commands in the story.
- NEVER fabricate story info — only expand with verified web data.

CONFIDENCE: +40 local data useful, +40 web found results, +20 sources agree.

Respond JSON only:
{"found":true,"description":"...","author":"...","knownAs":"...","knownAsSource":"official|local|community|created","knownAsReason":"...","knownAsTranslation":"...","source":"local+web","confidence":80}`;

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
        queriesSent: [versionedName, franchise, author].filter(Boolean),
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
