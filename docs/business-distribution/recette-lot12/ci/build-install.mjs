// Assemble the existing validated fixture SQL in one transaction. Never a production migration.
import {readFileSync} from 'node:fs';
import {assemble} from './install-core.mjs';
const market=process.argv[2];
if(!["tn","uuid"].includes(market)||process.argv.length>4||(process.argv[3]!==undefined&&process.argv[3]!=='--fail-at-end'))throw Error('unsupported market or option');
if(process.env.DISTRIBUTION_DISPOSABLE!=='yes'||process.env.PGHOST!=='127.0.0.1'||process.env.PGDATABASE!=='distribution_auth_test_'+market)throw Error('isolated environment required');
const parts=['schema','trade','deposit','agency','outlets'].map(part=>readFileSync(new URL('../sql/'+part+'_'+market+'.sql',import.meta.url),'utf8'));
process.stdout.write(assemble(market,parts,process.argv[3]==='--fail-at-end'));
