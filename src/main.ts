import { startApp } from './app.ts';
import { showStartError } from './ui/start-error.ts';

startApp().catch((error) => {
  document.body.dataset.error = String(error);
  console.error(error);
  showStartError(error);
});
