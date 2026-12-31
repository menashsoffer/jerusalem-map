export type State = "off" | "loading" | "on" | "failed";
export interface Part { id: string; needs?: readonly string[]; build(): Promise<void>; show(): void; hide(): void }
export interface Parts { add(part: Part): void; state(id: string): State; set(id: string, isOn: boolean): Promise<void>; setAll(isOn: boolean): Promise<void>; borrow(changes: Readonly<Record<string, boolean>>): () => Promise<void>; watch(listener: () => void): () => void }
export function createParts(): Parts {
  const parts = new Map<string, Part>(), wanted = new Set<string>(), built = new Set<string>(), shown = new Set<string>(), failed = new Set<string>(), listeners = new Set<() => void>(), touched = new Map<string, number>();
  let running: Promise<void> | null = null, stamp = 0;
  const get = (id: string): Part => { const p = parts.get(id); if (!p) throw new Error(`No part ${id}`); return p; };
  const tell = (): void => { for (const l of [...listeners]) l(); };
  const needsOf = (id: string, seen = new Set<string>()): Set<string> => { for (const n of get(id).needs ?? []) if (!seen.has(n)) { seen.add(n); needsOf(n, seen); } return seen; };
  const usersOf = (id: string): string[] => [...parts.keys()].filter((o) => o !== id && needsOf(o).has(id));
  const want = (id: string, isOn: boolean): void => {
    if (isOn) for (const n of [...needsOf(id), id]) { wanted.add(n); failed.delete(n); }
    else for (const n of [id, ...usersOf(id)]) { wanted.delete(n); failed.delete(n); }
  };
  const hide = (): void => { for (const id of [...shown].reverse()) if (!wanted.has(id)) { shown.delete(id); get(id).hide(); } };
  const next = (): Part | undefined => [...parts.values()].find(({ id, needs = [] }) => wanted.has(id) && !shown.has(id) && !failed.has(id) && needs.every((n) => shown.has(n)));
  const work = async (): Promise<void> => {
    for (let part = next(); part; part = next()) {
      const { id } = part;
      try { if (!built.has(id)) { await part.build(); built.add(id); } if (wanted.has(id)) { part.show(); shown.add(id); } }
      catch { for (const n of [id, ...usersOf(id)]) if (wanted.has(n)) failed.add(n); }
      tell();
    }
  };
  const settle = (): Promise<void> => { hide(); tell(); return (running ??= Promise.resolve().then(work).finally(() => { running = null; })); };
  return {
    add: (part) => { if (parts.has(part.id)) throw new Error(`Two parts ${part.id}`); parts.set(part.id, part); },
    state: (id) => { get(id); return shown.has(id) ? "on" : failed.has(id) ? "failed" : wanted.has(id) ? "loading" : "off"; },
    set: (id, isOn) => { want(id, isOn); touched.set(id, ++stamp); return settle(); },
    setAll: (isOn) => { stamp++; for (const id of parts.keys()) { want(id, isOn); touched.set(id, stamp); } return settle(); },
    borrow: (changes) => {
      const before = new Set(wanted), at = stamp;
      for (const [id, isOn] of Object.entries(changes)) want(id, isOn);
      void settle();
      return () => { const mine = [...touched].filter(([, t]) => t > at).map(([id]) => [id, wanted.has(id)] as const); for (const id of parts.keys()) if (wanted.has(id) !== before.has(id)) { if (before.has(id)) { wanted.add(id); failed.delete(id); } else wanted.delete(id); } for (const [id, isOn] of mine) want(id, isOn); return settle(); };
    },
    watch: (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
  };
}
