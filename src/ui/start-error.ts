// What the player sees when Kerf cannot start: where it failed, the likely cause, and the fix.
// Without it the opening title would stay on "Sculta is building the factory" for ever.
import { element } from './dom.ts';

interface StartProblem {
  cause: string;
  fix: string;
}

function problemFor(message: string): StartProblem {
  if (/webgl|context/i.test(message)) {
    return {
      cause: 'This browser could not start 3D graphics (WebGL).',
      fix: 'Turn on hardware acceleration in the browser’s settings, or open Kerf in another browser.',
    };
  }
  if (/sculta|wasm|worker/i.test(message)) {
    return {
      cause: 'Sculta, the engine that cuts every part, did not load.',
      fix: 'Check the connection, then reload.',
    };
  }
  return { cause: 'Something failed while the factory was being built.', fix: 'Reload to try again.' };
}

/** Replaces the opening title with the problem and a "Reload" button. */
export function showStartError(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  const problem = problemFor(message);
  const reload = element('button', { type: 'button', class: 'primary' }, 'Reload');
  reload.addEventListener('click', () => location.reload());
  const panel = element(
    'div',
    { class: 'intro start-error', role: 'alert' },
    element('h1', {}, 'KERF'),
    element('h2', {}, 'Kerf could not start'),
    element('p', { class: 'start-error-text' }, `${problem.cause} ${problem.fix}`),
    reload,
    element('p', { class: 'intro-status' }, message.slice(0, 200)),
  );
  for (const opening of document.querySelectorAll('.intro')) opening.remove();
  document.body.append(panel);
  reload.focus();
}
