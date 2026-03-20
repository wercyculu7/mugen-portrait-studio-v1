import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { name, displayname, author, folderName, comments, moveNames } = await req.json();

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const systemPrompt = `You are a MUGEN character naming specialist. Your job is to analyze character metadata and produce a clean, standardized name.

Rules:
1. Remove prefixes like WIP_, BETA_, TEST_, v2, _final, _edit, _by_*, etc.
2. If the name is in Chinese/Japanese/Korean characters, translate it to the most commonly known English/romanized name.
3. If the name references a known fighting game character (Street Fighter, KOF, Marvel, etc.), use the canonical English name.
4. The slug format must be: lowercase, no spaces, no special characters, only letters and hyphens. Example: "ryu", "ken-masters", "terry-bogard"
5. The display name should be the proper, capitalized version. Example: "Ryu", "Ken Masters", "Terry Bogard"
6. If the character seems to be an original (not from a known franchise), keep the original name but clean it up.
7. The folder name pattern is: "originais-{slug}" for originals, or "{franchise}-{slug}" for known characters. Examples: "streetfighter-ryu", "kof-terry", "originais-darkwarrior"

You MUST respond using the provided tool.`;

    const userPrompt = `Analyze this MUGEN character and provide the clean name:

- Current name field: "${name}"
- Current displayname field: "${displayname}"
- Author: "${author}"
- Current folder name: "${folderName}"
- Comments from .def file: ${comments?.slice(0, 10)?.join(" | ") || "none"}
- Move names from .cmd: ${moveNames?.slice(0, 20)?.join(", ") || "none"}

Determine the canonical name and generate the standardized slug.`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "set_character_name",
              description: "Set the cleaned and standardized character name",
              parameters: {
                type: "object",
                properties: {
                  displayName: {
                    type: "string",
                    description: "Clean, properly capitalized display name (e.g. 'Ryu', 'Terry Bogard')",
                  },
                  slug: {
                    type: "string",
                    description: "Lowercase slug with no spaces or special chars (e.g. 'ryu', 'terry-bogard')",
                  },
                  folderName: {
                    type: "string",
                    description: "Full folder name in format franchise-slug or originais-slug (e.g. 'streetfighter-ryu', 'originais-darkwarrior')",
                  },
                  franchise: {
                    type: "string",
                    description: "Detected franchise or 'original' if not from a known franchise",
                  },
                  confidence: {
                    type: "number",
                    description: "Confidence level 0-100 in the name identification",
                  },
                  reasoning: {
                    type: "string",
                    description: "Brief explanation of how you identified the character",
                  },
                },
                required: ["displayName", "slug", "folderName", "franchise", "confidence", "reasoning"],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "set_character_name" } },
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limit exceeded, try again later." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "Payment required." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const t = await response.text();
      console.error("AI error:", response.status, t);
      throw new Error("AI gateway error");
    }

    const data = await response.json();
    const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];

    if (!toolCall?.function?.arguments) {
      throw new Error("No tool call response from AI");
    }

    const result = JSON.parse(toolCall.function.arguments);

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("rename-character error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
