import { createContext, useContext, useState, useCallback, type ReactNode } from 'react';
import { processCharacterZip, type MugenCharacterData } from '@/lib/mugenParser';
import {
  type StagingCharacter,
  type StagingStatus,
  type CharacterName,
  buildFinalName,
  calculateLevel,
  suggestClassification,
  detectPowers,
  detectProblems,
} from '@/types/staging';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { ClassifyResult } from '@/components/CharacterTypePanel';
import type { MovelistResult } from '@/components/MovelistPanel';
import { normalizeClassifyResult, normalizeRenameResult } from '@/lib/aiReasoning';
import { extractCharacterIdentity } from '@/lib/characterIdentity';
import { extractMovelist, injectInternetDescription } from '@/lib/movelistExtractor';

interface RenameResult {
  displayName: string;
  knownAs?: string;
  slug: string;
  folderName: string;
  franchise: string;
  confidence: number;
  reasoning: string;
}

interface AILogEntry {
  timestamp: number;
  type: string;
  request: any;
  response: any;
}

interface AIResults {
  rename?: RenameResult;
  classify?: ClassifyResult;
  movelist?: MovelistResult;
  isRenaming?: boolean;
  isClassifying?: boolean;
  logs?: AILogEntry[];
}

interface StagingContextType {
  characters: StagingCharacter[];
  isProcessing: boolean;
  processingCharId: string | null;
  processedCharIds: Set<string>;
  aiResults: Record<string, AIResults>;
  addCharactersFromFiles: (files: File[], parentFolderName: string) => Promise<void>;
  updateCharacter: (id: string, updates: Partial<StagingCharacter>) => void;
  updateCharacterName: (id: string, nameStructure: CharacterName) => void;
  setStatus: (id: string, status: StagingStatus) => void;
  reorderCharacter: (id: string, newOrder: number) => void;
  removeCharacter: (id: string) => void;
  clearAll: () => void;
  getSelectDefPreview: () => string;
  getFilteredCharacters: (filter: StagingStatus | 'todos') => StagingCharacter[];
  hasDuplicates: () => string[];
  hasEmptyFields: () => string[];
  validateBeforeApply: () => { valid: boolean; errors: string[] };
  setAIResult: (charId: string, key: keyof AIResults, value: any) => void;
  runAIRename: (charId: string) => Promise<void>;
  runAIClassify: (charId: string) => Promise<void>;
  runSecondLoreSearch: (charId: string) => Promise<void>;
  acceptAlternativeLore: (charId: string) => void;
  importSelectDefList: (text: string) => void;
  isCharReady: (charId: string) => boolean;
}

const StagingContext = createContext<StagingContextType | null>(null);

export function useStagingContext() {
  const ctx = useContext(StagingContext);
  if (!ctx) throw new Error('useStagingContext must be inside StagingProvider');
  return ctx;
}

/** Try to parse a folder name into structured name parts */
function parseFolderToName(folderName: string): CharacterName {
  let remaining = folderName.toLowerCase().replace(/[^a-z0-9\-_]/g, '');
  
  let vNumber = 0;
  const vMatch = remaining.match(/-v(\d+)$/);
  if (vMatch) {
    vNumber = parseInt(vMatch[1]);
    remaining = remaining.slice(0, -vMatch[0].length);
  }

  let style = '';
  const parts = remaining.split('-');
  if (parts.length > 1) {
    const lastPart = parts[parts.length - 1];
    if (isNaN(Number(lastPart))) {
      style = lastPart;
      parts.pop();
    }
  }
  remaining = parts.join('-');

  let version = '';
  const numMatch = remaining.match(/(\d+)$/);
  if (numMatch) {
    version = numMatch[1];
    remaining = remaining.slice(0, -version.length);
  }

  return {
    base: remaining || folderName.toLowerCase(),
    version,
    style,
    vNumber,
  };
}

