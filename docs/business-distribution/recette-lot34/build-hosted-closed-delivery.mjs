// Lot 34 — reviewed SQL candidate for a future, explicitly approved closed installation.
// No connection, credentials, operator latch or execution in this generator.
// Never use the fixture extension or this review file as an automatic migration.
import {buildHostedRollback} from './build-hosted-rollback.mjs';
import {pathToFileURL} from 'node:url';
export function buildClosedDeliveryReview(){
 const rollback=buildHostedRollback();
 const suffix="SELECT 'CLOSED REVIEW PASSED - ROLLBACK REQUIRED' AS review_status;\nROLLBACK;\n";
 if(!rollback.endsWith(suffix)||rollback.split(suffix).length!==2||/^COMMIT;$/m.test(rollback))throw Error('unexpected verified review suffix');
 const sql=rollback.slice(0,-suffix.length)+"SELECT 'CLOSED INSTALLATION CHECKS PASSED' AS review_status;\nCOMMIT;\n";
 if((sql.match(/^BEGIN;$/gm)||[]).length!==1||(sql.match(/^COMMIT;$/gm)||[]).length!==1||/^ROLLBACK;$/m.test(sql)||!sql.includes('target or review latch missing')||sql.includes("set_config('distribution.installation_reviewed'")||/fixture_maintenance|fixture_network|distribution_auth_test_tn/.test(sql))throw Error('delivery review guard invalid');
 return sql;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(process.argv.length!==3||process.argv[2]!=='--closed-delivery-review')throw Error('review generation only; no installation command');
 process.stdout.write(buildClosedDeliveryReview());
}
