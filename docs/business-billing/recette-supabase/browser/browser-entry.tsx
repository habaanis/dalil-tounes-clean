// Fixture mount only; no real user data, no hosted services and no secrets in bundle.
import * as React from 'react';
import {createRoot} from 'react-dom/client';
import BusinessBillingPreview from './BusinessBillingPreview';
import {createSupabaseDraftRecipeClient} from './supabase-draft-recipe-client.mjs';
import type {Scope} from './draft-http-client.mjs';
const root=createRoot(document.getElementById('root')!);
let token:string|null=null, serial=0;
const fixture={mount(scope:Scope, locale:'fr'|'en'|'ar', bearer:string){
 token=bearer;
 const recipeClient=createSupabaseDraftRecipeClient({origin:location.origin,scope,getSession:()=>token});
 root.render(<BusinessBillingPreview key={`${scope.ownerId}:${++serial}`} brand={scope.brand} locale={locale} recipeClient={recipeClient}/>);
},clear(){token=null;root.render(null);}};
Object.assign(window,{billingFixture:fixture});
