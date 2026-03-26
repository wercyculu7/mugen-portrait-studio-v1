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
    const rawAuthor: string = body.author || "";
    const localDescription: string = body.localDescription || "";
    
    // Filter out generic/useless author names
    const genericAuthors = new Set(['unknown', 'n/a', '?', 'none', 'me', 'anonymous', 'desconhecido', 'autor', 'author', '-', '...', 'x', 'xx', 'xxx']);
    const author = (rawAuthor.length >= 2 && !genericAuthors.has(rawAuthor.trim().toLowerCase())) ? rawAuthor.trim() : "";
    const authorQueryPart = author ? ` "${author}"` : "";
    const characterVersion: string = body.characterVersion || "";
    const documentUrls: string[] = Array.isArray(body.documentUrls) ? body.documentUrls : [];
    const isOriginal: boolean = body.isOriginal === true;
    
    // ─── SECOND SEARCH MODE: deep lore search for detected origin ───
    const secondSearchMode: boolean = body.secondSearchMode === true;
    const detectedFranchise: string = body.detectedFranchise || "";
    const mugenArchiveUrl: string = body.mugenArchiveUrl || "";
    const pageDescription: string = body.pageDescription || "";
    
    if (secondSearchMode && detectedFranchise) {
      console.log("=== SECOND SEARCH MODE ===");
      console.log("Character:", characterName, "| Detected franchise:", detectedFranchise);
      
      const PERPLEXITY_API_KEY = Deno.env.get("PERPLEXITY_API_KEY");
      const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
      const FIRECRAWL_API_KEY = Deno.env.get("FIRECRAWL_API_KEY");
      
      if (!OPENAI_API_KEY) {
        return new Response(JSON.stringify({ error: "OPENAI_API_KEY not configured" }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      
      // Step 1: Search for character + franchise lore on the broader web
      let loreContent = "";
      let loreCitations: string[] = [];
      const searchLinks: string[] = [];
      
      if (mugenArchiveUrl) {
        searchLinks.push(mugenArchiveUrl);
      }
      
      // Perplexity broad search: character + franchise
      if (PERPLEXITY_API_KEY) {
        try {
          const loreQuery = `"${characterName}"${authorQueryPart} "${detectedFranchise}" character story lore history`;
          console.log("Second search Perplexity query:", loreQuery);
          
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
                  content: `You research fighting game and doujin game characters. Find the story, lore, and background of the character "${characterName}" from "${detectedFranchise}". Be factual, cite sources.`,
                },
                {
                  role: "user",
                  content: `Find detailed information about "${characterName}" from "${detectedFranchise}". Include: character story/lore, game appearances, abilities, and any wiki or fan pages about this character or game.`,
                },
              ],
              temperature: 0.1,
            }),
          });
          
          if (pxRes.ok) {
            const pxData = await pxRes.json();
            loreContent = pxData.choices?.[0]?.message?.content || "";
            loreCitations = Array.isArray(pxData.citations) ? pxData.citations : [];
            searchLinks.push(...loreCitations);
            console.log("Second search Perplexity OK:", loreContent.length, "chars,", loreCitations.length, "citations");
          } else {
            console.error("Second search Perplexity error:", pxRes.status);
          }
        } catch (err) {
          console.error("Second search Perplexity error:", err);
        }
      }
      
      // Firecrawl: try to find a wiki/fan page for the franchise
      if (FIRECRAWL_API_KEY && loreContent.length < 500) {
        try {
          const fcRes = await fetch("https://api.firecrawl.dev/v1/search", {
            method: "POST",
            headers: {
              "Authorization": `Bearer ${FIRECRAWL_API_KEY}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              query: `"${characterName}" "${detectedFranchise}" wiki character`,
              limit: 5,
            }),
          });
          
          if (fcRes.ok) {
            const fcData = await fcRes.json();
            const results = Array.isArray(fcData?.data) ? fcData.data : [];
            for (const r of results) {
              if (r?.url) searchLinks.push(r.url);
              if (r?.markdown && r.markdown.length > 200) {
                loreContent += `\n\n[From ${r.url}]\n${r.markdown.slice(0, 3000)}`;
              }
            }
            console.log("Second search Firecrawl:", results.length, "results");
          }
        } catch (err) {
          console.error("Second search Firecrawl error:", err);
        }
      }
      
      // OpenAI: generate the final story
      const secondPrompt = `You are a MUGEN character archivist. Based on the following data, write a DETAILED character story/biography for "${characterName}" from "${detectedFranchise}".

MUGEN Archive page description: ${pageDescription || "N/A"}
MUGEN Archive URL: ${mugenArchiveUrl || "N/A"}

Web research results:
${loreContent.slice(0, 8000) || "No web results found."}

Local character description:
${localDescription.slice(0, 4000) || "No local description."}

RULES:
- Write a detailed, wiki-quality character biography in English
- Focus on the character's story within "${detectedFranchise}"
- Include game appearances, abilities, relationships if found
- Be factual — do NOT invent information
- If little info is found, write what you can from the available data

Respond JSON only:
{"story":"...detailed story in English...","storyPtBr":"...mesma história traduzida para português brasileiro...","sources":"...explicação em português de onde vieram as informações...","suggestedFolderName":"...suggested folder name if origin is confirmed, e.g. franchise-charactername..."}`;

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
            { role: "system", content: "You are a fighting game character researcher. Respond in JSON only." },
            { role: "user", content: secondPrompt },
          ],
        }),
      });
      
      if (!oaiRes.ok) {
        const errText = await oaiRes.text();
        console.error("Second search OpenAI error:", oaiRes.status, errText);
        return new Response(JSON.stringify({ error: `OpenAI error ${oaiRes.status}` }), {
          status: oaiRes.status === 429 ? 429 : 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      
      const oaiData = await oaiRes.json();
      const content = oaiData.choices?.[0]?.message?.content || "";
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      
      let result: Record<string, unknown> = {};
      if (jsonMatch) {
        try { result = JSON.parse(jsonMatch[0]); } catch { /* ignore */ }
      }
      
      return new Response(JSON.stringify({
        success: true,
        story: result.story || "",
        storyPtBr: result.storyPtBr || "",
        sources: result.sources || "",
        suggestedFolderName: result.suggestedFolderName || "",
        searchLinks: [...new Set(searchLinks)].slice(0, 10),
        _debug: {
          perplexityUsed: !!PERPLEXITY_API_KEY,
          firecrawlUsed: !!FIRECRAWL_API_KEY,
          loreContentLength: loreContent.length,
          citationsCount: loreCitations.length,
        },
      }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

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
    
    // ─── DEBUG tracking ───
    let searchTermFinal = "";
    let authorUsed = author;
    let authorSource = rawAuthor ? (body.authorSource || "def") : "none";
    const queriesSentPerMode: string[] = [];
    let pageUrlLida = "";

    if (isOriginal) {
      perplexityMode = "original-origin-check";
      searchTermFinal = `"${characterName}"${authorQueryPart}`;

      const normalizeText = (value: string) =>
        value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
      const nameTokens = normalizeText(characterName).split(" ").filter(Boolean);
      const hasCharacterName = (text: string) => {
        const normalized = normalizeText(text);
        return nameTokens.length > 0 && nameTokens.every((token) => normalized.includes(token));
      };
      const sanitizeMugenArchiveContent = (markdown: string) => {
        const lines = markdown.split("\n");
        const startIdxRaw = lines.findIndex((line) => /\bdownloads\b/i.test(line));
        const startIdx = startIdxRaw >= 0 ? startIdxRaw : 0;
        const similarFilesIdx = lines.findIndex((line, idx) => idx > startIdx && /similar files/i.test(line));
        const endIdx = similarFilesIdx >= 0 ? similarFilesIdx : lines.length;
        const sliced = lines.slice(startIdx, endIdx).join("\n").trim();
        return sliced.length >= 200 ? sliced : markdown;
      };
      const getFirecrawlResults = (payload: any): any[] => {
        for (const c of [payload?.data?.data, payload?.data?.results, payload?.data, payload?.results]) {
          if (Array.isArray(c)) return c;
        }
        return [];
      };
      const pickCharacterPageFromResults = (results: any[]): string => {
        const preferred = results.find((r) => {
          const url = String(r?.url || ""), title = String(r?.title || "");
          return url.includes("mugenarchive.com") && url.includes("do=file") && hasCharacterName(`${title} ${url}`);
        });
        if (preferred?.url) return String(preferred.url);
        const fallback = results.find((r) => {
          const url = String(r?.url || ""), title = String(r?.title || "");
          return url.includes("mugenarchive.com") && !url.includes("do=search") && hasCharacterName(`${title} ${url}`);
        });
        return fallback?.url ? String(fallback.url) : "";
      };

      const FIRECRAWL_API_KEY = Deno.env.get("FIRECRAWL_API_KEY");

      try {
        // ═══ STEP 1: Firecrawl → MUGEN Archive (tem captcha, Perplexity não consegue) ═══
        if (FIRECRAWL_API_KEY) {
          console.log("Step 1: Firecrawl → MUGEN Archive for:", characterName);
          let characterPageUrl = "";

          const firecrawlQuery = `"${characterName}"${authorQueryPart} site:mugenarchive.com do=file&id`;
          queriesSentPerMode.push(`[Firecrawl search] ${firecrawlQuery}`);
          console.log("Firecrawl search query:", firecrawlQuery);

          try {
            const fcSearchRes = await fetch("https://api.firecrawl.dev/v1/search", {
              method: "POST",
              headers: { "Authorization": `Bearer ${FIRECRAWL_API_KEY}`, "Content-Type": "application/json" },
              body: JSON.stringify({ query: firecrawlQuery, limit: 8 }),
            });

            if (!fcSearchRes.ok) {
              const fcErr = await fcSearchRes.text();
              console.error("Firecrawl search error:", fcSearchRes.status, fcErr);
              if (fcSearchRes.status === 402) {
                perplexityError = (perplexityError || "") + " | Firecrawl: créditos insuficientes";
              }
            } else {
              const results = getFirecrawlResults(await fcSearchRes.json());
              console.log("Firecrawl search returned", results.length, "results");
              characterPageUrl = pickCharacterPageFromResults(results);
              if (characterPageUrl) console.log("✅ Firecrawl selected:", characterPageUrl);
            }
          } catch (e) {
            console.error("Firecrawl search error:", e);
          }

          // Scrape the actual character page
          if (characterPageUrl) {
            pageUrlLida = characterPageUrl;
            queriesSentPerMode.push(`[Firecrawl scrape page] ${characterPageUrl}`);
            console.log("Firecrawl scraping character page:", characterPageUrl);

            try {
              const fcScrapeRes = await fetch("https://api.firecrawl.dev/v1/scrape", {
                method: "POST",
                headers: { "Authorization": `Bearer ${FIRECRAWL_API_KEY}`, "Content-Type": "application/json" },
                body: JSON.stringify({ url: characterPageUrl, formats: ["markdown"], onlyMainContent: true, waitFor: 3000 }),
              });

              if (fcScrapeRes.ok) {
                const fcData = await fcScrapeRes.json();
                const fcMarkdown = fcData.data?.markdown || fcData.markdown || "";
                if (fcMarkdown && fcMarkdown.length > 100) {
                  const archiveContent = sanitizeMugenArchiveContent(fcMarkdown);
                  console.log("✅ Firecrawl got MUGEN Archive content:", fcMarkdown.length, "chars");
                  webContent = `[MUGEN Archive page for "${characterName}"]\n${archiveContent.slice(0, 6000)}`;
                  webCitations = [characterPageUrl];
                }
              }
            } catch (e) {
              console.error("Firecrawl scrape error:", e);
            }
          }
        } else {
          console.log("FIRECRAWL_API_KEY not set — skipping MUGEN Archive");
        }

        // ═══ STEP 2: Perplexity → 4 buscas separadas (Archive, Wiki, FFA, web geral) ═══
        if (PERPLEXITY_API_KEY) {
          const pxBaseQuery = `"${characterName}"${authorQueryPart} MUGEN Char`;
          const pxSystemMsg = `You are researching a MUGEN character. Find information about this specific character.
CRITICAL — EXACT NAME MATCHING:
- Search for the EXACT character name: "${characterName}".
- Do NOT return results for characters with similar names.
- VERY IMPORTANT: Do NOT return results where "${characterName}" appears as the AUTHOR/CREATOR of a different character. We want info about a CHARACTER NAMED "${characterName}", NOT about other characters MADE BY someone named "${characterName}".
- Example of WRONG result: "Gotetsu by ${characterName}" — this is about Gotetsu, not about ${characterName}.
- Extract ALL description text, origin info, author info, and any references to games or franchises.
- If you cannot find anything about "${characterName}" specifically, say "not found".`;
          const pxUserMsg = `Find information about the MUGEN character named "${characterName}"${author ? ` created by ${author}` : ''}. I need info about the CHARACTER itself, not about other characters made by someone called "${characterName}". Give me ALL the text you find about this character including origin, description, game references, and author info.`;

          const perplexitySearches = [
            { label: "MUGEN Archive", domain: "mugenarchive.com" },
            { label: "MUGEN Wiki", domain: "mugen.fandom.com" },
            { label: "MUGEN Free For All", domain: "mugenfreeforall.com" },
            { label: "Web geral", domain: "" },
          ];

          // Helper: reject results where characterName appears only as author of OTHER chars
          const namePatternStr = nameTokens.join("\\\\s+");
          const isCharNameUsedAsAuthor = (text: string): boolean => {
            const lower = text.toLowerCase();
            const nameLower = characterName.toLowerCase();
            // Count how many times the name appears after "by", "author:", "created by", "creator:"
            const authorContexts = [
              ...lower.matchAll(new RegExp(`\\bby\\s+${nameLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, "gi")),
              ...lower.matchAll(new RegExp(`\\bauthor[:\\s]+${nameLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, "gi")),
              ...lower.matchAll(new RegExp(`\\bcreated\\s+by\\s+${nameLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, "gi")),
            ];
            if (authorContexts.length === 0) return false;
            // Check if the text ALSO discusses the character AS a character (not just as author)
            const charContexts = [
              ...lower.matchAll(new RegExp(`\\bcharacter\\s+(named|called)\\s+${nameLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, "gi")),
              ...lower.matchAll(new RegExp(`${nameLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+(is a|is an|was a|character|fighter|edit of|based on)`, "gi")),
            ];
            // If name appears as author but NOT as a character subject, reject
            return authorContexts.length > 0 && charContexts.length === 0;
          };

          for (const search of perplexitySearches) {
            const queryLabel = search.domain ? `[Perplexity ${search.label}]` : `[Perplexity geral]`;
            queriesSentPerMode.push(`${queryLabel} ${pxBaseQuery}${search.domain ? ` (domain: ${search.domain})` : ''}`);
            console.log(`Step 2: ${queryLabel}:`, pxBaseQuery);

            try {
              const pxBody: Record<string, unknown> = {
                model: "sonar",
                messages: [
                  { role: "system", content: pxSystemMsg },
                  { role: "user", content: pxUserMsg },
                ],
                temperature: 0.1,
              };
              if (search.domain) {
                pxBody.search_domain_filter = [search.domain];
              }

              const pxRes = await fetch("https://api.perplexity.ai/chat/completions", {
                method: "POST",
                headers: { "Authorization": `Bearer ${PERPLEXITY_API_KEY}`, "Content-Type": "application/json" },
                body: JSON.stringify(pxBody),
              });

              if (pxRes.ok) {
                const pxData = await pxRes.json();
                const pxContent = pxData.choices?.[0]?.message?.content || "";
                const pxCitations: string[] = Array.isArray(pxData.citations) ? pxData.citations : [];
                const filteredCitations = pxCitations.filter((url) => hasCharacterName(url));
                const normalizedPxContent = normalizeText(pxContent);
                const hasNegativeSignal = [
                  "not found",
                  "no information found",
                  "no character named",
                  "appears only as a move name",
                  "separate character",
                ].some((signal) => normalizedPxContent.includes(normalizeText(signal)));
                const hasExactNameSignal = hasCharacterName(pxContent);
                
                // NEW: Reject if character name is used only as author of other characters
                const nameUsedAsAuthorOnly = isCharNameUsedAsAuthor(pxContent);
                if (nameUsedAsAuthorOnly) {
                  console.log(`⚠️ ${queryLabel}: "${characterName}" found as AUTHOR of other chars, not as a CHARACTER — rejecting`);
                }
                
                const isRelevant = !hasNegativeSignal && !nameUsedAsAuthorOnly && (filteredCitations.length > 0 || hasExactNameSignal);

                if (pxContent.length > 100 && isRelevant) {
                  console.log(`✅ ${queryLabel} found content:`, pxContent.length, "chars,", filteredCitations.length, "relevant citations");
                  if (webContent.length > 0) {
                    webContent += `\n\n[${search.label} search results]\n${pxContent.slice(0, 4000)}`;
                  } else {
                    webContent = `[${search.label} search results]\n${pxContent.slice(0, 4000)}`;
                  }
                  webCitations.push(...filteredCitations);
                } else {
                  console.log(`${queryLabel}: no useful content found for`, characterName, nameUsedAsAuthorOnly ? "(name used as author only)" : "");
                }
              } else {
                const errText = await pxRes.text();
                console.error(`${queryLabel} error:`, pxRes.status, errText);
                if (!perplexityError) perplexityError = `${queryLabel} ${pxRes.status}`;
              }
            } catch (pxErr) {
              console.error(`${queryLabel} fetch error:`, pxErr);
              if (!perplexityError) perplexityError = String(pxErr);
            }
          }
        }

        // ═══ STEP 3: OpenAI → Interpreta tudo e detecta origem ═══
        if (webContent.length > 100 && OPENAI_API_KEY) {
          console.log("Step 3: OpenAI origin detection on", webContent.length, "chars");
          try {
            const originDetectRes = await fetch("https://api.openai.com/v1/chat/completions", {
              method: "POST",
              headers: { "Authorization": `Bearer ${OPENAI_API_KEY}`, "Content-Type": "application/json" },
              body: JSON.stringify({
                model: "gpt-4.1",
                temperature: 0,
                messages: [
                  {
                    role: "system",
                    content: `You analyze MUGEN character web content to extract ALL useful information about a character.

Your job is to READ EVERYTHING and EXTRACT EVERYTHING you can find. Do not skip or discard any data.

CHARACTER WE ARE ANALYZING: "${characterName}"

WHAT TO EXTRACT (extract ALL of these, even if partial):
1. ORIGIN: Is this character from a game, franchise, anime, series, or doujin game? Examples: "Tight Limited", "King of Fighters", "Street Fighter", "Touhou", etc.
2. AUTHOR: Who CREATED/MADE this MUGEN character? Look for "Author:", "Creator:", "Made by:" — NOT "Uploaded by" (that's the uploader, different person).
3. UPLOADER: Who uploaded it to the site? (separate from author)
4. BASE/EDIT: Is this character an EDIT of another character? E.g. "edit of Cecilia", "based on KFM", "spriteswap of Kung Fu Man"
5. GAME OF ORIGIN: What game does this character come from? E.g. "Tight Limited", "Dong Dong Never Die", etc.
6. DESCRIPTION: Any description, bio, or story about the character.
7. VERSION: Any version info (v1.0, beta, etc.)
8. TAGS/CATEGORIES: Any tags or categories found on the page.

CRITICAL RULES:
- "${characterName}" is the CHARACTER we are researching. If you see "${characterName}" used as an AUTHOR name (e.g. "Gotetsu by ${characterName}"), that is about a DIFFERENT character — IGNORE that.
- Do NOT invent information. Only report what you actually find in the text.
- Even small clues matter. "DS Cecilia" means it's an edit of Cecilia. "Tight Limited" is a game name. Extract these.
- Read the ENTIRE text, not just the first paragraph.

Respond JSON only:
{"hasOrigin":true/false,"franchise":"name of game/franchise/series if found","franchiseOriginalLang":"original language name if different","evidence":"exact quote or text from the page that shows this","author":"author name if found (not uploader)","uploader":"uploader name if found","basedOn":"name of character this is an edit/base of, if any","gameOfOrigin":"specific game title if found","description":"any character description found","confidence":"high/medium/low"}

If you find NO origin reference, respond: {"hasOrigin":false,"franchise":"","evidence":"","author":"","uploader":"","basedOn":"","gameOfOrigin":"","description":"","confidence":"low"}`,
                  },
                  {
                    role: "user",
                    content: `Read ALL of the following web content about the MUGEN character "${characterName}" and extract EVERY piece of useful information you can find. Do not skip anything:\n\n${webContent.slice(0, 8000)}`,
                  },
                ],
              }),
            });

            if (originDetectRes.ok) {
              const originDetectData = await originDetectRes.json();
              const originText = originDetectData.choices?.[0]?.message?.content || "";
              console.log("GPT origin detection raw response:", originText.slice(0, 500));
              const originJsonMatch = originText.match(/\{[\s\S]*\}/);
              if (originJsonMatch) {
                try {
                  const originParsed = JSON.parse(originJsonMatch[0]);
                  
                  // Log ALL extracted fields
                  console.log("GPT extracted:", JSON.stringify({
                    hasOrigin: originParsed.hasOrigin,
                    franchise: originParsed.franchise,
                    gameOfOrigin: originParsed.gameOfOrigin,
                    basedOn: originParsed.basedOn,
                    author: originParsed.author,
                    uploader: originParsed.uploader,
                    confidence: originParsed.confidence,
                  }));
                  
                  // Use franchise OR gameOfOrigin (gameOfOrigin is more specific)
                  const detectedOrigin = originParsed.gameOfOrigin || originParsed.franchise || "";
                  
                  if (originParsed.hasOrigin && detectedOrigin) {
                    const evidenceParts = [originParsed.evidence || ""];
                    if (originParsed.basedOn) evidenceParts.push(`Edit/base of: ${originParsed.basedOn}`);
                    if (originParsed.gameOfOrigin) evidenceParts.push(`Game: ${originParsed.gameOfOrigin}`);
                    
                    possibleOrigin = {
                      franchise: detectedOrigin,
                      source: `AI detection (${originParsed.confidence}): ${evidenceParts.join(" | ").slice(0, 300)}`,
                      url: pageUrlLida || webCitations?.[0] || "",
                    };
                    console.log("✅ AI detected possible origin:", possibleOrigin.franchise);
                    
                    // If we also detected an author from the page, update authorUsed
                    if (originParsed.author && originParsed.author.length > 1) {
                      console.log("✅ AI detected author from page:", originParsed.author);
                      if (!authorUsed) {
                        authorUsed = originParsed.author;
                        authorSource = "mugen-archive-page";
                      }
                    }
                    if (originParsed.uploader) {
                      console.log("Uploader found:", originParsed.uploader);
                    }
                  } else {
                    console.log("AI origin detection: no origin found");
                  }
                } catch {
                  console.error("Failed to parse AI origin response");
                }
              }
            } else {
              console.error("AI origin detection failed:", originDetectRes.status);
            }
          } catch (originErr) {
            console.error("AI origin detection error:", originErr);
          }
        } else if (webContent.length <= 100) {
          console.log("Web content too short for origin detection:", webContent.length, "chars");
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

      // Also add a MUGEN Archive search query for character-specific info
      const mugenArchiveQuery = `"${characterName}"${authorQueryPart} MUGEN Char MUGEN Archive`;
      queryParts.push(mugenArchiveQuery);
      const combinedQueryFinal = queryParts.join("\n");

      searchTermFinal = combinedQueryFinal;
      queriesSentPerMode.push(`[Perplexity full-search] ${queryParts[0]}`);
      if (mugenArchiveQuery) queriesSentPerMode.push(`[Perplexity MUGEN Archive] ${mugenArchiveQuery}`);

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

    // ═══ ORIGIN DETECTION for non-original characters (franchise mismatch) ═══
    // If the character is NOT original but we have web content, check if the detected
    // franchise differs from the expected folder franchise
    if (!isOriginal && franchise && webContent.length > 100 && OPENAI_API_KEY && !possibleOrigin) {
      try {
        console.log("Running franchise mismatch detection for non-original char:", characterName, "expected:", franchise);
        const mismatchRes = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${OPENAI_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "gpt-4.1",
            temperature: 0,
            messages: [
              {
                role: "system",
                content: `You check if a fighting game character belongs to a DIFFERENT franchise than expected.

The user expects this character "${characterName}" to be from "${franchise}".
Read the web content and determine the character's ACTUAL franchise.

IMPORTANT: Some franchises are related (e.g. "Fatal Fury" and "King of Fighters" share characters like Terry Bogard). 
If the character appears in BOTH the expected franchise AND another franchise, report the OTHER franchise as the actual one — the user should know.

Synonyms that are the SAME franchise (do NOT report as mismatch):
- "KOF" = "King of Fighters" = "The King of Fighters"
- "SF" = "Street Fighter"
- "MK" = "Mortal Kombat"

Respond JSON only:
{"hasMismatch":true/false,"actualFranchise":"...","evidence":"exact quote showing this","confidence":"high/medium/low"}

If the character matches the expected franchise and has no other origin, respond: {"hasMismatch":false}`,
              },
              {
                role: "user",
                content: `Expected franchise: "${franchise}"\nCharacter: "${characterName}"\n\nWeb content:\n${webContent.slice(0, 6000)}`,
              },
            ],
          }),
        });

        if (mismatchRes.ok) {
          const mismatchData = await mismatchRes.json();
          const mismatchText = mismatchData.choices?.[0]?.message?.content || "";
          const mismatchJson = mismatchText.match(/\{[\s\S]*\}/);
          if (mismatchJson) {
            const parsed = JSON.parse(mismatchJson[0]);
            if (parsed.hasMismatch && parsed.actualFranchise) {
              possibleOrigin = {
                franchise: parsed.actualFranchise,
                source: `Franchise mismatch (${parsed.confidence}): expected "${franchise}", found "${parsed.actualFranchise}". ${parsed.evidence?.slice(0, 200) || ""}`,
                url: webCitations?.[0] || "",
              };
              console.log("✅ Franchise mismatch detected:", franchise, "→", parsed.actualFranchise);
            }
          }
        }
      } catch (mismatchErr) {
        console.error("Franchise mismatch detection error:", mismatchErr);
      }
    }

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
- The user THINKS this is an original character, but it might actually be from a franchise.
- Write the story based on LOCAL DATA primarily (move names, readme files, .def comments).
- If web data reveals the character is from a known franchise, still write the story — the origin detection is handled separately.
- If there is no local lore AND no web lore, write a brief creative story based on the character's moves and fighting style.
- Set officialName to the character's display name from the .def file as-is.
- For knownAs, prefer what you find in local or web files. If nothing, create one based on fighting style.
- Set knownAsSource appropriately: "official" if from wiki, "local" if from files, "created" if invented.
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
        searchTermFinal,
        authorUsed,
        authorSource,
        queriesSentPerMode,
        pageUrlLida,
        webContentLength: webContent.length,
        webContentPreview: webContent.slice(0, 500),
        webCitationsCount: webCitations.length,
        webCitations: webCitations.slice(0, 10),
        documentDomains,
        documentUrlsSent: documentUrls.slice(0, 20),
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
