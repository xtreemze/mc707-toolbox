import { test } from 'node:test';
import assert from 'node:assert/strict';
globalThis.window = {};
globalThis.localStorage = { getItem: () => null, setItem() {} };
const { AUD, AUDREC, rtSet, capOpen, capCloseAll } = await import('../src/services/audio-capture.js');
function setup(returnedId) {
  AUD.route = undefined; AUD.stemDev = 'mix-id'; AUD.mode = 'mc707';
  rtSet('mix', {dev:'mix-id',pair:0}); rtSet('t0',{dev:'track-id',pair:0});
  let requests=[], stops=0;
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia:async ({audio})=>{
    requests.push(audio); const track={label:'TRACK1 (MC-707)',getSettings:()=>({deviceId:returnedId,channelCount:2}),stop:()=>stops++};return {getAudioTracks:()=>[track],getTracks:()=>[track]};
  }}}}); return {requests, stopped:()=>stops};
}
test('separate Roland endpoints must request the exact device and stereo without probing wider channels',async()=>{
  const x=setup('track-id'); try{ const c=await capOpen('d:track-id');assert.equal(c.ch,2);assert.equal(x.requests.length,1); assert.deepEqual(x.requests[0].deviceId,{exact:'track-id'});assert.deepEqual(x.requests[0].channelCount,{exact:2}); }finally{capCloseAll()}
});
test('unexpected returned endpoint is closed and rejected rather than metered',async()=>{
  const x=setup('mix-id');try{await assert.rejects(capOpen('d:track-id'),/input.*match/i);assert.equal(x.stopped(),1);assert.equal(AUDREC.caps['d:track-id'],undefined)}finally{capCloseAll()}
});

test('identical or cross-fed signals cannot pass routing isolation', async()=>{
 const {routeSignalIsolated}=await import('../src/services/audio-capture.js');
 assert.equal(routeSignalIsolated(0.1,[0.1,0.09]),false);
 assert.equal(routeSignalIsolated(0.1,[0.02,0.01]),true);
 assert.equal(routeSignalIsolated(0.0001,[0,0]),false);
});
