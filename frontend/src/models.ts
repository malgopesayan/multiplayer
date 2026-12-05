import {SceneLoader} from "@babylonjs/core/Loading/sceneLoader";
import "@babylonjs/loaders/glTF";
import {AssetContainer} from "@babylonjs/core/assetContainer";
import {Scene} from "@babylonjs/core/scene";
import {TransformNode} from "@babylonjs/core/Meshes/transformNode";
import {AnimationGroup} from "@babylonjs/core/Animations/animationGroup";
import {Vector3} from "@babylonjs/core/Maths/math.vector";

export type Quality="low"|"medium"|"high";
export function readQuality():Quality {
 const q=localStorage.getItem("graphics-quality");return q==="low"||q==="high"?q:"medium";
}
export type ModelInstance={root:TransformNode;animations:AnimationGroup[];current:string};
export class Models {
 private cache=new Map<string,Promise<AssetContainer|null>>();
 private manifest:Promise<string[]>;
 private alive=true;
 constructor(private scene:Scene,private quality:Quality){
  this.manifest=fetch("/models/manifest.json").then(r=>r.ok?r.json():[]).then(a=>Array.isArray(a)?a:[]).catch(()=>[]);
 }
 private get(id:string){
  const variant=this.quality==="low"?"low":"medium",name=id+"-"+variant+".glb";
  if(!this.cache.has(name)){
   this.cache.set(name,this.manifest.then(async list=>{
    if(!this.alive||!list.includes(name))return null;
    try{const c=await SceneLoader.LoadAssetContainerAsync("/models/",name,this.scene);if(!this.alive){c.dispose();return null}return c}
    catch(e){console.warn("Model unavailable",name,e);return null}
   }));
  }
  return this.cache.get(name)!;
 }
 async attach(id:string,parent:TransformNode,scale=1):Promise<ModelInstance|null>{
  const container=await this.get(id);
  if(!container||!this.alive||parent.isDisposed())return null;
  try{
   const instance=container.instantiateModelsToScene(n=>parent.name+"-"+n,false,{doNotInstantiate:true});
   const root=new TransformNode(parent.name+"-model",this.scene);
   root.parent=parent;root.scaling=new Vector3(scale,scale,scale);
   instance.rootNodes.forEach(n=>{n.parent=root});
   instance.animationGroups.forEach(a=>a.stop());
   return {root,animations:instance.animationGroups,current:""};
  }catch(e){console.warn("Unable to instantiate",id,e);return null}
 }
 animate(m:ModelInstance,speed:number,emote=""){
  const desired=emote==="wave"?"wave":Math.abs(speed)>.35?"walk":"idle";
  if(m.current!==desired){
   m.animations.forEach(a=>a.stop());const clip=m.animations.find(a=>a.name.toLowerCase().includes(desired));
   if(clip){clip.start(true,desired==="walk"?Math.max(.65,Math.min(2.4,Math.abs(speed)/1.5)):1)}
   m.current=desired;
  }else if(desired==="walk"){
   const clip=m.animations.find(a=>a.name.toLowerCase().includes("walk"));if(clip)clip.speedRatio=Math.max(.65,Math.min(2.4,Math.abs(speed)/1.5));
  }
 }
 dispose(){this.alive=false}
}
