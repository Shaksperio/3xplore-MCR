/**
 * Web Worker 24/7 de pulso contínuo para o Motor Procedural 2⁶⁴.
 * Mantém a cadência autônoma mesmo quando o usuário navega em modais ou muda de foco.
 */

export type MultiverseWorkerCommand =
  | { type: 'start'; intervalMs: number }
  | { type: 'setInterval'; intervalMs: number }
  | { type: 'stop' };

export interface MultiverseWorkerPulse {
  type: 'tick';
  steps: number;
  timestamp: number;
}

let timerId: ReturnType<typeof setInterval> | null = null;
let currentIntervalMs = 1400;

function clearLoop(): void {
  if (timerId !== null) {
    clearInterval(timerId);
    timerId = null;
  }
}

function startLoop(intervalMs: number): void {
  clearLoop();
  currentIntervalMs = Math.max(400, Math.min(10000, Math.round(intervalMs)));
  timerId = setInterval(() => {
    const msg: MultiverseWorkerPulse = {
      type: 'tick',
      steps: 1,
      timestamp: Date.now(),
    };
    self.postMessage(msg);
  }, currentIntervalMs);
}

self.addEventListener('message', (event: MessageEvent<MultiverseWorkerCommand>) => {
  const cmd = event.data;
  if (!cmd || typeof cmd !== 'object') return;
  if (cmd.type === 'start') {
    startLoop(cmd.intervalMs);
  } else if (cmd.type === 'setInterval') {
    if (timerId !== null) {
      startLoop(cmd.intervalMs);
    } else {
      currentIntervalMs = Math.max(400, Math.min(10000, Math.round(cmd.intervalMs)));
    }
  } else if (cmd.type === 'stop') {
    clearLoop();
  }
});
