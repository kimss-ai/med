// src/core/worldFlow.machine.ts
//
// Pure behavior. MUST NOT import pixi.js or gsap.
// XState v5 machine: assembling -> walkingToFork -> atFork -> walkingToNight -> complete
import { setup, assign } from 'xstate';

export type WorldFlowEvent =
  | { type: 'ALL_PARTS_ASSEMBLED' }
  | { type: 'ARRIVED_AT_FORK' }
  | { type: 'PEEK_PATH'; pathId: string }
  | { type: 'COMMIT_PATH'; pathId: string }
  | { type: 'ARRIVED_NIGHT' };

export interface WorldFlowContext {
  selectedPathId: string | null;
  lastPeekedPathId: string | null;
}

export const worldFlowMachine = setup({
  types: {
    context: {} as WorldFlowContext,
    events: {} as WorldFlowEvent,
  },
}).createMachine({
  id: 'worldFlow',
  initial: 'assembling',
  context: {
    selectedPathId: null,
    lastPeekedPathId: null,
  },
  states: {
    assembling: {
      on: {
        ALL_PARTS_ASSEMBLED: { target: 'walkingToFork' },
      },
    },
    walkingToFork: {
      on: {
        ARRIVED_AT_FORK: { target: 'atFork' },
      },
    },
    atFork: {
      on: {
        PEEK_PATH: {
          actions: assign({
            lastPeekedPathId: ({ event }) => event.pathId,
          }),
        },
        COMMIT_PATH: {
          target: 'walkingToNight',
          actions: assign({
            selectedPathId: ({ event }) => event.pathId,
          }),
        },
      },
    },
    walkingToNight: {
      on: {
        ARRIVED_NIGHT: { target: 'complete' },
      },
    },
    complete: {
      type: 'final',
    },
  },
});
