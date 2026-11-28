import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { cloudflare } from '@cloudflare/vite-plugin';
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwind(), ...(mode === 'cloud' ? [cloudflare()] : [])],
  environments: { ssr: { build: { sourcemap: false } } },
  server: {
    fs: {
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem}',
        '**/.git/**',
        '**/legacy/**',
        '**/.runtime/**',
        '**/migrations/**',
        '**/.cloudflare/**',
      ],
    },
  },
}));
