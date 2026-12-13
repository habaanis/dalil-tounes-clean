// Dedicated ASA recipe switches. Legacy switches alone never authorize a release.
const recipientFlags=['ASA_RECIPIENT_PILOT_ENABLED','LINKS_HTTP_ENABLED','RECIPIENT_HTTP_ENABLED','RECIPIENT_ROUTE_VERIFIED'];
const emailFlags=['ASA_EMAIL_PILOT_ENABLED','EMAIL_INTAKE_ENABLED','EMAIL_SENDER_VERIFIED','EMAIL_FREE_QUOTA_VERIFIED'];
export function selectDalilPilotMode(flag){
 if(typeof flag!=='function')throw Error('invalid-context');
 const recipient=recipientFlags.every(name=>flag(name)===true);
 const email=recipient&&emailFlags.every(name=>flag(name)===true);
 return Object.freeze({recipient,email,proof:!recipient&&flag('RECIPIENT_ROUTE_PROOF_ENABLED')===true});
}
