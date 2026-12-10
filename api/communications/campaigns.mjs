import {createCommunicationsSiteProxy} from '../../docs/business-communications/recette-autorisations/server/hostedCommunicationsTransport.mjs';
export default {fetch:createCommunicationsSiteProxy({brand:'Dalil Tounes',enabled:process.env.DALIL_COMMUNICATIONS_PROXY_ENABLED==='true'})};
