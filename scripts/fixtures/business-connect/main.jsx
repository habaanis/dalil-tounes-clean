// Test-only entry. Not linked from the app and not part of its production build.
import React from 'react';
import {createRoot} from 'react-dom/client';
import {createClient} from '@supabase/supabase-js';
import BusinessConnectAccount from '../../../src/components/business-connect/BusinessConnectAccount';
import BusinessConnectPublicShare from '../../../src/components/business-connect/BusinessConnectPublicShare';
if(location.hostname!=='127.0.0.1'||import.meta.env.VITE_BC_FIXTURE!=='true'||!window.__BC_FIXTURE__)throw Error('Local fixture only');
const {brand,scopeId,ownerId,token,mode}=window.__BC_FIXTURE__;
const api='https://bc-fixture.supabase.co';
let client;
if(mode==='owner'){
  client=createClient(api,'fixture-public-key',{global:{headers:{Authorization:'Bearer '+token}},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  // Only the Auth user lookup is simulated. The signed fixture JWT and the
  // actual Supabase JS REST requests are checked by real PostgREST + RLS.
  client.auth.getUser=async()=>({data:{user:{id:ownerId,is_anonymous:false}},error:null});
}
const getClient=()=>client;
createRoot(document.getElementById('root')).render(mode==='owner'
  ? <BusinessConnectAccount brand={brand} ownerId={ownerId} scopeId={scopeId} getClient={getClient}/>
  : <BusinessConnectPublicShare brand={brand} scopeId={scopeId} palette="ivory"/>);
