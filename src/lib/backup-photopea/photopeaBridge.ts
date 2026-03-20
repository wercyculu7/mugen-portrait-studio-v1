/**
 * Photopea Bridge — comunicação via postMessage com iframe do Photopea
 * Docs: https://www.photopea.com/api/live
 *
 * Versão robusta: mutex, seleção por caminho completo, retry de abertura de PSB
 */

export interface PhotopeaBridge {
  iframe: HTMLIFrameElement;
  loadFile: (buffer: ArrayBuffer) => Promise<void>;
  runScript: (script: string, timeoutMs?: number) => Promise<string[]>;
  exportPng: () => Promise<Blob>;
  replaceSmartObject: (layerPath: string, imageBuffer: ArrayBuffer) => Promise<void>;
  setTextLayer: (layerPath: string, text: string) => Promise<void>;
  getLayerNames: () => Promise<string[]>;
}

class Mutex {
  private queue: (() => void)[] = [];
  private locked = false;

  async acquire(): Promise<() => void> {
    return new Promise<() => void>((resolve) => {
      const tryAcquire = () => {
        if (!this.locked) {
          this.locked = true;
          resolve(() => {
            this.locked = false;
            const next = this.queue.shift();
            if (next) next();
          });
        } else {
          this.queue.push(tryAcquire);
        }
      };
      tryAcquire();
    });
  }
}

function executeScript(
  iframe: HTMLIFrameElement,
  script: string,
  timeoutMs = 120000
): Promise<(string | ArrayBuffer)[]> {
  return new Promise((resolve, reject) => {
    const responses: (string | ArrayBuffer)[] = [];
    const timeout = setTimeout(() => {
      window.removeEventListener('message', handler);
      reject(new Error(`Photopea script timeout (${timeoutMs / 1000}s)`));
    }, timeoutMs);

    const handler = (e: MessageEvent) => {
      if (e.source !== iframe.contentWindow) return;

      if (e.data === 'done') {
        clearTimeout(timeout);
        window.removeEventListener('message', handler);
        resolve(responses);
      } else {
        responses.push(e.data);
      }
    };

    window.addEventListener('message', handler);
    iframe.contentWindow?.postMessage(script, '*');
  });
}

function sendFile(
  iframe: HTMLIFrameElement,
  buffer: ArrayBuffer,
  timeoutMs = 120000
): Promise<void> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      window.removeEventListener('message', handler);
      reject(new Error(`Photopea file load timeout (${timeoutMs / 1000}s)`));
    }, timeoutMs);

    const handler = (e: MessageEvent) => {
      if (e.source !== iframe.contentWindow) return;
      if (e.data === 'done') {
        clearTimeout(timeout);
        window.removeEventListener('message', handler);
        resolve();
      }
    };

    window.addEventListener('message', handler);
    iframe.contentWindow?.postMessage(buffer, '*');
  });
}

