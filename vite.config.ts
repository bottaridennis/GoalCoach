import { defineConfig } from 'vite';

// GitHub Pages pubblica il sito in https://bottaridennis.github.io/GoalCoach/
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/GoalCoach/' : '/',
  server: { port: 3000, strictPort: true },
  preview: { port: 3000, strictPort: true },
}));
