import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { name, displayname, author, folderName, comments, commands } = await req.json();

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const systemPrompt = `You are a MUGEN fighting game movelist specialist. You analyze raw command data extracted from a character's .cmd file and produce TWO formatted outputs:

1. **movelist.dat** (English, in-game format)
2. **Site data** (Portuguese, for web showcase)

## movelist.dat FORMAT (ENGLISH)

The file uses MUGEN markup tags for colored headers: <#f0f000>:TITLE:</>
Use emulator-style notation for commands.

NOTATION TABLE:
| Symbol | Meaning |
|--------|---------|
| _U | Up |
| _D | Down |  
| _F | Forward |
| _B | Back |
| _QCF | Quarter Circle Forward (Down, Down-Forward, Forward) |
| _QCB | Quarter Circle Back (Down, Down-Back, Back) |
| _DSF | Dragon Punch / Shoryuken (Forward, Down, Down-Forward) |
| _HCF | Half Circle Forward |
| _HCB | Half Circle Back |
| ^X | Button X (Light Punch) |
| ^Y | Button Y (Strong Punch) |
| ^A | Button A (Light Kick) |
| ^B | Button B (Strong Kick) |
| ^C | Button C (Special 1) |
| ^Z | Button Z (Special 2) |
| ^X+^Y | Simultaneous buttons |
| (air) | Execute in air |

TRANSLATION from raw MUGEN commands:
- "~D, DF, F" or "D, DF, F" → _QCF
- "~D, DB, B" or "D, DB, B" → _QCB  
- "~F, D, DF" or "F, D, DF" → _DSF
- "~D, DF, F, D, DF, F" → _QCF_QCF (double quarter circle)
- "~D, DB, B, D, DB, B" → _QCB_QCB
- "F, F" → _F_F (dash)
- "D, D" → _D_D
- "a" → ^A, "b" → ^B, "c" → ^C, "x" → ^X, "y" → ^Y, "z" → ^Z
- "s" → Start
- "x+y" → ^X+^Y

## SITE FORMAT (PORTUGUESE)

Uses Unicode arrows and Portuguese names:
- _QCF → ↓↘→
- _QCB → ↓↙←
- _DSF → →↓↘
- ^X → Soco Fraco, ^Y → Soco Forte
- ^A → Chute Fraco, ^B → Chute Forte
- ^C → Especial 1, ^Z → Especial 2

## CATEGORIZATION

Analyze move names and commands to categorize:
- **Controls**: The 6 buttons + basic movement (always included)
- **Basic Attacks**: Simple motions (single direction + button, F+F, etc.)
- **Special Attacks**: Quarter circles, dragon punches, charge moves
- **Super Moves**: Double motions, complex inputs, moves requiring power/level
- **Extra Techniques**: Anything else (air moves, recoveries, counters)
- **Extras**: Taunts (Start), grabs, transformations

## RULES
- movelist.dat: ALL in English. Clean move names (translate if needed).
- Site: ALL in Portuguese. Translate move names.
- Generate a short description of the character in English (movelist) and Portuguese (site).
- If you recognize the character, use your knowledge to enhance descriptions.
- Align commands with spaces for readability in movelist.dat (use enough spaces between move name and notation).

You MUST respond using the provided tool.`;

    const commandsStr = commands?.map((c: any) => `${c.name}: ${c.command} (readable: ${c.commandReadable})`).join("\n") || "none";

    const userPrompt = `Generate the movelist for this MUGEN character:

- Name: "${displayname || name}"
- Author: "${author || 'unknown'}"
- Folder: "${folderName}"
- Comments: ${comments?.slice(0, 15)?.join(" | ") || "none"}

Commands from .cmd file:
${commandsStr}

Create both the movelist.dat content (English) and the site data (Portuguese).`;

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
              name: "set_movelist",
              description: "Set the generated movelist data in both formats",
              parameters: {
                type: "object",
                properties: {
                  movelistDat: {
                    type: "string",
                    description: "Complete movelist.dat file content with MUGEN color tags, emulator notation, in English. Include the full file from character name header to '- End of Commands -' footer.",
                  },
                  siteData: {
                    type: "object",
                    description: "Structured data for the website in Portuguese",
                    properties: {
                      description: {
                        type: "string",
                        description: "Character description in Portuguese (1-2 sentences)",
                      },
                      controls: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            name: { type: "string", description: "Button/control name in Portuguese" },
                            input: { type: "string", description: "Input with Unicode arrows" },
                          },
                          required: ["name", "input"],
                        },
                        description: "Controls section (6 buttons + basic movements)",
                      },
                      basicAttacks: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            name: { type: "string", description: "Move name in Portuguese" },
                            input: { type: "string", description: "Input with Unicode arrows" },
                          },
                          required: ["name", "input"],
                        },
                      },
                      specialAttacks: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            name: { type: "string", description: "Move name in Portuguese" },
                            input: { type: "string", description: "Input with Unicode arrows" },
                          },
                          required: ["name", "input"],
                        },
                      },
                      superMoves: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            name: { type: "string", description: "Move name in Portuguese" },
                            input: { type: "string", description: "Input with Unicode arrows" },
                          },
                          required: ["name", "input"],
                        },
                      },
                      extraTechniques: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            name: { type: "string", description: "Move name in Portuguese" },
                            input: { type: "string", description: "Input with Unicode arrows" },
                          },
                          required: ["name", "input"],
                        },
                      },
                      extras: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            name: { type: "string", description: "Extra name in Portuguese" },
                            input: { type: "string", description: "Input or description" },
                          },
                          required: ["name", "input"],
                        },
                      },
                    },
                    required: ["description", "controls", "basicAttacks", "specialAttacks", "superMoves", "extraTechniques", "extras"],
                  },
                  confidence: {
                    type: "number",
                    description: "Confidence 0-100 in the movelist accuracy",
                  },
                },
                required: ["movelistDat", "siteData", "confidence"],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "set_movelist" } },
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
    console.error("generate-movelist error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
