import { startApp } from './app.ts';

startApp().catch((error) => {
  document.body.dataset.error = String(error);
  console.error(error);
});
