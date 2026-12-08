import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: './' で、会社HPのどのフォルダに置いても動くようにする
export default defineConfig({ plugins: [react()], base: './' });
