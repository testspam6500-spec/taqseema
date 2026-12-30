import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {localDb} from "./local-db.mjs";
import worker from "../dist/server/index.js";
const DB=localDb();
const pages="https://testspam6500-spec.github.io";
const endpoint="https://test.invalid/api/game";
async function preflight(origin,requested="POST"){
  return worker.fetch(new Request(endpoint,{method:"OPTIONS",headers:{
    origin,"sec-fetch-site":"cross-site","access-control-request-method":requested,
    "access-control-request-headers":"content-type"
  }}),{DB});
}
const pre=await preflight(pages);
assert.equal(pre.status,204);
assert.equal(pre.headers.get("access-control-allow-origin"),pages);
assert.equal(pre.headers.get("access-control-allow-headers"),"Content-Type");
assert.equal(pre.headers.get("access-control-allow-credentials"),null);
assert.equal((await preflight(pages,"DELETE")).status,405);
const other=pages+".invalid";
assert.equal((await preflight(other)).status,403);
for(const [origin,site,status] of [[other,"cross-site",403],["null","cross-site",403],["https://test.invalid","same-origin",400]]){
  const res=await worker.fetch(new Request(endpoint,{method:"POST",headers:{
    origin,"sec-fetch-site":site,"content-type":"application/json"
  },body:"{}"}),{DB});
  assert.equal(res.status,status);
  assert.equal(res.headers.get("access-control-allow-origin"),null);
}
const squad=randomUUID(),admin=randomUUID();
const captain={player:randomUUID(),admin},a={player:randomUUID()},b={player:randomUUID()},c={player:randomUUID()};
const draft={field:"ملعب الورد",photo:3,starts:Date.now()+86400000,zone:"Asia/Amman",capacity:10,joke:0};
async function api(user,action,payload={},code=200){
 const req=new Request(endpoint,{method:"POST",headers:{"content-type":"application/json",origin:pages,"sec-fetch-site":"cross-site"},body:JSON.stringify({squad,...user,action,...payload})});
 const response=await worker.fetch(req,{DB});
 assert.equal(response.headers.get("access-control-allow-origin"),pages);
 assert.equal(response.headers.get("cache-control"),"private, no-store");
 const data=await response.json();
 assert.equal(response.status,code,action+" "+JSON.stringify(data));
 return data;
}
const vote={round:1,answer:"yes",name:"نادر"};
await api(captain,"create",{title:"فريق الحارة",draft:{...draft,starts:1}},400);
await api(captain,"create",{title:"فريق الحارة",draft},201);
assert.equal((await api(captain,"read")).manager,true);
assert.equal((await api(c,"read",{admin:randomUUID()})).manager,false);
assert.equal((await api(c,"read",{admin})).manager,true);
assert.equal((await api(a,"read")).voters,null);
await api(a,"vote",vote);
assert.equal((await api(b,"read")).voters,null);
await api(b,"vote",{...vote,name:"نَادِر"},409);
await api(b,"vote",{...vote,name:"سمر",answer:"maybe"},400);
assert.equal((await api(b,"read")).voters,null);
await api(b,"vote",{...vote,name:"سمر",answer:"no"});
const visible=await api(a,"read");
assert.deepEqual(visible.voters,[{name:"نادر",answer:"yes"},{name:"سمر",answer:"no"}]);
assert.ok(!JSON.stringify(visible).includes(admin));
assert.ok(!JSON.stringify(visible).includes(b.player));
await api(a,"vote",{...vote,answer:"no"});
assert.deepEqual((await api(captain,"read")).counts,{yes:0,maybe:0,no:2});
await api(b,"rate",{round:1,rating:2},400);
await api(b,"score",{round:1,blue:3,white:0},403);
await api(captain,"next",{round:1,draft},409);
await api(captain,"score",{round:1,blue:-1,white:0},400);
await api(captain,"score",{round:1,blue:3,white:0});
await api(captain,"score",{round:1,blue:4,white:1},409);
await api(a,"vote",vote,409);
await api(c,"rate",{round:1,rating:4},403);
await api(a,"rate",{round:1,rating:5});
await api(b,"rate",{round:1,rating:2});
assert.equal((await api(b,"read")).average,3.5);
await api(b,"rate",{round:1,rating:3});
await api(b,"next",{round:1,draft},403);
await api(captain,"next",{round:1,draft:{...draft,field:"النجوم"}},201);
await api(captain,"next",{round:1,draft},409);
const second=await api(a,"read");
assert.equal(second.match.round,2);
assert.equal(second.match.squad,squad);
assert.equal(second.match.blue,null);
assert.equal(second.voters,null);
assert.deepEqual(second.counts,{yes:0,maybe:0,no:0});
await api(c,"vote",{...vote,round:2});
assert.equal((await api(c,"read",{round:1})).voters,null);
assert.equal((await api(a,"read",{round:1})).average,4);
assert.deepEqual((await api(a,"archive")).map(m=>m.blue),[null,3]);
console.log("Passed: two vote choices, captain recovery, roles, private per-round roster, unique names, voting edits, score lock, ratings, fixed URL, archives, stale actions.");
