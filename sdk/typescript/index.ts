/** Typed adapter for the sandboxed Greenroom web view. A Wasm command owns privileged operations. */
export interface Theme {
  readonly dark: boolean;
  readonly vars: Readonly<Record<string, string>>;
}
export interface ViewHost {
  readonly theme: Theme | null;
  onThemeChange(listener: (theme: Theme) => void): void;
  postMessage(text: string): void;
  onMessage(listener: (text: string) => void): void;
  openFile(): Promise<{ name: string; data: Uint8Array } | null>;
  saveFile(options: { name: string; data: string | Uint8Array | Blob }): Promise<string | null>;
}

export function connect<Incoming, Outgoing>(
  decode: (message: unknown) => Incoming,
  host: ViewHost = (window as Window & { openidea?: ViewHost }).openidea!,
) {
  if (!host) throw new Error("Open this view in Greenroom IDE");
  const listeners = new Set<(event: Incoming) => void>();
  host.onMessage((text) => {
    let event: Incoming;
    try {
      event = decode(JSON.parse(text));
    } catch {
      return;
    }
    for (const listener of listeners) listener(event);
  });
  return {
    host,
    send(message: Outgoing) {
      const text = JSON.stringify(message);
      if (text === undefined) throw new TypeError("Expected a JSON message");
      host.postMessage(text);
    },
    subscribe(listener: (event: Incoming) => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
