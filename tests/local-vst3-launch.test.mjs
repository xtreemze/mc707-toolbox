import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localToolboxServer } from '../scripts/serve-vst3-local.mjs';
test('native launch endpoint is loopback-only, strictly same-origin, argument-free',async()=>{
 let launches=0; const server=localToolboxServer({launcher:{open:async()=>{launches++;return {ok:true}}}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve)); const origin=`http://127.0.0.1:${server.address().port}`;
 try {
  const post=(headers,body='{}')=>fetch(origin+'/vst3/host',{method:'POST',headers:{'Content-Type':'application/json',...headers},body});
  assert.equal((await post({'Origin':'https://example.invalid','Sec-Fetch-Site':'cross-site'})).status,403);
  assert.equal((await post({'Origin':origin,'Sec-Fetch-Site':'same-origin'},'{"host":"other"}')).status,400);
  assert.equal(launches,0);
  assert.equal((await post({'Origin':origin,'Sec-Fetch-Site':'same-origin'})).status,200);assert.equal(launches,1);
 } finally {await new Promise(resolve=>server.close(resolve));}
});
