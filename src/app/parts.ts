// What is on, what is being built, and what waits for what. Nothing that is off is ever built.
// Written by Instinct for this map. The option to throw away was added when it was hooked in.
export type State = "off" | "loading" | "on" | "failed";
export interface Part { id: string; /** Parts that have to be on before this one. */ needs?: readonly string[]; /** Downloads and builds. Called once, and again only after a failure. */ build(): Promise<void>; show(): void; hide(): void; /** Nothing of it is kept while it is off, so it is built every time. */ isThrownAway?: boolean }
export interface Parts {
  add(part: Part): void;
  state(id: string): State;
  /** Never rejects. On brings what it needs, off takes along what needs it. */
  set(id: string, isOn: boolean): Promise<void>;
  setAll(isOn: boolean): Promise<void>;
  /** For the demo tour: changes some parts and gives back the way to restore them. What the person changes in between stays. */
  borrow(changes: Readonly<Record<string, boolean>>): () => Promise<void>;
  /** Tells the menu that something changed. Gives back the way to stop. */
  watch(listener: () => void): () => void;
}

interface Entry { part: Part; state: State; built: boolean; shown: boolean; want: boolean; /** Counts the presses, so that only the newest one decides. */ turn: number; job?: Promise<Result> }
type Result = "done" | "failed" | "cancelled";
export function createParts(): Parts {
  const entries: Entry[] = [], listeners = new Set<() => void>(), queue: { entry: Entry; settle: (result: Result) => void }[] = [];
  let running = false, epoch = 0; // a newer setAll cancels the work of an older one
  const notify = (): void => { for (const listener of [...listeners]) listener(); };
  const find = (id: string): Entry | undefined => entries.find((e) => e.part.id === id), needsOf = (e: Entry): readonly string[] => e.part.needs ?? [];
  const pump = (): void => { // one build at a time, so a phone stays smooth
    if (running) return;
    const job = queue.shift();
    if (job === undefined) return;
    running = true;
    const { entry, settle } = job, finish = (result: Result): void => { running = false; entry.job = undefined; settle(result); pump(); };
    if (!entry.want) { finish("cancelled"); return; } // turned off while waiting: no build
    let pending: Promise<void>;
    try { pending = entry.part.build(); } catch { finish("failed"); return; } // a build that throws at once
    pending.then(() => finish("done"), () => finish("failed"));
  };
  const build = (e: Entry): Promise<Result> => {
    if (e.job !== undefined) return e.job; // one build, however often it is asked for
    if (e.built) return Promise.resolve<Result>("done");
    const job = new Promise<Result>((settle) => { queue.push({ entry: e, settle }); });
    e.job = job; pump();
    return job;
  };
  const want = (e: Entry): void => { // loading shows at once, also for what it needs
    e.want = true;
    e.turn += 1;
    if (e.state === "off" || e.state === "failed") e.state = "loading";
    for (const id of needsOf(e)) { const need = find(id); if (need !== undefined) want(need); }
  };
  const unwant = (e: Entry): void => { // what needs it goes first
    e.want = false;
    for (const other of entries) if (other.state !== "off" && needsOf(other).includes(e.part.id)) unwant(other);
    if (e.shown) { e.part.hide(); e.shown = false; }
    if (e.part.isThrownAway) e.built = false;
    e.state = "off";
  };
  const run = async (e: Entry): Promise<void> => {
    const { turn } = e, needs = needsOf(e).flatMap((id) => find(id) ?? []);
    do { // all of them, also when the first one is switched off again
      await Promise.all(needs.map(run));
      if (turn !== e.turn) return; // pressed again meanwhile: the newer press goes on from here
    } while (needs.some(({ state }) => state === "loading"));
    if (needs.some(({ state }) => state !== "on")) { e.state = e.want ? "failed" : "off"; notify(); return; } // what it needs failed: it never builds
    if (!e.want) { if (e.state !== "off") { e.state = "off"; notify(); } return; }
    if (e.built) { if (!e.shown) { e.part.show(); e.shown = true; } e.state = "on"; notify(); return; }
    const result = await build(e);
    if (turn !== e.turn) return;
    if (result === "cancelled") { if (e.want) return run(e); e.state = "off"; notify(); return; }
    if (result === "failed") { e.state = e.want ? "failed" : "off"; notify(); return; }
    e.built = e.want || !e.part.isThrownAway;
    if (!e.want) { e.state = "off"; notify(); return; } // built, but nobody wants to see it now
    if (!e.shown) { e.part.show(); e.shown = true; } e.state = "on"; notify();
  };

  const set = (id: string, isOn: boolean): Promise<void> => {
    const e = find(id);
    if (e === undefined) return Promise.resolve();
    if (isOn) { want(e); notify(); return run(e).catch(() => { if (e.want) { e.state = "failed"; notify(); } }); }
    unwant(e); notify(); return Promise.resolve();
  };
  return {
    add(part: Part): void {
      if (find(part.id) !== undefined) throw new Error(`a part called ${part.id} is already there`);
      entries.push({ part, state: "off", built: false, shown: false, want: false, turn: 0 });
    },
    state: (id: string): State => find(id)?.state ?? "off",
    set,
    async setAll(isOn: boolean): Promise<void> {
      const mine = ++epoch;
      for (const e of [...entries]) { if (mine !== epoch) return; await set(e.part.id, isOn); }
    },
    borrow(changes: Readonly<Record<string, boolean>>): () => Promise<void> {
      const before: Record<string, boolean> = {}, ids = Object.keys(changes);
      for (const id of ids) before[id] = (find(id)?.state ?? "off") !== "off";
      const applied = ids.map((id) => set(id, changes[id]));
      return async (): Promise<void> => {
        await Promise.all(applied);
        for (const id of ids) if (((find(id)?.state ?? "off") !== "off") === changes[id]) await set(id, before[id]);
      };
    },
    watch(listener: () => void): () => void {
      listeners.add(listener);
      return (): void => { listeners.delete(listener); };
    },
  };
}
