import { defineConfig  } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({ 
  base: "/gramhealth-ai/",
  plugins: [react()], server: { port: 5173 } })