function buildCharacterFolderName(parentFolderName: string, displayName: string, fallbackFolderName: string): string {
  const parent = parentFolderName.trim().toLowerCase();
  // Convert display name to slug: remove spaces, all lowercase
  const rawSlug = (displayName || fallbackFolderName)
    .trim()
    .replace(/\s+/g, '')      // "Shadow Blade" → "ShadowBlade"
    .replace(/[\\/.:]+/g, '')  // remove path chars
    .trim()
    .toLowerCase();            // "ShadowBlade" → "shadowblade"

  if (!parent) return rawSlug || fallbackFolderName;
  if (!rawSlug) return parent;

  // ANTI-DUPLICATION: check if the slug already starts with the parent prefix
  const slugLower = rawSlug.toLowerCase();
  if (slugLower.startsWith(parent + '-') || slugLower.startsWith(parent)) {
    // The slug already contains the parent, strip it
    const stripped = rawSlug.slice(parent.length).replace(/^[-_]/, '');
    if (stripped) return `${parent}-${stripped}`;
    return parent;
  }

  // Also check common variations (originais vs originals, etc.)
  const PARENT_VARIATIONS: Record<string, string[]> = {
    'originais': ['originals', 'original'],
    'originals': ['originais', 'original'],
  };
  const variations = PARENT_VARIATIONS[parent] || [];
  for (const variant of variations) {
    if (slugLower.startsWith(variant + '-') || slugLower.startsWith(variant)) {
      const stripped = rawSlug.slice(variant.length).replace(/^[-_]/, '');
      if (stripped) return `${parent}-${stripped}`;
      return parent;
    }
  }

  return `${parent}-${rawSlug}`;
}

