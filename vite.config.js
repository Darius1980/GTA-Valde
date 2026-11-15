import { defineConfig } from 'vite';
export default defineConfig({ base: './', define: { __BUILD__: JSON.stringify(Date.now().toString(36)) }, build: { chunkSizeWarningLimit: 1500 } });
