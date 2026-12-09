import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const { DEV_PORT } = loadEnv(mode, process.cwd(), 'DEV_PORT');
  const port = Number(DEV_PORT ?? 5173);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('DEV_PORT must be an integer between 1 and 65535.');
  }

  return {
    plugins: [react()],
    server: { port, strictPort: true },
  };
});
