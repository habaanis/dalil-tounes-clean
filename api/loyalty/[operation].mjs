import {createNodeAdapter} from '../../server/loyalty/node-adapter.mjs';
export default async function handler(req,res){
 const response=await createNodeAdapter()(req);
 res.statusCode=response.status;
 for(const [key,value] of response.headers)res.setHeader(key,value);
 res.end(await response.text());
}
