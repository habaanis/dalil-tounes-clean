import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {resolve} from 'node:path';
export default defineConfig({plugins:[react()],base:'./',publicDir:false,build:{outDir:'dist-distribution-native-preview',emptyOutDir:true,rollupOptions:{input:resolve(process.cwd(),'docs/business-distribution/recette-lot16/preview.html')}}});
