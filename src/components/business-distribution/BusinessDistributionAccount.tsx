import { useId, useState, type ReactNode } from 'react';
import { Network, Package, Search, Users, Handshake, MapPin, BarChart3, ChevronRight, ArrowLeft } from 'lucide-react';
import { copy, getLocale, hasDistributionAccess, identityKey, distributionMode, visiblePanels, type Access, type Identity, type Locale, type Panel } from './distributionAccess';

// Candidate native shell. Requires verified access supplied by the existing professional account.
// Does not create an auth session, read a database or mount a fixture. No network calls here.
export type DistributionAccountProps = {
  identity: Identity | null;
  access: Access | null;
  locale: Locale;
  renderPanel: (panel: Panel, identity: Identity) => ReactNode;
};
const icons = {catalog:Package,search:Search,retailers:Users,agents:Handshake,map:MapPin,activity:BarChart3};
export default function BusinessDistributionAccount(props: DistributionAccountProps) {
  if (!props.identity || !hasDistributionAccess(props.identity, props.access)) return null;
  return <AuthorizedDistribution key={identityKey(props.identity)+':'+distributionMode(props.access)} {...props} identity={props.identity}/>;
}
function AuthorizedDistribution({ identity, access, locale, renderPanel }: DistributionAccountProps & {identity: Identity}) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState<Panel|null>(null);
  const lang = getLocale(identity.market, locale);
  const t = copy[lang];
  const fr = identity.market === 'FR';
  const pilot=distributionMode(access)!=='network';
  const label=(p:Panel)=>pilot&&p==='activity'?t.pilotStock:t[p];
  function toggle() { if (expanded) setSelected(null); setExpanded(!expanded); }
  const body = expanded ? <div id={id} className={fr?'merchant-dashboard-body':'grid gap-2 p-3'}>
    {!selected ? <div className={fr?'merchant-submenu':'grid grid-cols-2 gap-1'} aria-label={t.title}>
      {visiblePanels(access).map(panel => { const Icon=icons[panel]; return <button key={panel} type="button" className={fr?'':'flex min-w-0 flex-col items-center justify-center gap-2 rounded-xl border border-[#e8d9bd] bg-white px-2 py-3 text-center text-xs text-[#62212a] hover:bg-[#fbf1df]'} onClick={()=>setSelected(panel)}><span aria-hidden="true"><Icon size={20}/></span><span className="min-w-0"><strong>{label(panel)}</strong></span>{fr&&<span aria-hidden="true"><ChevronRight size={17}/></span>}</button>; })}
    </div> : <div className="min-w-0" key={selected}><button type="button" className={fr?'merchant-access-action':'mb-3 rounded-xl border border-[#e8d9bd] bg-white p-2 text-sm text-[#8f2530]'} onClick={()=>setSelected(null)}><ArrowLeft size={16} aria-hidden="true" className={lang==='ar'?'inline rotate-180':'inline'}/> {t.back}</button><h2 className="my-2 text-base font-semibold">{label(selected)}</h2>{renderPanel(selected, identity)}</div>}
  </div> : <div id={id} hidden/>;
  if (fr) return <section className="merchant-dashboard-group" data-expanded={expanded} aria-label={t.title} lang={lang}>
    <button className="merchant-dashboard-group-button" type="button" aria-expanded={expanded} aria-controls={id} onClick={toggle}>
      <span className="merchant-dashboard-icon"><Network size={22} strokeWidth={1.7} aria-hidden="true"/></span>
      <span className="merchant-dashboard-label"><strong>{t.title}</strong><small>{pilot?t.pilotSummary:t.summary}</small></span>
      <span className="merchant-dashboard-action">{expanded?t.close:t.open}</span>
    </button>{body}
  </section>;
  return <section className="rounded-2xl border border-[#e8d9bd] bg-white shadow-sm" dir={lang==='ar'?'rtl':'ltr'} lang={lang} aria-label={t.title}>
    <button type="button" aria-expanded={expanded} aria-controls={id} onClick={toggle} className="flex w-full items-center gap-2 rounded-xl px-3 py-3 text-start text-sm text-[#62212a] hover:bg-[#fbf1df]">
      <Network className="h-5 w-5 shrink-0 text-[#8f2530]" aria-hidden="true"/>
      <span className="min-w-0 flex-1"><strong>{t.title}</strong><small className="block text-xs text-[#684d47]">{pilot?t.pilotSummary:t.summary}</small></span><span className="shrink-0 text-xs">{expanded?t.close:t.open}</span>
    </button>{body}
  </section>;
}
