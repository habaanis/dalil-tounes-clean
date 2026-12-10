import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {resolve} from 'node:path';
export default defineConfig({plugins:[react()],define:{'import.meta.env.VITE_BUSINESS_DISTRIBUTION_REFERRAL_PILOT':JSON.stringify('true'),'import.meta.env.VITE_BUSINESS_DISTRIBUTION_PRIVATE_OUTLET_PILOT':JSON.stringify('true'),'import.meta.env.VITE_BUSINESS_DISTRIBUTION_AGENCY_PILOT':JSON.stringify('false')},base:'./',publicDir:false,build:{outDir:'dist-distribution-tn-lot33-preview',emptyOutDir:true,rollupOptions:{input:resolve(process.cwd(),'docs/business-distribution/recette-lot33/preview-referral-map.html')}}});
