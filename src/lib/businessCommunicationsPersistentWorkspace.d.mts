import type {createCommunicationsPersistence} from './businessCommunicationsPersistence.mjs';
import type {Workspace,Command} from './businessCommunicationsWorkspace.mjs';
import type {CommunicationsContact,CommunicationsBrand} from './businessCommunicationsContacts.mjs';
export type PersistenceStore=ReturnType<typeof createCommunicationsPersistence>;
export type PersistenceSnapshot=Awaited<ReturnType<PersistenceStore['load']>>;
export function restoredWorkspace(scope:string,snapshot:PersistenceSnapshot):Workspace;
export function persistWorkspaceCommand(input:{store:PersistenceStore;snapshot:PersistenceSnapshot;scope:string;contacts:CommunicationsContact[];brand:CommunicationsBrand;instant:string;command:Command}):Promise<void>;
export function confirmPersistedCommand(input:{previous:PersistenceSnapshot;fresh:PersistenceSnapshot;scope:string;contacts:CommunicationsContact[];brand:CommunicationsBrand;instant:string;command:Command}):void;
