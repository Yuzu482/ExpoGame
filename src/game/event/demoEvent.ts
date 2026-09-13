/** Scripted map event (exploration) — not combat */

export type EventEffect = {
  /** Delta; may be negative */
  money?: number;
  experience?: number;
  health?: number;
  addMemento?: string;
  addItem?: string;
};

export type EventChoice = {
  id: string;
  label: string;
  hint?: string;
  effect: EventEffect;
};

export type MapScriptEvent = {
  id: string;
  title: string;
  body: string;
  choices: EventChoice[];
};

/** Demo floor event for tile `v` */
export const DEMO_MAP_EVENT: MapScriptEvent = {
  id: 'demo_wayside_shrine',
  title: "Roadside Shrine",
  body: "A broken altar stands beside the path. Something stirs beneath the stone.",
  choices: [
    {
      id: 'offer',
      label: "Offer 8G",
      hint: "8G → 1 card",
      effect: { money: -8, addMemento: 'memento_iron' },
    },
    {
      id: 'touch',
      label: "Touch altar",
      hint: '+12 XP, -10 HP',
      effect: { experience: 12, health: -10 },
    },
    {
      id: 'leave',
      label: "Walk away",
      hint: "No effect",
      effect: {},
    },
  ],
};

export function getDemoMapEvent(): MapScriptEvent {
  return {
    ...DEMO_MAP_EVENT,
    choices: DEMO_MAP_EVENT.choices.map((c) => ({
      ...c,
      effect: { ...c.effect },
    })),
  };
}
