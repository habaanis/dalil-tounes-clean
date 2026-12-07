// Fixture mount only; no real user data, no hosted services and no secrets in bundle.
import * as React from 'react';
import {createRoot} from 'react-dom/client';
import BusinessBillingPreview from './BusinessBillingPreview';
import {createSupabaseDraftRecipeClient} from './supabase-draft-recipe-client.mjs';
import {createShareRecipeClient,extractRecipientToken} from './share-recipe-client.mjs';
import {QuoteRecipient} from './QuoteShareRecipe';
import type {Scope} from './draft-http-client.mjs';
const root=createRoot(document.getElementById('root')!);
let token:string|null=null, serial=0;
if(location.pathname==='/devis-recette'){
 const recipientToken=extractRecipientToken(location.hash);
 // The capability is kept only in the component, never query string, storage or referrer.
 history.replaceState(null,'',location.pathname);
 const brand=document.documentElement.dataset.brand==='tn'?'tn':'fr';
 const locale=brand==='tn'?'ar':'fr';
 root.render(<QuoteRecipient client={createShareRecipeClient({origin:location.origin,brand})} token={recipientToken} brand={brand} locale={locale}/>);
}else{
 const fixture={mount(scope:Scope, locale:'fr'|'en'|'ar', bearer:string){
  token=bearer;
  const recipeClient=createSupabaseDraftRecipeClient({origin:location.origin,scope,getSession:()=>token});
  const shareClient=createShareRecipeClient({origin:location.origin,brand:scope.brand,scope,getSession:()=>token});
  root.render(<BusinessBillingPreview key={`${scope.ownerId}:${++serial}`} brand={scope.brand} locale={locale} recipeClient={recipeClient} shareClient={shareClient}/>);
 },clear(){token=null;root.render(null);}};
 Object.assign(window,{billingFixture:fixture});
}
