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
    const isOriginal: boolean = body.isOriginal === true;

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

    const versionedName = characterVersion
      ? `${characterName} ${characterVersion}`
      : characterName;

    const documentDomains = Array.from(new Set(
      documentUrls
        .map((url) => {
          try {
            return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
          } catch {
            return null;
          }
        })
        .filter((domain): domain is string => Boolean(domain)),
    ));

    // ─── Perplexity web search ───
    let webContent = "";
    let webCitations: string[] = [];
    let perplexityError: string | null = null;
    let perplexityMode: "original-origin-check" | "full-search" | "skipped" = "skipped";

    // For original characters, do a targeted search on MUGEN sources + URLs from local docs
    let possibleOrigin: { franchise: string; source: string; url: string } | null = null;

    if (isOriginal && PERPLEXITY_API_KEY) {
      perplexityMode = "original-origin-check";
      const originQuery = `"${characterName}" MUGEN Char MUGEN Archive`;

      console.log("isOriginal=true — Step 1: searching mugenarchive.com ONLY for:", originQuery);

      // Helper to call Perplexity with optional domain filter
      const callPerplexity = async (query: string, domainFilter?: string[]) => {
        const body: Record<string, unknown> = {
          model: "sonar",
          messages: [
            {
              role: "system",
              content: `You check if a MUGEN character is originally from another game/franchise. Reply JSON only: {"isEdit":true/false,"originalGame":"...","originalCharacter":"...","sourceUrl":"...","evidence":"...","pageDescription":"..."}.

SEARCH INSTRUCTIONS: Find the character's download page and extract the description/info text (e.g. "From Doujin Game Title Mitei DS"). Put this in "pageDescription".

CRITICAL — EXACT NAME MATCHING:
- You MUST search for the EXACT character name: "${characterName}".
- Do NOT return results for characters with similar names. "Shadow Blade" is NOT "Shadow Geese", "Shadow Man", or any other "Shadow X".
- The page title or character name on the page must contain "${characterName}" EXACTLY.
- If you cannot find a page with the EXACT name "${characterName}", return {"isEdit":false,"pageDescription":"not found"}.

ORIGIN RULES:
- Only set isEdit=true if the page clearly states the character is from a known franchise (SNK, Capcom, Arc System Works, etc.).
- If the page says it's from a doujin game, indie game, or original creation, set isEdit=false.
- If unsure, default to isEdit=false.
- Always include the pageDescription text from the page if found.`,
            },
            {
              role: "user",
              content: `Search for: ${query}
Character: "${characterName}"${characterVersion ? ` (version ${characterVersion})` : ""}.
Find a page specifically about "${characterName}" and extract the description/info text from it.`,
            },
          ],
          temperature: 0.1,
        };
        if (domainFilter && domainFilter.length > 0) {
          body.search_domain_filter = domainFilter;
        }
        return fetch("https://api.perplexity.ai/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${PERPLEXITY_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
        });
      };

      try {
        // Step 1: Search ONLY on mugenarchive.com
        let originRes = await callPerplexity(originQuery, ["mugenarchive.com"]);
        let foundOnArchive = false;

        if (originRes.ok) {
          const originData = await originRes.json();
          const originContent = originData.choices?.[0]?.message?.content || "";
          const originCitations: string[] = Array.isArray(originData.citations) ? originData.citations : [];

          console.log("Step 1 mugenarchive.com — citations:", originCitations.length, "content:", originContent.length);

          // Check if we actually got mugenarchive citations
          const hasArchiveCitation = originCitations.some((c: string) => c.includes("mugenarchive.com"));
          const contentJson = originContent.match(/\{[\s\S]*\}/);
          let pageDesc = "";
          if (contentJson) {
            try { pageDesc = JSON.parse(contentJson[0]).pageDescription || ""; } catch { /* */ }
          }
          foundOnArchive = hasArchiveCitation || (pageDesc && pageDesc !== "not found");

          if (foundOnArchive) {
            console.log("✅ Found on mugenarchive.com!");
            webContent = originContent;
            webCitations = originCitations;
          }
        } else {
          const errText = await originRes.text();
          console.error("Step 1 mugenarchive error:", originRes.status, errText);
        }

        // For ORIGINAL characters: if mugenarchive didn't find it via Perplexity,
        // try Firecrawl as fallback — use SEARCH to find the real character page URL,
        // then SCRAPE that specific page (not the search form)
        if (!foundOnArchive) {
          console.log("Not found on mugenarchive.com via Perplexity — trying Firecrawl fallback...");
          const FIRECRAWL_API_KEY = Deno.env.get("FIRECRAWL_API_KEY");
          if (FIRECRAWL_API_KEY) {
            try {
              // Step A: Use Firecrawl SEARCH to find the actual character page on mugenarchive
              const searchQuery = `"${characterName}" site:mugenarchive.com MUGEN character download`;
              console.log("Firecrawl search query:", searchQuery);
              const fcSearchRes = await fetch("https://api.firecrawl.dev/v1/search", {
                method: "POST",
                headers: {
                  "Authorization": `Bearer ${FIRECRAWL_API_KEY}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  query: searchQuery,
                  limit: 5,
                }),
              });

              let characterPageUrl = "";
              if (fcSearchRes.ok) {
                const fcSearchData = await fcSearchRes.json();
                const results = fcSearchData.data || fcSearchData.results || [];
                console.log("Firecrawl search returned", results.length, "results");

                // Find the best match — a direct character download page (do=file&id=)
                for (const result of results) {
                  const url = result.url || "";
                  const title = (result.title || "").toLowerCase();
                  const nameLC = characterName.toLowerCase();
                  // Prefer do=file URLs (actual character pages)
                  if (url.includes("mugenarchive.com") && url.includes("do=file") && (title.includes(nameLC) || url.toLowerCase().includes(nameLC.replace(/\s+/g, '-')))) {
                    characterPageUrl = url;
                    console.log("✅ Found character page URL:", characterPageUrl);
                    break;
                  }
                }
                // Fallback: any mugenarchive URL with the character name
                if (!characterPageUrl) {
                  for (const result of results) {
                    const url = result.url || "";
                    const title = (result.title || "").toLowerCase();
                    const nameLC = characterName.toLowerCase();
                    if (url.includes("mugenarchive.com") && (title.includes(nameLC) || url.toLowerCase().includes(nameLC.replace(/\s+/g, '-')))) {
                      characterPageUrl = url;
                      console.log("Found mugenarchive URL (fallback):", characterPageUrl);
                      break;
                    }
                  }
                }
              } else {
                const fcErr = await fcSearchRes.text();
                console.error("Firecrawl search error:", fcSearchRes.status, fcErr);
                if (fcSearchRes.status === 402) {
                  perplexityError = (perplexityError || "") + " | Firecrawl search: créditos insuficientes";
                }
              }

              // Step B: If we found a real page URL, SCRAPE it
              if (characterPageUrl) {
                console.log("Firecrawl scraping character page:", characterPageUrl);
                const fcScrapeRes = await fetch("https://api.firecrawl.dev/v1/scrape", {
                  method: "POST",
                  headers: {
                    "Authorization": `Bearer ${FIRECRAWL_API_KEY}`,
                    "Content-Type": "application/json",
                  },
                  body: JSON.stringify({
                    url: characterPageUrl,
                    formats: ["markdown"],
                    onlyMainContent: true,
                    waitFor: 3000,
                  }),
                });
                if (fcScrapeRes.ok) {
                  const fcData = await fcScrapeRes.json();
                  const fcMarkdown = fcData.data?.markdown || fcData.markdown || "";
                  if (fcMarkdown && fcMarkdown.length > 100) {
                    console.log("✅ Firecrawl got character page content:", fcMarkdown.length, "chars");
                    webContent = `[Firecrawl mugenarchive character page for "${characterName}"]\n${fcMarkdown.slice(0, 6000)}`;
                    webCitations = [characterPageUrl];
                    foundOnArchive = true;
                  } else {
                    console.log("Firecrawl scrape returned empty/short content");
                  }
                } else {
                  const fcErr = await fcScrapeRes.text();
                  console.error("Firecrawl scrape error:", fcScrapeRes.status, fcErr);
                }
              } else {
                console.log("Firecrawl search did not find a character page for:", characterName);
              }
            } catch (fcError) {
              console.error("Firecrawl fetch error:", fcError);
            }
          } else {
            console.log("FIRECRAWL_API_KEY not set — no fallback available");
          }
        }

        // Step 2: Also search mugen.fandom.com (MUGEN Wiki) for character info
        // This works for both found and not-found on archive — adds more lore
        {
          const FIRECRAWL_API_KEY = Deno.env.get("FIRECRAWL_API_KEY");
          if (FIRECRAWL_API_KEY) {
            try {
              const wikiUrl = `https://mugen.fandom.com/wiki/${encodeURIComponent(characterName.replace(/\s+/g, '_'))}`;
              console.log("Firecrawl scraping MUGEN Wiki:", wikiUrl);
              const fcRes = await fetch("https://api.firecrawl.dev/v1/scrape", {
                method: "POST",
                headers: {
                  "Authorization": `Bearer ${FIRECRAWL_API_KEY}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  url: wikiUrl,
                  formats: ["markdown"],
                  onlyMainContent: true,
                  waitFor: 2000,
                }),
              });
              if (fcRes.ok) {
                const fcData = await fcRes.json();
                const fcMarkdown = fcData.data?.markdown || fcData.markdown || "";
                // Check it's a real page (not a "page not found" wiki page)
                const isRealPage = fcMarkdown.length > 200 && !fcMarkdown.includes("There is currently no text in this page") && !fcMarkdown.includes("This page does not exist");
                if (isRealPage) {
                  console.log("✅ Firecrawl got MUGEN Wiki content:", fcMarkdown.length, "chars");
                  webContent += `\n\n[Firecrawl MUGEN Wiki page for "${characterName}"]\n${fcMarkdown.slice(0, 4000)}`;
                  webCitations.push(wikiUrl);
                } else {
                  console.log("MUGEN Wiki page not found or empty for:", characterName);
                }
              } else {
                const fcErr = await fcRes.text();
                console.error("Firecrawl MUGEN Wiki error:", fcRes.status, fcErr);
              }
            } catch (fcError) {
              console.error("Firecrawl MUGEN Wiki fetch error:", fcError);
            }
          }
        }

        // Parse origin from whatever content we got
        const originJson = webContent.match(/\{[\s\S]*\}/);
        if (originJson) {
          try {
            const parsed = JSON.parse(originJson[0]);
            if (parsed.isEdit && parsed.originalGame) {
              possibleOrigin = {
                franchise: `${parsed.originalGame}${parsed.originalCharacter ? ` (${parsed.originalCharacter})` : ""}`,
                source: "mugenarchive",
                url: webCitations?.[0] || parsed.sourceUrl || "",
              };
              console.log("Possible origin detected:", possibleOrigin);
            }
          } catch {
            // ignore parse error
          }
        }
      } catch (err) {
        console.error("Origin check error:", err);
        perplexityError = String(err);
      }
    } else if (isOriginal) {
      console.log("isOriginal=true, no Perplexity key — skipping origin check");
      perplexityMode = "skipped";
      perplexityError = "No API key";
    } else if (PERPLEXITY_API_KEY) {
      perplexityMode = "full-search";
      const queryParts = [
        `"${versionedName}" wiki character nickname epithet title "known as"`,
        `"${characterName}" official nickname title epithet alias`,
        `"${characterName}" MUGEN character origin story lore`,
        `"${characterName}" fighting game character`,
        author ? `"${characterName}" MUGEN author "${author}"` : "",
        franchise ? `"${characterName}" ${franchise} wiki` : "",
        documentUrls.length > 0 ? `PRIORITY — Check these URLs first for character info: ${documentUrls.join(" ")}` : "",
      ].filter(Boolean);

      const combinedQuery = queryParts.join("\n");
      // Also add a MUGEN Archive search query for character-specific info
      const mugenArchiveQuery = `"${characterName}" MUGEN Char MUGEN Archive`;
      queryParts.push(mugenArchiveQuery);
      const combinedQueryFinal = queryParts.join("\n");

      console.log("Perplexity full search for:", versionedName, "with", documentUrls.length, "URLs (no domain filter)");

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
                content: `You are a fighting game character researcher. Your PRIMARY task is to find the character's OFFICIAL NICKNAME or EPITHET — this is a short poetic title like "Scion of the Flame", "The Lone Wolf", "Hungry Wolf", "The King of Iron Fist".

CRITICAL: A nickname/epithet is NOT a description like "heir of the clan" or "member of the team". It is a SPECIFIC TITLE that appears in:
- Wiki infoboxes under "Nickname", "Epithet", "Title", "Alias", "Also known as"
- Game select screens or character profiles
- Official game documentation

Examples of CORRECT nicknames:
- Kyo Kusanagi → "Scion of the Flame" (NOT "Heir of the Kusanagi Clan")
- Terry Bogard → "Hungry Wolf" or "The Lone Wolf"
- Ryu → "The Eternal Wanderer"
- Iori Yagami → "Unbridled Instinct"

Also find: story/lore, origin franchise, author, alternate names, and the character's OFFICIAL FULL NAME (e.g. "Kyo Kusanagi", "Terry Bogard", "Ryu").
Be factual. Cite sources. Never fabricate.`,
              },
              {
                role: "user",
                content: `Search for complete information about this character:\n\n${combinedQueryFinal}\n\nIMPORTANT: Find the character's OFFICIAL NICKNAME/EPITHET. Look specifically in wiki infoboxes for fields labeled "Nickname", "Epithet", "Title", "Also known as", or "Alias". Report the FIRST official nickname you find.\n\nAlso report the character's OFFICIAL FULL NAME as it appears in the game/franchise.`,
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
      perplexityMode = "skipped";
      perplexityError = "No API key";
    }

    // ─── OpenAI cross-reference ───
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

    const isOriginalFlag = isOriginal ? `\n\n═══════════════════════════════════════════════════════════════
IMPORTANT: This character is marked as ORIGINAL (from an "originais"/"originals" folder).
- Do NOT link this character to ANY known franchise, anime, game, or media.
- Do NOT reference real characters like Satoru Gojo, Ieyasu Tokugawa, etc.
- Base the story ONLY on LOCAL DATA (move names, readme files, .def comments).
- If there is no local lore, write a brief creative story based on the character's moves and fighting style.
- Set officialName to the character's display name from the .def file as-is.
- For knownAs, ONLY use what you find in local files. If nothing, create one based on fighting style.
- Set knownAsSource to "local" or "created" only — NEVER "official" for original characters.
═══════════════════════════════════════════════════════════════` : '';

    const systemPrompt = `You are a MUGEN character archivist. You have TWO sources:
1) LOCAL DATA — from character files (HIGHEST priority for author)
2) WEB DATA — from internet search (good for story, lore, official nicknames)
${isOriginalFlag}
RULES:
- Author: ALWAYS prefer .def file author. Only use web if .def is empty.
- Story: Combine local + web. Local first. Write in English. Make it RICH and DETAILED — wiki-quality level. If the character has a specific version (e.g. "Kyo 94"), write the story focusing on THAT version.
- officialName: The character's OFFICIAL FULL NAME as it appears in the franchise (e.g. "Kyo Kusanagi", "Terry Bogard"). If the character has a version, append it: "Kyo Kusanagi 94", "Ryu Street Fighter II". For original MUGEN characters, use the displayname from the .def file.

═══════════════════════════════════════════════════════════════
CRITICAL — ORIGINAL MUGEN CHARACTERS
═══════════════════════════════════════════════════════════════

If the character does NOT belong to any known franchise (no SNK, Capcom, Arc System Works, etc.) and appears to be an ORIGINAL MUGEN creation:
- Do NOT search for characters with similar names from anime, games, or other media
- Do NOT reference real characters like Satoru Gojo, Ieyasu Tokugawa, etc.
- Base the story ONLY on what you find in the LOCAL DATA (move names, readme files, .def comments)
- If there is no local lore, write a brief creative story based on the character's actual moves and fighting style from the local data
- Clearly state in descriptionSources that this is an "Original MUGEN character — story based on character files only"

═══════════════════════════════════════════════════════════════
KNOWNAS — NICKNAME/EPITHET RULES (CRITICAL)
═══════════════════════════════════════════════════════════════

A NICKNAME/EPITHET is a SHORT POETIC TITLE, NOT a description. Examples:
✅ CORRECT: "Scion of the Flame", "Hungry Wolf", "Unbridled Instinct", "The King of Iron Fist"
❌ WRONG: "Heir of the Kusanagi Clan", "Member of Team Japan", "A powerful fighter"

PRIORITY ORDER:
1) FIRST: Look for the character's OFFICIAL NICKNAME/EPITHET from wiki data. Search for terms like "nickname", "epithet", "title", "alias", "also known as" in the web data. Pick the FIRST one found. This is a specific game title, NOT a description of their role.
2) SECOND: Look in the character's local files for nicknames or titles.
3) THIRD: Look in MUGEN community pages for community-given titles.
4) LAST RESORT ONLY: If NOTHING was found in ANY source, create a creative epithet based on the character's fighting style, powers, or moves.

- knownAsSource: MUST be one of:
  - "official" — nickname from wiki, game data, or official source
  - "local" — nickname from character files
  - "community" — nickname from MUGEN community/forums
  - "created" — ONLY if you invented it because nothing was found
- knownAsReason: Explain briefly in ENGLISH where you found the nickname
- knownAsTranslation: Translate the knownAs title to Brazilian Portuguese

═══════════════════════════════════════════════════════════════
DESCRIPTION TRANSLATION & SOURCES (MANDATORY)
═══════════════════════════════════════════════════════════════

- descriptionTranslation: Translate the FULL description/story to Brazilian Portuguese. This is MANDATORY — always provide it.
- descriptionSources: Explain in Portuguese WHERE you got the story information. Examples:
  - "História baseada na wiki oficial do King of Fighters (SNK Wiki) e informações dos arquivos locais do personagem."
  - "Personagem original de MUGEN — história criada com base nos golpes e estilo de luta encontrados nos arquivos .cmd e .def do personagem."
  - "Informações cruzadas entre a wiki do Street Fighter (Fandom), o site SuperCombo e os arquivos README do personagem."

- NEVER include move commands in the story.
- NEVER fabricate story info — only expand with verified web data.

CONFIDENCE: +40 local data useful, +40 web found results, +20 sources agree.

Respond JSON only:
{"found":true,"officialName":"...","description":"...","descriptionTranslation":"...","descriptionSources":"...","author":"...","knownAs":"...","knownAsSource":"official|local|community|created","knownAsReason":"...","knownAsTranslation":"...","source":"local+web","confidence":80}`;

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
      possibleOrigin,
      _debug: {
        perplexityUsed: !!PERPLEXITY_API_KEY,
        firecrawlConfigured: !!Deno.env.get("FIRECRAWL_API_KEY"),
        perplexityMode,
        perplexityError,
        webContentLength: webContent.length,
        webCitationsCount: webCitations.length,
        webCitations: webCitations.slice(0, 10),
        documentDomains,
        documentUrlsSent: documentUrls.slice(0, 20),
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
