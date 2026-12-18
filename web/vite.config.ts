// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// In sviluppo il WebSocket va al server FastAPI (default :8000, cambiabile con WS_TARGET);
// avviare il server con ALLOWED_ORIGINS=http://localhost:5173.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/ws': { target: process.env.WS_TARGET ?? 'ws://localhost:8000', ws: true },
    },
  },
})
