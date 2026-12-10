export type Market = 'FR' | 'TN';
export type Locale = 'fr' | 'en' | 'ar';
export type Panel = 'catalog' | 'search' | 'retailers' | 'agents' | 'map' | 'activity';
export type Identity = Readonly<{ market: Market; ownerId: string; scopeId: string }>;
export type ReleaseMode = 'catalog-stock' | 'network';
export type Access = Readonly<{ status: 'checking' | 'denied' | 'allowed'; market: Market; ownerId: string; scopeId: string; enabled: boolean; releaseMode?: ReleaseMode }>;
// Presentation gate only. Never substitutes for server authorization of every request.
export function hasDistributionAccess(identity: Identity | null, access: Access | null): boolean {
  return Boolean(identity && access && ['FR', 'TN'].includes(identity.market) &&
    identity.ownerId.trim() && identity.scopeId.trim() && access.status === 'allowed' &&
    access.enabled === true && access.market === identity.market &&
    access.ownerId === identity.ownerId && access.scopeId === identity.scopeId);
}
export function identityKey(identity: Identity): string {
  return JSON.stringify([identity.market, identity.ownerId, identity.scopeId]);
}
export const panels: readonly Panel[] = ['catalog','search','retailers','agents','map','activity'];
// Older or malformed responses must not grant network features.
export function distributionMode(access: {releaseMode?: unknown} | null): ReleaseMode {return access?.releaseMode==='network'?'network':'catalog-stock';}
export function visiblePanels(access: Access | null): readonly Panel[] {return distributionMode(access)==='network'?panels:['catalog','activity'];}
export const copy = {
  fr: { title: 'Mon réseau de distribution', summary: 'Catalogue B2B, revendeurs et points de vente', pilotSummary:'Catalogue professionnel et stock B2B — pilote privé', pilotStock:'Mon stock B2B', open: 'Agrandir +', close: 'Réduire −', back: 'Retour aux rubriques', catalog: 'Mon catalogue professionnel', search: 'Rechercher des revendeurs', retailers: 'Mes revendeurs', agents: 'Trouver un commercial', map: 'Mes points de vente', activity: 'Mon activité' },
  en: { title: 'My distribution network', summary: 'B2B catalogue, retailers and points of sale', pilotSummary:'Professional catalogue and B2B stock — private pilot', pilotStock:'My B2B stock', open: 'Expand +', close: 'Collapse −', back: 'Back to sections', catalog: 'My professional catalogue', search: 'Find retailers', retailers: 'My retailers', agents: 'Find a sales agent', map: 'My points of sale', activity: 'My activity' },
  ar: { title: 'شبكة التوزيع الخاصة بي', summary: 'كتالوج مهني، موزّعون ونقاط بيع', pilotSummary:'الكتالوج المهني والمخزون — تجربة خاصة', pilotStock:'مخزوني المهني', open: 'توسيع +', close: 'طيّ −', back: 'العودة إلى الأقسام', catalog: 'كتالوجي المهني', search: 'البحث عن موزّعين', retailers: 'موزّعيّ', agents: 'البحث عن وكيل تجاري', map: 'نقاط البيع الخاصة بي', activity: 'نشاطي' },
} as const;
export function getLocale(market: Market, requested: Locale): Locale {
  return market === 'FR' && requested === 'en' ? 'en' : market === 'TN' && requested === 'ar' ? 'ar' : 'fr';
}
