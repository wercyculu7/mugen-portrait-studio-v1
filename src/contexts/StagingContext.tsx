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

interface StagingContextType {
  characters: StagingCharacter[];
  isProcessing: boolean;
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
}

const StagingContext = createContext<StagingContextType | null>(null);

export function useStagingContext() {
  const ctx = useContext(StagingContext);
  if (!ctx) throw new Error('useStagingContext must be inside StagingProvider');
  return ctx;
}

/** Try to parse a folder name into structured name parts */
function parseFolderToName(folderName: string): CharacterName {
  // Try to split: e.g. "kyo95-cvs-v2" → base=kyo, version=95, style=cvs, v=2
  let remaining = folderName.toLowerCase().replace(/[^a-z0-9\-_]/g, '');
  
  // Extract vN suffix
  let vNumber = 0;
  const vMatch = remaining.match(/-v(\d+)$/);
  if (vMatch) {
    vNumber = parseInt(vMatch[1]);
    remaining = remaining.slice(0, -vMatch[0].length);
  }

  // Extract style suffix (after last dash)
  let style = '';
  const parts = remaining.split('-');
  if (parts.length > 1) {
    const lastPart = parts[parts.length - 1];
    // If last part is not a number, treat as style
    if (isNaN(Number(lastPart))) {
      style = lastPart;
      parts.pop();
    }
  }
  remaining = parts.join('-');

  // Extract version numbers at the end of base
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

export function StagingProvider({ children }: { children: ReactNode }) {
  const [characters, setCharacters] = useState<StagingCharacter[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);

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

        // Build name from parentFolder-originalFolder
        const rawName = parentFolderName
          ? `${parentFolderName}-${data.folderName}`
          : data.folderName;
        const nameStructure = parseFolderToName(rawName);
        const finalName = buildFinalName(nameStructure);

        newChars.push({
          id: crypto.randomUUID(),
          originalFolderName: data.folderName,
          originalDefName: data.def?.name || data.folderName,
          originalDisplayName: data.def?.displayname || data.folderName,
          originalZipFile: file,
          life,
          power,
          attack,
          defence,
          level,
          nameStructure,
          finalName,
          displayName: data.def?.displayname || data.folderName,
          classification,
          classificationSuggested: classification,
          detectedPowers: detectedPwrs,
          problems,
          status: 'pendente',
          order: nextOrder++,
          parsedData: data,
        });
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
  }, [characters.length]);

  const updateCharacter = useCallback((id: string, updates: Partial<StagingCharacter>) => {
    setCharacters(prev => prev.map(c => c.id === id ? { ...c, ...updates } : c));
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
  }, []);

  const clearAll = useCallback(() => setCharacters([]), []);

  const getSelectDefPreview = useCallback(() => {
    return characters
      .filter(c => c.status !== 'ajustar')
      .sort((a, b) => a.order - b.order)
      .map(c => `${c.finalName}, stages/stage0.def, order=${c.order}`)
      .join('\n');
  }, [characters]);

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
      characters, isProcessing,
      addCharactersFromFiles, updateCharacter, updateCharacterName,
      setStatus, reorderCharacter, removeCharacter, clearAll,
      getSelectDefPreview, getFilteredCharacters,
      hasDuplicates, hasEmptyFields, validateBeforeApply,
    }}>
      {children}
    </StagingContext.Provider>
  );
}
