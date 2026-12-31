import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const {createVst3Launcher}=require('../native-vst3-launcher.cjs');
test('no default native executable or arbitrary renderer arguments',async()=>{
 let launches=0; const host=createVst3Launcher({},()=>{launches++});
 assert.equal((await host.open()).ok,false);assert.equal(launches,0);
});
test('configured launcher uses fixed executable and argument without shell; singleton clears on exit',async()=>{
 const hostScript=new URL('./audio-route.test.mjs',import.meta.url);const {fileURLToPath}=await import('node:url');const selected=fileURLToPath(hostScript);let launches=0,child;
 const launcher=createVst3Launcher({python:process.execPath,host:selected},(exe,args,opts)=>{
  assert.equal(exe,process.execPath);assert.deepEqual(args,[selected]);assert.equal(opts.shell,false);launches++;child=new EventEmitter();queueMicrotask(()=>child.emit('spawn'));return child;
 });
 assert.equal((await launcher.open()).ok,true);assert.equal((await launcher.open()).ok,true);assert.equal(launches,1); child.emit('exit',0);assert.equal(launcher.status().running,false);
});
