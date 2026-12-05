// Pin documented CC0 model versions. No external asset calls during gameplay.
import {mkdir,readFile,writeFile,rename,rm} from "node:fs/promises";
import {join} from "node:path";
const dir=new URL("../public/models/",import.meta.url);
await mkdir(dir,{recursive:true});
const base="https://tevy.dev/models/";
const entries=[
 ["walker","casual-walker/v1",1,2],["hiker","hiker/v1",1,2],
 ["mechanic","road-worker/v1",1,2],["bike","sport-motorcycle/v1",1,2],
 ["stall","street-food-stall-cart/v1",0,2],["apartment","apartment-block/v2",1,2]
];
const isGLB=b=>b.length>=20&&b.toString("ascii",0,4)==="glTF"&&b.readUInt32LE(4)===2&&b.readUInt32LE(8)===b.length;
const jobs=entries.flatMap(([id,path,med,low])=>[["medium",med],["low",low]].map(([q,lod])=>({name:id+"-"+q+".glb",url:base+path+"/lod"+lod+".glb"})));
const available=[];
await Promise.all(jobs.map(async ({name,url})=>{
 const dest=new URL(name,dir),tmp=new URL(name+".tmp",dir);
 try{
  const old=await readFile(dest).catch(()=>null);
  if(old&&isGLB(old)){available.push(name);return}
  const res=await fetch(url,{signal:AbortSignal.timeout(16000)});
  if(!res.ok)throw Error("HTTP "+res.status);
  const bytes=Buffer.from(await res.arrayBuffer());
  if(bytes.length>6*1024*1024||!isGLB(bytes))throw Error("Unexpected GLB data");
  await writeFile(tmp,bytes);await rename(tmp,dest);available.push(name);
  console.log("[assets] "+name+" "+Math.round(bytes.length/1024)+" KB");
 }catch(err){await rm(tmp,{force:true});await rm(dest,{force:true});console.warn("[assets] "+name+" unavailable; using original detailed fallback:",err.message)}
}));
await writeFile(new URL("manifest.json",dir),JSON.stringify(available.sort()));
console.log("[assets] "+available.length+"/"+jobs.length+" external models ready");
