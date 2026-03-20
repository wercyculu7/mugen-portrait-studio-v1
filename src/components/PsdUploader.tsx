import { useState, useRef, useCallback, useEffect } from 'react';
import { FileUp, Trash2, CheckCircle, Loader2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import { parsePsdFile, type PsdInfo } from '@/lib/psdParser';

interface PsdFile {
  name: string;
  size: number;
  path: string;
  group: string;
}

const GROUPS = [
  { id: '9000', label: 'Grupo 9000', description: 'Portrait grande (select screen)' },
  { id: '9001', label: 'Grupo 9001', description: 'Portrait pequeno (VS screen)' },
  { id: '9002', label: 'Grupo 9002', description: 'Portrait vitória (win screen)' },
];

const LOCAL_UPLOADS_KEY = 'mugen_psd_uploads_v1';

interface PsdUploaderProps {
  onPsdParsed?: (group: string, info: PsdInfo) => void;
}

export function PsdUploader({ onPsdParsed }: PsdUploaderProps) {
  const [uploads, setUploads] = useState<Record<string, PsdFile | null>>({
    '9000': null,
    '9001': null,
    '9002': null,
  });
  const [uploading, setUploading] = useState<string | null>(null);
  const [parsing, setParsing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [activeGroup, setActiveGroup] = useState<string | null>(null);
  const autoLoadedGroupsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;

    const loadSavedTemplates = async () => {
      // 1) Restore from browser cache first (instant)
      try {
        const raw = localStorage.getItem(LOCAL_UPLOADS_KEY);
        if (raw && !cancelled) {
          const parsed = JSON.parse(raw) as Record<string, PsdFile | null>;
          setUploads(prev => ({ ...prev, ...parsed }));
        }
      } catch {
        // ignore cache parse failures
      }

      // 2) Refresh from cloud storage (source of truth)
      try {
        const results = await Promise.all(
          GROUPS.map(async group => {
            const folder = `templates/group-${group.id}`;
            const { data, error: listError } = await supabase.storage
              .from('psd-templates')
              .list(folder, { limit: 100, sortBy: { column: 'name', order: 'desc' } });

            if (listError || !data || data.length === 0) {
              return [group.id, null] as const;
            }

            const newest = [...data].sort((a, b) => b.name.localeCompare(a.name))[0];
            const cleanName = newest.name.replace(/^\d+-/, '');

            return [
              group.id,
              {
                name: cleanName,
                size: newest.metadata?.size ?? 0,
                path: `${folder}/${newest.name}`,
                group: group.id,
              } satisfies PsdFile,
            ] as const;
          })
        );

        if (cancelled) return;

        const cloudUploads = Object.fromEntries(
          results.filter(([, value]) => value !== null)
        ) as Record<string, PsdFile>;

        if (Object.keys(cloudUploads).length > 0) {
          setUploads(prev => ({ ...prev, ...cloudUploads }));
        }
      } catch {
        // ignore cloud list failures to avoid noisy UX
      }
    };

    void loadSavedTemplates();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    localStorage.setItem(LOCAL_UPLOADS_KEY, JSON.stringify(uploads));
  }, [uploads]);

  const handleUpload = useCallback(async (file: File, group: string) => {
    setUploading(group);
    setError(null);

    try {
      const ext = file.name.split('.').pop()?.toLowerCase();
      if (ext !== 'psd') {
        setError('Apenas arquivos .PSD são aceitos');
        setUploading(null);
        return;
      }

      const path = `templates/group-${group}/${Date.now()}-${file.name}`;

      const { error: uploadError } = await supabase.storage
        .from('psd-templates')
        .upload(path, file, { upsert: true });

      if (uploadError) throw uploadError;

      setUploads(prev => ({
        ...prev,
        [group]: { name: file.name, size: file.size, path, group },
      }));

      setUploading(null);

      // Parse PSD layers
      setParsing(group);
      try {
        const psdInfo = await parsePsdFile(file);
        onPsdParsed?.(group, psdInfo);
      } catch (parseErr: any) {
        console.error('Erro ao parsear PSD:', parseErr);
        setError('Upload OK, mas erro ao ler camadas: ' + parseErr.message);
      } finally {
        setParsing(null);
      }
    } catch (err: any) {
      setError(err.message || 'Erro ao fazer upload');
      setUploading(null);
    }
  }, [onPsdParsed]);

  const handleLoadSavedFile = useCallback(async (group: string, file: PsdFile) => {
    setParsing(group);
    setError(null);

    try {
      const { data, error: downloadError } = await supabase.storage
        .from('psd-templates')
        .download(file.path);

      if (downloadError) throw downloadError;

      const fileForParser = new File([data], file.name, {
        type: 'image/vnd.adobe.photoshop',
      });

      const psdInfo = await parsePsdFile(fileForParser);
      onPsdParsed?.(group, psdInfo);
    } catch (err: any) {
      console.error('Erro ao abrir PSD salvo:', err);
      setError(err.message || 'Erro ao abrir template salvo');
    } finally {
      setParsing(null);
    }
  }, [onPsdParsed]);

  useEffect(() => {
    if (uploading || parsing) return;

    const firstAvailableGroup = GROUPS.find(group => uploads[group.id])?.id;
    if (!firstAvailableGroup) return;

    const savedFile = uploads[firstAvailableGroup];
    if (!savedFile) return;

    if (autoLoadedGroupsRef.current.has(firstAvailableGroup)) return;

    autoLoadedGroupsRef.current.add(firstAvailableGroup);
    void handleLoadSavedFile(firstAvailableGroup, savedFile);
  }, [uploads, uploading, parsing, handleLoadSavedFile]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && activeGroup) {
      void handleUpload(file, activeGroup);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDrop = (e: React.DragEvent, group: string) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) void handleUpload(file, group);
  };

  const handleRemove = async (group: string) => {
    const file = uploads[group];
    if (!file) return;

    await supabase.storage.from('psd-templates').remove([file.path]);
    setUploads(prev => ({ ...prev, [group]: null }));
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept=".psd"
        className="hidden"
        onChange={handleFileSelect}
      />

      {error && (
        <div className="flex items-center gap-2 text-sm text-destructive bg-destructive/10 rounded-lg p-3">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          {error}
        </div>
      )}

      {GROUPS.map(group => {
        const file = uploads[group.id];
        const isUploading = uploading === group.id;
        const isParsing = parsing === group.id;

        return (
          <div
            key={group.id}
            onDragOver={e => e.preventDefault()}
            onDrop={e => handleDrop(e, group.id)}
            className={cn(
              'rounded-lg border-2 border-dashed p-4 transition-all duration-200',
              file
                ? 'border-primary/30 bg-primary/5'
                : 'border-border hover:border-primary/50 cursor-pointer'
            )}
            onClick={() => {
              if (isUploading || isParsing) return;

              if (!file) {
                setActiveGroup(group.id);
                fileInputRef.current?.click();
                return;
              }

              void handleLoadSavedFile(group.id, file);
            }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                {isUploading || isParsing ? (
                  <Loader2 className="w-5 h-5 text-primary animate-spin" />
                ) : file ? (
                  <CheckCircle className="w-5 h-5 text-primary" />
                ) : (
                  <FileUp className="w-5 h-5 text-muted-foreground" />
                )}
                <div>
                  <p className="text-sm font-medium text-foreground">
                    {group.label}
                  </p>
                  {isParsing ? (
                    <p className="text-xs text-primary">
                      Abrindo PSD salvo e lendo camadas...
                    </p>
                  ) : file ? (
                    <p className="text-xs text-muted-foreground">
                      {file.name} · {formatSize(file.size)}
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      {group.description} — clique ou arraste .PSD
                    </p>
                  )}
                </div>
              </div>

              {file && !isParsing && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground hover:text-destructive"
                  onClick={e => {
                    e.stopPropagation();
                    void handleRemove(group.id);
                  }}
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              )}
            </div>
          </div>
        );
      })}

      <p className="text-xs text-muted-foreground text-center">
        Arquivos .PSD até 100MB · Seus templates ficam salvos na nuvem e no navegador
      </p>
    </div>
  );
}
