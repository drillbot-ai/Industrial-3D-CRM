import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Proxy de desarrollo: el front corre en 5173 y el backend en 4000.
// Así /api/* y /uploads/* se redirigen al backend evitando 404 locales.
export default defineConfig({
	plugins: [react()],
	server: {
		port: 5173,
		proxy: {
			'/api': {
				target: 'http://localhost:4000',
				changeOrigin: true,
				// Mantener el path /api tal cual hacia el backend
			},
			'/uploads': {
				target: 'http://localhost:4000',
				changeOrigin: true,
			}
		}
	}
});
