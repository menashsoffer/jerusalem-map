import type { Step, Story } from "./stories";
import { chooserCard, stepCard } from "./tourCard";

export interface Tour {
  /** Opens the choice of departments. Only a press of its button does this. */
  start(): void;
  /** Ends the tour at any moment and restores what was chosen before it. Does nothing when no tour is open. */
  leave(): void;
  isOpen(): boolean;
  /** What the panel shows during the tour, or null. */
  card(): HTMLElement | null;
}

interface Tools {
  find(): readonly Story[];
  /** Turns the map to one step. Draws the panel too. */
  show(step: Step): void;
  /** Called once at the start. Returns the way back. */
  keep(): () => void;
  redraw(): void;
}

export function createTour(tools: Tools): Tour {
  let stories: readonly Story[] | null = null, story: Story | null = null, at = 0, restore: (() => void) | null = null;

  const focusForward = (): void => document.querySelector<HTMLElement>("#panel .tour [data-forward]")?.focus({ preventScroll: true });
  const go = (next: Story, step: number): void => {
    if (!restore) return;
    [story, at] = [next, step];
    tools.show(next.steps[step]);
    focusForward();
  };
  const choose = (): void => {
    story = null;
    tools.redraw();
    focusForward();
  };
  const leave = (): void => {
    const back = restore;
    // First closed, then restored: restoring draws the panel.
    [restore, story] = [null, null];
    back?.();
  };
  /** Leaving with the button or a key: the place from which the tour started gets the focus back. */
  const exit = (): void => {
    leave();
    document.querySelector<HTMLElement>("#panel .tour-start")?.focus({ preventScroll: true });
  };
  // Escape in the search box only clears the search.
  addEventListener("keydown", (event) => { if (event.code === "Escape" && restore && document.activeElement?.tagName !== "INPUT") exit(); });

  return {
    leave,
    isOpen: () => restore !== null,
    start: () => {
      if (restore) return;
      // Each time, because the map may have grown since.
      stories = tools.find();
      restore = tools.keep();
      choose();
    },
    card: () => {
      if (!restore) return null;
      if (!story) return chooserCard(stories ?? [], (chosen) => go(chosen, 0), exit);
      const current = story, isLast = at === current.steps.length - 1;
      return stepCard(current, at, { leave: exit, back: () => (at === 0 ? choose() : go(current, at - 1)), forward: () => (isLast ? choose() : go(current, at + 1)) });
    },
  };
}