export function StagingProvider({ children }: { children: ReactNode }) {
  const [characters, setCharacters] = useState<StagingCharacter[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [aiResults, setAIResults] = useState<Record<string, AIResults>>({});
  const [processingCharId, setProcessingCharId] = useState<string | null>(null);
  const [processedCharIds, setProcessedCharIds] = useState<Set<string>>(new Set());

  const isCharReady = useCallback((charId: string) => processedCharIds.has(charId), [processedCharIds]);

  const setAIResult = useCallback((charId: string, key: keyof AIResults, value: any) => {
    setAIResults(prev => ({
      ...prev,
      [charId]: { ...prev[charId], [key]: value },
    }));
  }, []);

  const addAILog = useCallback((charId: string, type: string, request: any, response: any) => {
    setAIResults(prev => {
      const existing = prev[charId] || {};
      const logs = [...(existing.logs || []), { timestamp: Date.now(), type, request, response }];
      return { ...prev, [charId]: { ...existing, logs } };
    });
  }, []);

  // LOCAL deterministic rename — no Edge Function, no LLM
  const runAIRename = useCallback(async (charId: string) => {
    const char = characters.find(c => c.id === charId);
    if (!char?.parsedData) return;

    setAIResult(charId, 'isRenaming', true);
    try {
      // 100% local — reads .def, folder, documentation files
      const identity = extractCharacterIdentity(char.parsedData);
      const resolvedFinalName = buildCharacterFolderName(
        char.targetParentFolder,
        identity.displayName,
        char.originalFolderName,
      );

      const renameResult: RenameResult = {
        displayName: identity.displayName,
        knownAs: identity.knownAs,
        slug: identity.slug,
        folderName: resolvedFinalName,
        franchise: identity.franchise,
        confidence: identity.confidence,
        reasoning: identity.reasoning,
      };

      addAILog(charId, 'rename-local', {
        name: char.parsedData.def?.name,
        displayname: char.parsedData.def?.displayname,
        folderName: char.originalFolderName,
        method: 'LOCAL deterministic (no LLM)',
      }, renameResult);

      setAIResult(charId, 'rename', renameResult);
      setCharacters(prev => prev.map(c =>
        c.id === charId ? {
          ...c,
          displayName: renameResult.displayName,
          finalName: resolvedFinalName,
          knownAs: renameResult.knownAs || c.knownAs,
        } : c
      ));

      // Also re-extract movelist with updated name
      try {
        const movelistResultData = extractMovelist(char.parsedData, renameResult.displayName, renameResult.knownAs || '');
        setAIResult(charId, 'movelist', movelistResultData);
      } catch (moveErr) {
        console.error('Movelist re-extraction failed:', moveErr);
      }
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Erro ao extrair identidade');
    } finally {
      setAIResult(charId, 'isRenaming', false);
    }
  }, [characters, setAIResult, addAILog]);

  // AI Classify function
  const runAIClassify = useCallback(async (charId: string) => {
    const char = characters.find(c => c.id === charId);
    if (!char?.parsedData.def) return;

    setAIResult(charId, 'isClassifying', true);
    try {
      const moveNames = char.parsedData.cmd?.commands.map(c => c.name) || [];
      // Get web description from movelist if available for better classification
      const movelistData = aiResults[charId]?.movelist;
      const webDescription = movelistData?.movelistDat
        ? (() => {
            const match = movelistData.movelistDat.match(/<#f0f000>:(?:Descrição|Description \/ Story):<\/>([\s\S]*?)(?:\n\n<#f0f000>:|\n- End of Commands -)/);
            return match?.[1]?.trim() || '';
          })()
        : '';

      const { data, error } = await supabase.functions.invoke('classify-character', {
        body: {
          name: char.parsedData.def.name,
          displayname: char.parsedData.def.displayname,
          author: char.parsedData.def.author,
          folderName: char.originalFolderName,
          comments: char.parsedData.def.comments,
          moveNames,
          documentationFiles: char.parsedData.documentationFiles,
          characterDescription: webDescription,
        },
      });
      addAILog(charId, 'classify', { name: char.parsedData.def.name, folderName: char.originalFolderName }, data);
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      const normalizedClassify = normalizeClassifyResult(data as ClassifyResult, {
        name: char.parsedData.def.name,
        displayname: char.parsedData.def.displayname,
        folderName: char.originalFolderName,
        comments: char.parsedData.def.comments,
        moveNames,
        documentationFiles: char.parsedData.documentationFiles,
      });

      setAIResult(charId, 'classify', normalizedClassify);
      toast.success(`Tipo classificado com sucesso`);
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Erro ao classificar tipo');
    } finally {
      setAIResult(charId, 'isClassifying', false);
    }
  }, [characters, setAIResult, aiResults]);

  // Second lore search — deep search when possibleOrigin is detected
  const runSecondLoreSearch = useCallback(async (charId: string) => {
    const char = characters.find(c => c.id === charId);
    if (!char?.possibleOrigin) return;

    setCharacters(prev => prev.map(c =>
      c.id === charId ? { ...c, isSearchingAlternativeLore: true } : c
    ));

    try {
      const movelistData = aiResults[charId]?.movelist;
      const localDescription = movelistData?.movelistDat
        ? (() => {
            const match = movelistData.movelistDat.match(/<#f0f000>:(?:Descrição|Description \/ Story):<\/>([\s\S]*?)(?:\n\n<#f0f000>:|\n- End of Commands -)/);
            return match?.[1]?.trim() || '';
          })()
        : '';

      // Extract page description from web search debug
      const webDebug = movelistData?.webSearchDebug;
      const pageDesc = webDebug?.webCitations?.[0] ? '' : '';

      const { data, error } = await supabase.functions.invoke('search-character-description', {
        body: {
          characterName: char.displayName || char.originalFolderName,
          secondSearchMode: true,
          detectedFranchise: char.possibleOrigin.franchise,
          mugenArchiveUrl: char.possibleOrigin.url || '',
          pageDescription: pageDesc,
          localDescription,
        },
      });

      if (error) throw error;

      if (data?.success) {
        setCharacters(prev => prev.map(c =>
          c.id === charId ? {
            ...c,
            isSearchingAlternativeLore: false,
            alternativeLore: {
              franchise: char.possibleOrigin!.franchise,
              story: data.story || '',
              storyPtBr: data.storyPtBr || '',
              sources: data.sources || '',
              searchLinks: data.searchLinks || [],
              mugenArchiveUrl: char.possibleOrigin!.url || '',
              pageDescription: data.suggestedFolderName || '',
            },
          } : c
        ));
        addAILog(charId, 'second-lore-search', {
          franchise: char.possibleOrigin.franchise,
          characterName: char.displayName,
        }, data);
        toast.success('Busca de lore alternativa concluída!');
      } else {
        throw new Error(data?.error || 'Busca não retornou resultados');
      }
    } catch (err: any) {
      console.error('Second lore search failed:', err);
      toast.error('Falha na busca de lore alternativa');
      setCharacters(prev => prev.map(c =>
        c.id === charId ? { ...c, isSearchingAlternativeLore: false } : c
      ));
    }
  }, [characters, aiResults, setCharacters, addAILog]);

  // Accept alternative lore — replace original story with the detected origin's story
  const acceptAlternativeLore = useCallback((charId: string) => {
    setCharacters(prev => prev.map(c => {
      if (c.id !== charId || !c.alternativeLore) return c;

      const lore = c.alternativeLore;
      // Update description translation and sources
      return {
        ...c,
        descriptionTranslation: lore.storyPtBr || c.descriptionTranslation,
        descriptionSources: lore.sources || c.descriptionSources,
        // Clear possible origin warning since user accepted
        possibleOrigin: null,
      };
    }));
    toast.success('Lore alternativa aceita! História atualizada.');
  }, []);

  const addCharactersFromFiles = useCallback(async (files: File[], parentFolderName: string) => {
    setIsProcessing(true);
    const newChars: StagingCharacter[] = [];
    let nextOrder = characters.length + 1;

    for (const file of files) {
      if (!file.name.endsWith('.zip')) continue;
      try {
        const data = await processCharacterZip(file);
        const life = data.cns?.stats.life || 1000;
        const power = data.cns?.stats.power || 3000;
        const attack = data.cns?.stats.attack || 100;
        const defence = data.cns?.stats.defence || 100;
        const level = calculateLevel(power);
        const classification = suggestClassification(life, power, attack);

        const commandNames = data.cmd?.commands.map(c => c.name) || [];
        const detectedPwrs = detectPowers(commandNames);
        const problems = detectProblems(life, power, attack, defence);

        const initialDisplayName = data.def?.displayname || data.def?.name || data.folderName;
        const initialFinalName = buildCharacterFolderName(parentFolderName, initialDisplayName, data.folderName);
        const nameStructure = parseFolderToName(initialFinalName);

        const newChar: StagingCharacter = {
          id: crypto.randomUUID(),
          originalFolderName: data.folderName,
          originalDefName: data.def?.name || data.folderName,
          originalDisplayName: data.def?.displayname || data.folderName,
          originalZipFile: file,
          targetParentFolder: parentFolderName,
          life,
          power,
          attack,
          defence,
          level,
          nameStructure,
          finalName: initialFinalName,
          displayName: initialDisplayName,
          knownAs: '',
          classification,
          classificationSuggested: classification,
          detectedPowers: detectedPwrs,
          problems,
          status: 'pendente',
          order: nextOrder++,
          selectDefOrder: 1,
          parsedData: data,
        };
        newChars.push(newChar);
      } catch (err) {
        console.error(`Falha ao processar ${file.name}:`, err);
        toast.error(`Erro ao processar ${file.name}`);
      }
    }

    setCharacters(prev => [...prev, ...newChars]);
    if (newChars.length > 0) {
      toast.success(`${newChars.length} personagem(ns) adicionado(s) ao staging`);
    }
    setIsProcessing(false);

    for (const char of newChars) {
      setProcessingCharId(char.id);
      try {
        // LOCAL deterministic rename — no Edge Function
        setAIResult(char.id, 'isRenaming', true);
        const identity = extractCharacterIdentity(char.parsedData);
        const resolvedFinalName = buildCharacterFolderName(
          char.targetParentFolder,
          identity.displayName,
          char.originalFolderName,
        );

        const renameResult: RenameResult = {
          displayName: identity.displayName,
          knownAs: identity.knownAs,
          slug: identity.slug,
          folderName: resolvedFinalName,
          franchise: identity.franchise,
          confidence: identity.confidence,
          reasoning: identity.reasoning,
        };

        addAILog(char.id, 'rename-auto-local', {
          name: char.parsedData.def?.name,
          displayname: char.parsedData.def?.displayname,
          folderName: char.originalFolderName,
          method: 'LOCAL deterministic (no LLM)',
        }, renameResult);

        setAIResult(char.id, 'rename', renameResult);
        setCharacters(prev => prev.map(c =>
          c.id === char.id ? {
            ...c,
            displayName: renameResult.displayName,
            finalName: resolvedFinalName,
            knownAs: renameResult.knownAs || c.knownAs,
          } : c
        ));
        setAIResult(char.id, 'isRenaming', false);

        // AUTO-RUN movelist extraction (100% local first)
        try {
          const movelistName = renameResult.displayName || char.parsedData.def?.displayname || char.parsedData.def?.name || char.originalFolderName;
          let movelistResultData = extractMovelist(char.parsedData, movelistName, renameResult.knownAs || '');
          setAIResult(char.id, 'movelist', movelistResultData);
          addAILog(char.id, 'movelist-auto-local', {
            displayName: movelistName,
            method: 'LOCAL deterministic',
            descriptionSource: movelistResultData.debug.descriptionSource,
            descriptionDetails: movelistResultData.debug.descriptionDetails,
            fallbackUsed: movelistResultData.debug.fallbackUsed,
            fallbackReason: movelistResultData.debug.fallbackReason,
          }, movelistResultData);

          // If no description found locally, or local description is non-English, search/translate externally
          if (movelistResultData.needsInternetDescription) {
            addAILog(char.id, 'description-internet-search', {
              characterName: movelistName,
              franchise: renameResult.franchise || '',
              author: char.parsedData.def?.author || '',
              localDescriptionPresent: movelistResultData.debug.descriptionSource === 'local',
              localDescriptionDetails: movelistResultData.debug.descriptionDetails,
              reason: 'Busca web obrigatória: knownAs + descrição em inglês + merge de info',
            }, { status: 'searching...' });

            try {
              // Extract local description from movelist (try both old and new header formats)
              const localDescriptionMatch = movelistResultData.movelistDat.match(/<#f0f000>:(?:Descrição|Description \/ Story):<\/>([\s\S]*?)(?:\n\n<#f0f000>:|\n- End of Commands -)/);
              const localDescription = localDescriptionMatch?.[1]?.trim() || '';

              // Extract URLs from all documentation files for Perplexity to access
              const extractedUrls: string[] = [];
              for (const doc of (char.parsedData.documentationFiles || [])) {
                const urlMatches = doc.content.match(/https?:\/\/[^\s"'<>\])+,]+/g);
                if (urlMatches) {
                  for (const url of urlMatches) {
                    const cleanUrl = url.replace(/[.)]+$/, '');
                    if (!extractedUrls.includes(cleanUrl)) extractedUrls.push(cleanUrl);
                  }
                }
              }

              // Detect if this is an "original" character based on folder name
              const parentLower = char.targetParentFolder.trim().toLowerCase();
              const isOriginal = ['originais', 'originals', 'original'].includes(parentLower);

              // Extract author: prefer .def, fallback to documentation files
              let resolvedAuthor = char.parsedData.def?.author || '';
              if (!resolvedAuthor) {
                for (const doc of (char.parsedData.documentationFiles || [])) {
                  const authorMatch = doc.content.match(/(?:^|\n)\s*(?:author|creator|created by|made by|by)\s*[:=]\s*(.+)/im);
                  if (authorMatch) {
                    resolvedAuthor = authorMatch[1].trim().replace(/['"]/g, '');
                    if (resolvedAuthor.length >= 2) break;
                    resolvedAuthor = '';
                  }
                }
              }

              const { data: descData, error: descError } = await supabase.functions.invoke('search-character-description', {
                body: {
                  characterName: movelistName,
                  franchise: renameResult.franchise || '',
                  author: resolvedAuthor,
                  characterVersion: char.nameStructure?.version || '',
                  localDescription,
                  documentUrls: extractedUrls.slice(0, 20),
                  isOriginal,
                },
              });

              if (!descError && descData?.found && descData?.description) {
                // Store web search debug info
                if (descData._debug) {
                  movelistResultData = { ...movelistResultData, webSearchDebug: descData._debug };
                }
                movelistResultData = injectInternetDescription(movelistResultData, descData.description, descData.source || 'internet');
                setAIResult(char.id, 'movelist', movelistResultData);
                // Update knownAs from web search result
                if (descData?.knownAs) {
                  // Build displayName: use officialName if available, append version
                  const officialName = descData.officialName || '';
                  const version = char.nameStructure?.version || '';
                  let newDisplayName: string | undefined;
                  if (officialName) {
                    // If officialName already contains the version, use as-is
                    newDisplayName = officialName;
                    if (version && !officialName.includes(version)) {
                      newDisplayName = `${officialName} ${version}`;
                    }
                  }

                  setCharacters(prev => prev.map(c => {
                    if (c.id !== char.id) return c;
                    const updatedDisplayName = newDisplayName || c.displayName;
                    const updatedFinalName = newDisplayName
                      ? buildCharacterFolderName(c.targetParentFolder, updatedDisplayName, c.originalFolderName)
                      : c.finalName;
                    return {
                      ...c,
                      knownAs: descData.knownAs,
                      knownAsReason: descData.knownAsReason || '',
                      knownAsTranslation: descData.knownAsTranslation || '',
                      knownAsSource: descData.knownAsSource || undefined,
                      descriptionTranslation: descData.descriptionTranslation || '',
                      descriptionSources: descData.descriptionSources || '',
                      possibleOrigin: descData.possibleOrigin || null,
                      ...(newDisplayName ? { displayName: updatedDisplayName, finalName: updatedFinalName } : {}),
                    };
                  }));
                  
                  // Auto-trigger second lore search if possible origin was detected
                  if (descData.possibleOrigin) {
                    console.log('Auto-triggering second lore search for:', char.id, descData.possibleOrigin.franchise);
                    // We can't call runSecondLoreSearch directly because the char state hasn't updated yet
                    // So we schedule it for after state update
                    setTimeout(async () => {
                      try {
                        const movelistDataForSearch = aiResults[char.id]?.movelist;
                        const localDesc = movelistDataForSearch?.movelistDat
                          ? (() => {
                              const m = movelistDataForSearch.movelistDat.match(/<#f0f000>:(?:Descrição|Description \/ Story):<\/>([\s\S]*?)(?:\n\n<#f0f000>:|\n- End of Commands -)/);
                              return m?.[1]?.trim() || '';
                            })()
                          : '';

                        setCharacters(prev => prev.map(c =>
                          c.id === char.id ? { ...c, isSearchingAlternativeLore: true } : c
                        ));

                        const { data: loreData, error: loreError } = await supabase.functions.invoke('search-character-description', {
                          body: {
                            characterName: movelistName,
                            secondSearchMode: true,
                            detectedFranchise: descData.possibleOrigin.franchise,
                            mugenArchiveUrl: descData.possibleOrigin.url || '',
                            pageDescription: '',
                            localDescription: localDesc,
                          },
                        });

                        if (!loreError && loreData?.success) {
                          setCharacters(prev => prev.map(c =>
                            c.id === char.id ? {
                              ...c,
                              isSearchingAlternativeLore: false,
                              alternativeLore: {
                                franchise: descData.possibleOrigin.franchise,
                                story: loreData.story || '',
                                storyPtBr: loreData.storyPtBr || '',
                                sources: loreData.sources || '',
                                searchLinks: loreData.searchLinks || [],
                                mugenArchiveUrl: descData.possibleOrigin.url || '',
                                pageDescription: loreData.suggestedFolderName || '',
                              },
                            } : c
                          ));
                          addAILog(char.id, 'second-lore-auto', {
                            franchise: descData.possibleOrigin.franchise,
                          }, loreData);
                        } else {
                          setCharacters(prev => prev.map(c =>
                            c.id === char.id ? { ...c, isSearchingAlternativeLore: false } : c
                          ));
                        }
                      } catch (err) {
                        console.error('Auto second lore search failed:', err);
                        setCharacters(prev => prev.map(c =>
                          c.id === char.id ? { ...c, isSearchingAlternativeLore: false } : c
                        ));
                      }
                    }, 100);
                  }
                }
                addAILog(char.id, 'description-internet-found', {
                  characterName: movelistName,
                  source: descData.source,
                  usedLocalDescription: Boolean(localDescription),
                }, {
                  found: true,
                  descriptionPreview: descData.description.slice(0, 300),
                  descriptionSource: 'internet',
                  descriptionDetails: `Fonte: ${descData.source}`,
                  author: descData.author || null,
                });
              } else {
                // Store debug even when description not found
                if (descData?._debug) {
                  movelistResultData = { ...movelistResultData, webSearchDebug: descData._debug };
                  setAIResult(char.id, 'movelist', movelistResultData);
                }
                addAILog(char.id, 'description-internet-notfound', {
                  characterName: movelistName,
                  error: descError?.message || descData?.error || 'Não encontrado',
                }, {
                  found: false,
                  descriptionSource: 'none',
                  descriptionDetails: 'Busca externa não retornou descrição útil.',
                });
              }
            } catch (descErr) {
              console.error(`Busca de descrição falhou para ${movelistName}:`, descErr);
              addAILog(char.id, 'description-internet-error', {
                characterName: movelistName,
                error: String(descErr),
              }, { found: false, error: String(descErr) });
            }
          }
        } catch (moveErr) {
          console.error(`Movelist falhou para ${char.originalFolderName}:`, moveErr);
        }

        setAIResult(char.id, 'isClassifying', true);
        const cmdMoveNames = char.parsedData.cmd?.commands.map(c => c.name) || [];
        const { data: classifyData, error: classifyError } = await supabase.functions.invoke('classify-character', {
          body: {
            name: char.parsedData.def?.name,
            displayname: char.parsedData.def?.displayname,
            author: char.parsedData.def?.author,
            folderName: char.originalFolderName,
            comments: char.parsedData.def?.comments,
            moveNames: cmdMoveNames,
            documentationFiles: char.parsedData.documentationFiles,
          },
        });
        addAILog(char.id, 'classify-auto', { folderName: char.originalFolderName }, classifyData);
        if (!classifyError && classifyData && !classifyData.error) {
          const normalizedClassify = normalizeClassifyResult(classifyData as ClassifyResult, {
            name: char.parsedData.def?.name,
            displayname: char.parsedData.def?.displayname,
            folderName: char.originalFolderName,
            comments: char.parsedData.def?.comments,
            moveNames: cmdMoveNames,
            documentationFiles: char.parsedData.documentationFiles,
          });

          setAIResult(char.id, 'classify', normalizedClassify);
        }
        setAIResult(char.id, 'isClassifying', false);

        // Difficulty classification removed — user sets order manually
        setProcessedCharIds(prev => new Set(prev).add(char.id));
      } catch (err) {
        console.error(`IA falhou para ${char.originalFolderName}:`, err);
        setAIResult(char.id, 'isRenaming', false);
        setAIResult(char.id, 'isClassifying', false);
        setProcessedCharIds(prev => new Set(prev).add(char.id));
      }
    }
    setProcessingCharId(null);
  }, [characters.length, setAIResult, addAILog]);

  const updateCharacter = useCallback((id: string, updates: Partial<StagingCharacter>) => {
    setCharacters(prev => prev.map(c => {
      if (c.id !== id) return c;

      const nextDisplayName = updates.displayName ?? c.displayName;
      const nextFinalName = updates.finalName ?? (
        updates.displayName !== undefined
          ? buildCharacterFolderName(c.targetParentFolder, nextDisplayName, c.originalFolderName)
          : c.finalName
      );

      return { ...c, ...updates, finalName: nextFinalName };
    }));
  }, []);

  const updateCharacterName = useCallback((id: string, nameStructure: CharacterName) => {
    const finalName = buildFinalName(nameStructure);
    setCharacters(prev => prev.map(c =>
      c.id === id ? { ...c, nameStructure, finalName } : c
    ));
  }, []);

  const setStatus = useCallback((id: string, status: StagingStatus) => {
    setCharacters(prev => prev.map(c => c.id === id ? { ...c, status } : c));
  }, []);

  const reorderCharacter = useCallback((id: string, newOrder: number) => {
    setCharacters(prev => {
      const sorted = [...prev].sort((a, b) => a.order - b.order);
      const idx = sorted.findIndex(c => c.id === id);
      if (idx === -1) return prev;
      const [item] = sorted.splice(idx, 1);
      sorted.splice(newOrder - 1, 0, item);
      return sorted.map((c, i) => ({ ...c, order: i + 1 }));
    });
  }, []);

  const removeCharacter = useCallback((id: string) => {
    setCharacters(prev => {
      const filtered = prev.filter(c => c.id !== id);
      return filtered.map((c, i) => ({ ...c, order: i + 1 }));
    });
    setAIResults(prev => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);

  const clearAll = useCallback(() => {
    setCharacters([]);
    setAIResults({});
    setProcessingCharId(null);
    setProcessedCharIds(new Set());
  }, []);

  const getSelectDefPreview = useCallback(() => {
    return characters
      .filter(c => c.status !== 'ajustar')
      .sort((a, b) => a.order - b.order)
      .map(c => `${c.finalName},stages/.def,ORDER=${String(c.selectDefOrder).padStart(2, '0')},includestage=1`)
      .join('\n');
  }, [characters]);

  const importSelectDefList = useCallback((text: string) => {
    const lines = text.split('\n').filter(l => l.trim() && !l.trim().startsWith(';') && !l.trim().startsWith('['));

    // Build a map: folderName (lowercase) -> orderValue
    const orderMap = new Map<string, number>();
    for (const line of lines) {
      const trimmed = line.trim().replace(/;$/, '');
      const parts = trimmed.split(',').map(p => p.trim());
      const folderName = parts[0]?.toLowerCase();
      if (!folderName) continue;

      let orderValue = 1;
      for (const part of parts) {
        const orderMatch = part.match(/ORDER\s*=\s*(\d+)/i);
        if (orderMatch) {
          orderValue = parseInt(orderMatch[1]);
          break;
        }
      }
      orderMap.set(folderName, orderValue);
    }

    if (orderMap.size === 0) {
      toast.info('Nenhuma linha válida encontrada no arquivo.');
      return;
    }

    setCharacters(prev => {
      let matchCount = 0;
      const updated = prev.map(c => {
        const origLower = c.originalFolderName.toLowerCase();
        const finalLower = c.finalName.toLowerCase();
        const order = orderMap.get(origLower) ?? orderMap.get(finalLower);
        if (order !== undefined) {
          matchCount++;
          return { ...c, selectDefOrder: order };
        }
        return c;
      });

      // Use setTimeout to show toast after state update
      setTimeout(() => {
        if (matchCount > 0) {
          toast.success(`${matchCount} personagem(ns) com order atualizado`);
        } else {
          toast.info('Nenhum personagem correspondeu à lista importada. Os nomes precisam bater com os nomes originais das pastas ZIP.');
        }
      }, 0);

      return updated;
    });
  }, []);

  const getFilteredCharacters = useCallback((filter: StagingStatus | 'todos') => {
    const sorted = [...characters].sort((a, b) => a.order - b.order);
    if (filter === 'todos') return sorted;
    return sorted.filter(c => c.status === filter);
  }, [characters]);

  const hasDuplicates = useCallback(() => {
    const names = characters.map(c => c.finalName);
    const dupes = names.filter((n, i) => names.indexOf(n) !== i);
    return [...new Set(dupes)];
  }, [characters]);

  const hasEmptyFields = useCallback(() => {
    const issues: string[] = [];
    characters.forEach(c => {
      if (!c.finalName.trim()) issues.push(`Personagem ordem ${c.order}: nome vazio`);
      if (!c.nameStructure.base.trim()) issues.push(`Personagem ordem ${c.order}: base do nome vazia`);
    });
    return issues;
  }, [characters]);

  const validateBeforeApply = useCallback(() => {
    const errors: string[] = [];
    const dupes = hasDuplicates();
    if (dupes.length > 0) errors.push(`Nomes duplicados: ${dupes.join(', ')}`);
    errors.push(...hasEmptyFields());
    const pending = characters.filter(c => c.status === 'pendente');
    if (pending.length > 0) errors.push(`${pending.length} personagem(ns) ainda pendente(s)`);
    return { valid: errors.length === 0, errors };
  }, [characters, hasDuplicates, hasEmptyFields]);

  return (
    <StagingContext.Provider value={{
      characters, isProcessing, processingCharId, processedCharIds, aiResults,
      addCharactersFromFiles, updateCharacter, updateCharacterName,
      setStatus, reorderCharacter, removeCharacter, clearAll,
      getSelectDefPreview, getFilteredCharacters,
      hasDuplicates, hasEmptyFields, validateBeforeApply,
      setAIResult, runAIRename, runAIClassify, runSecondLoreSearch, acceptAlternativeLore, importSelectDefList, isCharReady,
    }}>
      {children}
    </StagingContext.Provider>
  );
}
