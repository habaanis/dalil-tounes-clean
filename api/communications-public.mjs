import {createVercelPublicCommunicationsProxy} from '../docs/business-communications/recette-autorisations/server/hostedCommunicationsVercel.mjs';
export default {fetch:createVercelPublicCommunicationsProxy({enabled:process.env.DALIL_COMMUNICATIONS_PROXY_ENABLED==='true',routeDiagnostics:true})};