function escapeForScript(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function createPhotopeaBridge(iframe: HTMLIFrameElement): PhotopeaBridge {
  const mutex = new Mutex();

  async function safeRunScript(script: string, timeoutMs = 90000): Promise<string[]> {
    const release = await mutex.acquire();
    try {
      const results = await executeScript(iframe, script, timeoutMs);
      return results.filter((r): r is string => typeof r === 'string');
    } finally {
      release();
    }
  }

  async function safeSendFile(buffer: ArrayBuffer, timeoutMs = 120000): Promise<void> {
    const release = await mutex.acquire();
    try {
      await sendFile(iframe, buffer, timeoutMs);
    } finally {
      release();
    }
  }

  const bridge: PhotopeaBridge = {
    iframe,

    async loadFile(buffer: ArrayBuffer) {
      await safeSendFile(buffer);
    },

    runScript: safeRunScript,

    async exportPng(): Promise<Blob> {
      const release = await mutex.acquire();
      try {
        return await new Promise<Blob>((resolve, reject) => {
          const timeout = setTimeout(() => {
            window.removeEventListener('message', handler);
            reject(new Error('Export timeout (60s)'));
          }, 60000);

          const handler = (e: MessageEvent) => {
            if (e.source !== iframe.contentWindow) return;

            if (e.data instanceof ArrayBuffer) {
              clearTimeout(timeout);
              window.removeEventListener('message', handler);
              resolve(new Blob([e.data], { type: 'image/png' }));
            }
          };

          window.addEventListener('message', handler);
          iframe.contentWindow?.postMessage('app.activeDocument.saveToOE("png");', '*');
        });
      } finally {
        release();
      }
    },

    async replaceSmartObject(layerPath: string, imageBuffer: ArrayBuffer) {
      const escapedPath = escapeForScript(layerPath);

      const getDocSnapshot = async (): Promise<{ count: number; activeName: string }> => {
        const results = await executeScript(
          iframe,
          'app.echoToOE(app.documents.length + "|" + (app.activeDocument ? app.activeDocument.name : ""));',
          15000
        );
        const value = results.find((r): r is string => typeof r === 'string') ?? '0|';
        const [countRaw, ...nameParts] = value.split('|');
        const count = Number.parseInt(countRaw ?? '0', 10);
        return {
          count: Number.isFinite(count) ? count : 0,
          activeName: nameParts.join('|'),
        };
      };

      const waitForCondition = async (
        predicate: (snapshot: { count: number; activeName: string }) => boolean,
        timeoutMs: number,
        timeoutMessage: string
      ) => {
        const start = Date.now();
        while (Date.now() - start < timeoutMs) {
          const snapshot = await getDocSnapshot();
          if (predicate(snapshot)) return snapshot;
          await new Promise((resolve) => setTimeout(resolve, 800));
        }
        throw new Error(timeoutMessage);
      };

      const selectLayerByPath = async (expectedSmartObject: boolean): Promise<void> => {
        const selectResult = await executeScript(
          iframe,
          `
          var doc = app.activeDocument;
          var fullPath = "${escapedPath}";
          var parts = fullPath.split("/");

          function findByPath(layers, parts, depth) {
            for (var i = 0; i < layers.length; i++) {
              var layer = layers[i];
              if (layer.name === parts[depth]) {
                if (depth === parts.length - 1) return layer;
                if (layer.layers) {
                  var nested = findByPath(layer.layers, parts, depth + 1);
                  if (nested) return nested;
                }
              }
            }
            return null;
          }

          var target = findByPath(doc.layers, parts, 0);
          if (!target) {
            app.echoToOE("not_found");
          } else {
            doc.activeLayer = target;
            var isSO = (target.kind == LayerKind.SMARTOBJECT);
            if (${expectedSmartObject ? 'true' : 'false'} && !isSO) {
              app.echoToOE("not_smart_object");
            } else {
              app.echoToOE("selected");
            }
          }
        `,
          25000
        );

        const status = selectResult.find((r): r is string => typeof r === 'string') ?? '';
        if (status === 'not_found') {
          throw new Error(`Camada não encontrada: "${layerPath}"`);
        }
        if (status === 'not_smart_object') {
          throw new Error(`A camada "${layerPath}" não é Smart Object`);
        }
      };

      const focusDocumentByName = async (docName: string): Promise<void> => {
        const escapedDocName = escapeForScript(docName);
        const focusResult = await executeScript(
          iframe,
          `
          var found = false;
          for (var i = 0; i < app.documents.length; i++) {
            if (app.documents[i].name === "${escapedDocName}") {
              app.activeDocument = app.documents[i];
              found = true;
              break;
            }
          }
          app.echoToOE(found ? "focused" : "focus_failed");
        `,
          15000
        );

        const status = focusResult.find((r): r is string => typeof r === 'string') ?? '';
        if (status !== 'focused') {
          throw new Error('Não consegui focar o documento principal antes de abrir o Smart Object');
        }
      };

      const openSmartObjectWithRetry = async (mainSnapshot: { count: number; activeName: string }) => {
        let lastError: unknown = null;

        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            await focusDocumentByName(mainSnapshot.activeName);
            await selectLayerByPath(true);

            const openResults = await executeScript(
              iframe,
              `
              try {
                executeAction(stringIDToTypeID("placedLayerEditContents"));
                app.echoToOE("open_action_ok");
              } catch (e1) {
                try {
                  app.runMenuItem("placedLayerEditContents");
                  app.echoToOE("open_menu_ok");
                } catch (e2) {
                  app.echoToOE("open_failed:" + e2);
                }
              }
            `,
              attempt === 1 ? 90000 : 120000
            );

            const openStatus = openResults.find((r): r is string => typeof r === 'string') ?? '';
            if (openStatus.startsWith('open_failed:')) {
              throw new Error(openStatus.replace('open_failed:', '').trim() || 'Falha ao executar comando de abrir PSB');
            }

            await waitForCondition(
              (snapshot) =>
                snapshot.count > mainSnapshot.count || snapshot.activeName !== mainSnapshot.activeName,
              attempt === 1 ? 60000 : 90000,
              `Timeout ao abrir PSB da camada "${layerPath}"`
            );

            return;
          } catch (error) {
            lastError = error;
            if (attempt < 2) {
              await new Promise((resolve) => setTimeout(resolve, 1500));
            }
          }
        }

        if (lastError instanceof Error) throw lastError;
        throw new Error(`Não foi possível abrir o PSB da camada "${layerPath}"`);
      };

      const release = await mutex.acquire();
      try {
        const mainSnapshot = await getDocSnapshot();

        await openSmartObjectWithRetry(mainSnapshot);
        const soSnapshot = await getDocSnapshot();

        // Abre imagem temporária em novo documento
        await sendFile(iframe, imageBuffer, 120000);

        await waitForCondition(
          (snapshot) => snapshot.count > soSnapshot.count || snapshot.activeName !== soSnapshot.activeName,
          60000,
          'Timeout ao abrir imagem enviada no Photopea'
        );

        // Copia imagem temporária, cola no PSB, move para base e centraliza
        await executeScript(
          iframe,
          `
          var imgDoc = app.activeDocument;
          imgDoc.selection.selectAll();
          imgDoc.selection.copy();
          imgDoc.close(SaveOptions.DONOTSAVECHANGES);

          var soDoc = app.activeDocument;
          soDoc.paste();

          var pastedLayer = soDoc.activeLayer;

          // Obrigatório: manter atrás de toda a arte (base da pilha)
          if (soDoc.layers.length > 1) {
            var bottomLayer = soDoc.layers[soDoc.layers.length - 1];
            if (pastedLayer !== bottomLayer) {
              pastedLayer.move(bottomLayer, ElementPlacement.PLACEAFTER);
            }
          }

          var bounds = pastedLayer.bounds;
          var lw = bounds[2].as("px") - bounds[0].as("px");
          var lh = bounds[3].as("px") - bounds[1].as("px");
          var cw = soDoc.width.as("px");
          var ch = soDoc.height.as("px");

          if (lw > 0 && lh > 0) {
            var scale = Math.min(cw / lw, ch / lh) * 100;
            pastedLayer.resize(scale, scale, AnchorPosition.MIDDLECENTER);

            var nb = pastedLayer.bounds;
            var dx = (cw - (nb[2].as("px") - nb[0].as("px"))) / 2 - nb[0].as("px");
            var dy = (ch - (nb[3].as("px") - nb[1].as("px"))) / 2 - nb[1].as("px");
            pastedLayer.translate(new UnitValue(dx, "px"), new UnitValue(dy, "px"));
          }

          app.echoToOE("pasted_ok");
        `,
          120000
        );

        // Salva e fecha PSB
        await executeScript(
          iframe,
          `
          var soDoc = app.activeDocument;
          soDoc.save();
          soDoc.close();
          app.echoToOE("so_saved");
        `,
          60000
        );

        await waitForCondition(
          (snapshot) =>
            snapshot.count <= mainSnapshot.count && snapshot.activeName === mainSnapshot.activeName,
          60000,
          `Timeout ao fechar PSB da camada "${layerPath}"`
        );
      } finally {
        release();
      }
    },

    async setTextLayer(layerPath: string, text: string) {
      const escapedPath = escapeForScript(layerPath);
      const escapedText = escapeForScript(text);

      const result = await safeRunScript(
        `
        var doc = app.activeDocument;
        var fullPath = "${escapedPath}";
        var parts = fullPath.split("/");

        function findByPath(layers, parts, depth) {
          for (var i = 0; i < layers.length; i++) {
            var layer = layers[i];
            if (layer.name === parts[depth]) {
              if (depth === parts.length - 1) return layer;
              if (layer.layers) {
                var nested = findByPath(layer.layers, parts, depth + 1);
                if (nested) return nested;
              }
            }
          }
          return null;
        }

        var target = findByPath(doc.layers, parts, 0);
        if (!target) {
          app.echoToOE("not_found");
        } else {
          doc.activeLayer = target;
          if (doc.activeLayer.kind === LayerKind.TEXT) {
            doc.activeLayer.textItem.contents = "${escapedText}";
            app.echoToOE("text_set");
          } else {
            app.echoToOE("not_text_layer");
          }
        }
      `
      );

      if (result[0] === 'not_found') {
        throw new Error(`Camada de texto não encontrada: "${layerPath}"`);
      }
      if (result[0] === 'not_text_layer') {
        throw new Error(`A camada "${layerPath}" não é de texto`);
      }
    },

    async getLayerNames(): Promise<string[]> {
      const results = await safeRunScript(
        `
        var doc = app.activeDocument;
        var names = [];

        function collectNames(layers, prefix) {
          for (var i = 0; i < layers.length; i++) {
            var l = layers[i];
            var fullName = prefix ? prefix + "/" + l.name : l.name;
            var kind = l.layers
              ? "group"
              : (l.kind === LayerKind.TEXT
                  ? "text"
                  : (l.kind === LayerKind.SMARTOBJECT ? "smartobject" : "layer"));
            names.push(fullName + "|" + kind);
            if (l.layers) collectNames(l.layers, fullName);
          }
        }

        collectNames(doc.layers, "");
        app.echoToOE(names.join("\\n"));
      `
      );

      return results[0]?.split('\n').filter(Boolean) ?? [];
    },
  };

  return bridge;
}

export function getPhotopeaUrl(config?: { theme?: 'dark' | 'light' }): string {
  const params: Record<string, any> = {
    environment: {
      customIO: true,
      theme: config?.theme === 'light' ? 0 : 2,
    },
  };
  return `https://www.photopea.com#${encodeURIComponent(JSON.stringify(params))}`;
}
