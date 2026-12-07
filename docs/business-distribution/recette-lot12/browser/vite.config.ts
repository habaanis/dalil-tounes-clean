import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {resolve} from 'node:path';
// Test-only variant selection. Neither production source nor a private France file is copied here.
export default defineConfig({plugins:[react(),{name:'distribution-generic-eur-fixture',enforce:'pre',transform(code,id){
 if(!id.endsWith('/src/components/business-distribution/commercial-port.mjs'))return;
 const before="const variants=Object.freeze({TN:{prefix:'dalil',currency:'TND'}});";
 if(!code.includes(before))throw Error('unexpected native adapter');
 return code.replace(before,"const variants=Object.freeze({TN:{prefix:'dalil',currency:'TND'},FR:{prefix:'lienora',currency:'EUR'}});").replaceAll("market==='UUID'","market==='FR'");
}}],base:'./',publicDir:false,build:{outDir:'dist-distribution-real-browser',emptyOutDir:true,rollupOptions:{input:resolve(process.cwd(),'docs/business-distribution/recette-lot12/browser/preview.html')}}});
