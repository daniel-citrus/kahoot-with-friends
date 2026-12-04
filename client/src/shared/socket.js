import { io } from 'socket.io-client';

// Connected by each app once its listeners are in place, so the first events aren't missed.
export const socket = io({ autoConnect: false });

// Server timers arrive as "ms remaining"; turn that into a local deadline so clock skew doesn't matter.
export const withDeadline = (state) => ({ ...state, deadline: performance.now() + state.remainingMs });

// The server has a new id each time it starts. If it changes while this page is open, the
// server was restarted (maybe with new code), so reload rather than keep running an old version.
let bootId = null;
export function checkBoot(id) {
  if (bootId && id && id !== bootId) location.reload();
  bootId = id;
}

// Time left on the current phase's timer, frozen while the game is paused.
export const msLeft = (state) => (state.paused ? state.remainingMs : Math.max(0, state.deadline - performance.now()));
