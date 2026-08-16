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
  title: '路边残祠',
  body: '风里有人低语。你可以留下供品、伸手去摸石台，或者当作什么都没看见。',
  choices: [
    {
      id: 'offer',
      label: '留下供品',
      hint: '-8G，换一张忆念体',
      effect: { money: -8, addMemento: 'memento_iron' },
    },
    {
      id: 'touch',
      label: '触碰石台',
      hint: '+12 XP，-10 HP',
      effect: { experience: 12, health: -10 },
    },
    {
      id: 'leave',
      label: '转身离开',
      hint: '无事发生',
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
