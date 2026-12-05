import {Engine} from "@babylonjs/core/Engines/engine";
import {Scene} from "@babylonjs/core/scene";
import {Vector3,Color3,Color4} from "@babylonjs/core/Maths/math";
import {ArcRotateCamera} from "@babylonjs/core/Cameras/arcRotateCamera";
import {HemisphericLight} from "@babylonjs/core/Lights/hemisphericLight";
import {DirectionalLight} from "@babylonjs/core/Lights/directionalLight";
import {MeshBuilder} from "@babylonjs/core/Meshes/meshBuilder";
import {Mesh} from "@babylonjs/core/Meshes/mesh";
import {DynamicTexture} from "@babylonjs/core/Materials/Textures/dynamicTexture";
import {TransformNode} from "@babylonjs/core/Meshes/transformNode";
import {StandardMaterial} from "@babylonjs/core/Materials/standardMaterial";
import {PBRMaterial} from "@babylonjs/core/Materials/PBR/pbrMaterial";
import {PointLight} from "@babylonjs/core/Lights/pointLight";
import {GlowLayer} from "@babylonjs/core/Layers/glowLayer";
import {ShadowGenerator} from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import {Models,ModelInstance,readQuality} from "./models";
import "@babylonjs/core/Materials/standardMaterial";
import "@babylonjs/core/Culling/ray";
import {State,PLACES} from "./types";

export class Game{
 private engine:Engine;private scene:Scene;private resize:()=>void;private camera:ArcRotateCamera;private models:Models;private input={x:0,z:0,sprint:false,driving:false};
 cameraMove(right:number,forward:number){const a=this.camera.alpha;const fx=-Math.cos(a),fz=-Math.sin(a);return {x:fx*forward+fz*right,z:fz*forward-fx*right}}
 setInput(x:number,z:number,sprint:boolean,driving:boolean){this.input={x,z,sprint,driving}}
 resetCamera(){this.camera.alpha=-Math.PI/2;this.camera.beta=1.13;this.camera.radius=8.5}
 constructor(canvas:HTMLCanvasElement,state:()=>State|null,uid:string){
  const engine=this.engine=new Engine(canvas,true,{preserveDrawingBuffer:false,stencil:false,adaptToDeviceRatio:false});
  engine.setHardwareScalingLevel(Math.max(1,window.devicePixelRatio/1.5));
  const scene=this.scene=new Scene(engine);
  const quality=readQuality();this.models=new Models(scene,quality);engine.setHardwareScalingLevel(quality==="low"?Math.max(1.5,window.devicePixelRatio):quality==="high"?Math.max(1,window.devicePixelRatio/1.8):Math.max(1,window.devicePixelRatio/1.3));
  const glow=quality==="low"?null:new GlowLayer("neon-glow",scene,{mainTextureRatio:.5,blurKernelSize:32});if(glow)glow.intensity=.35;
  scene.clearColor=new Color4(.035,.055,.12,1);
  scene.fogMode=Scene.FOGMODE_LINEAR;scene.fogStart=65;scene.fogEnd=135;scene.fogColor=new Color3(.035,.055,.12);
  const camera=this.camera=new ArcRotateCamera("follow",-Math.PI/2,1.13,8.5,new Vector3(0,1.5,0),scene);
  camera.lowerRadiusLimit=4;camera.upperRadiusLimit=18;camera.wheelDeltaPercentage=.03;camera.panningSensibility=0;camera.lowerBetaLimit=.35;camera.upperBetaLimit=1.4;camera.attachControl(canvas,true);
  camera.inputs.removeByType("ArcRotateCameraKeyboardMoveInput");
  const ambient=new HemisphericLight("moon",new Vector3(0,1,0),scene);ambient.intensity=.75;ambient.diffuse=new Color3(.62,.7,1);
  const sun=new DirectionalLight("sun",new Vector3(-.5,-1,.4),scene);sun.intensity=.45;sun.diffuse=new Color3(1,.82,.65);
  sun.position=new Vector3(20,35,-20);sun.shadowMinZ=1;sun.shadowMaxZ=120;
  const shadows=quality==="high"?new ShadowGenerator(1024,sun):null;if(shadows){shadows.usePercentageCloserFiltering=true;shadows.bias=.001;shadows.normalBias=.03;}
  const streetLights:PointLight[]=[];for(let i=0;i<3;i++){const l=new PointLight("near-lamp-"+i,new Vector3(0,5,0),scene);l.diffuse=new Color3(1,.72,.38);l.intensity=12;l.range=15;l.setEnabled(quality!=="low");streetLights.push(l)}
  const materials=new Map<string,StandardMaterial>();
  const mat=(hex:string,glow=false)=>{const key=hex+glow;let m=materials.get(key);if(!m){m=new StandardMaterial(key,scene);m.diffuseColor=Color3.FromHexString(hex);m.specularColor=Color3.Black();if(glow)m.emissiveColor=m.diffuseColor.scale(.8);materials.set(key,m)}return m};
  function box(name:string,x:number,y:number,z:number,w:number,h:number,d:number,color:string,parent?:TransformNode,glow=false){
   const m=MeshBuilder.CreateBox(name,{width:w,height:h,depth:d},scene);m.position.set(x,y,z);m.material=mat(color,glow);if(parent)m.parent=parent;else m.freezeWorldMatrix();m.receiveShadows=true;return m;
  }
  function sphere(name:string,x:number,y:number,z:number,d:number,color:string,parent?:TransformNode){
   const m=MeshBuilder.CreateSphere(name,{diameter:d,segments:8},scene);m.position.set(x,y,z);m.material=mat(color);if(parent)m.parent=parent;return m;
  }
  // Seeded, tiled original surface textures: no large texture downloads.
  let seed=81;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
  function surface(name:string,kind:"asphalt"|"paving"|"plaster",scale:number){
   const t=new DynamicTexture(name,{width:256,height:256},scene,true);
   const c=t.getContext() as unknown as CanvasRenderingContext2D;
   c.fillStyle=kind==="asphalt"?"#54565b":kind==="paving"?"#96928b":"#c4b5a0";c.fillRect(0,0,256,256);
   for(let i=0;i<9500;i++){const v=Math.floor(50+rnd()*130);c.fillStyle="rgba("+v+","+v+","+v+","+(rnd()*.17)+")";c.fillRect(rnd()*256,rnd()*256,1+rnd()*3,1+rnd()*2)}
   if(kind==="paving"){c.strokeStyle="#55585b";c.lineWidth=2;for(let i=0;i<=256;i+=32){c.beginPath();c.moveTo(i,0);c.lineTo(i,256);c.stroke();c.beginPath();c.moveTo(0,i);c.lineTo(256,i);c.stroke()}}
   if(kind==="asphalt"){c.strokeStyle="#3a3b3c";c.lineWidth=1.2;c.beginPath();c.moveTo(0,95);for(let i=0;i<=256;i+=16)c.lineTo(i,95+Math.sin(i*.06)*4);c.stroke()}
   t.update();t.uScale=scale;t.vScale=scale;
   const m=new PBRMaterial(name,scene);m.albedoTexture=t;m.metallic=.02;m.roughness=kind==="asphalt"?.82:.9;m.maxSimultaneousLights=5;return m;
  }
  const asphalt=surface("asphalt","asphalt",12),paving=surface("paving","paving",8),plaster=surface("plaster","plaster",3);
  box("ground",0,-.2,0,120,.4,120,"#293b31");
  const label=(name:string,sub:string,x:number,y:number,z:number,parent?:TransformNode)=>{
    const tex=new DynamicTexture("label-"+name,{width:512,height:128},scene,false);tex.hasAlpha=true;
    // DynamicTexture uses a browser canvas here; Babylon's portable interface omits textAlign.
    const ctx=tex.getContext() as unknown as CanvasRenderingContext2D;ctx.clearRect(0,0,512,128);ctx.fillStyle="#101a2ddd";ctx.fillRect(8,8,496,112);ctx.fillStyle="#ffd58a";ctx.font="bold 34px sans-serif";ctx.textAlign="center";ctx.fillText(name,256,51);ctx.fillStyle="#c2d6df";ctx.font="24px sans-serif";ctx.fillText(sub,256,91);tex.update();
    const m=new StandardMaterial("sign-"+name,scene);m.diffuseTexture=tex;m.opacityTexture=tex;m.emissiveColor=Color3.White();m.disableLighting=true;m.backFaceCulling=false;
    const plane=MeshBuilder.CreatePlane("label",{width:parent?2.6:6,height:parent?.65:1.5},scene);plane.material=m;plane.position.set(x,y,z);if(parent)plane.parent=parent;plane.billboardMode=Mesh.BILLBOARDMODE_ALL;plane.isPickable=false;return plane;
  };
  for(const x of [-36,0,36]){
    for(const d of [-1,1]){box("sidewalk",x+d*5,.08,0,1.5,.16,120,"#657078").material=paving;box("sidewalk",0,.09,x+d*5,120,.16,1.5,"#657078").material=paving}
  }
  for(const x of [-36,0,36]){
   box("road",x,.01,0,8,.04,120,"#303745").material=asphalt;box("road",0,.02,x,120,.04,8,"#303745").material=asphalt;
   for(const d of [-1,1]){box("edge-mark",x+d*3.6,.055,0,.08,.016,120,"#bdb8a9");box("edge-mark",0,.056,x+d*3.6,120,.016,.08,"#bdb8a9")}
   for(let z=-54;z<=54;z+=9){box("lane",x,.06,z,.13,.03,3,"#d3ac61");box("lane",z,.07,x,3,.03,.13,"#d3ac61")}
  }
  for(const [i,p] of PLACES.entries()){
   const color=["#526178","#ad6639","#425b8c","#945b81","#623f8a","#64716d","#334d47","#76644a"][i];
   const building=box("building",p.x+9,3,p.z+9,8,6,8,color);if(i%2===0)building.material=plaster;
   for(let floor=0;floor<2;floor++)for(let n=0;n<3;n++){const xx=p.x+6.4+n*2.6,yy=1.6+floor*2.4;box("frame",xx,yy,p.z+4.94,1.75,1.45,.15,"#343d47");box("glass",xx,yy,p.z+4.83,1.48,1.17,.06,floor?"#eed2a0":"#375563",undefined,!!floor);box("sill",xx,yy-.76,p.z+4.7,1.95,.16,.5,"#a8a197")}
   box("entrance",p.x+9,1.13,p.z+4.77,1.1,2.25,.12,"#29303a");
   for(let q=0;q<4;q++)box("balcony-rail",p.x+6+q*1.9,3.13,p.z+4.45,.07,.72,.07,"#8a969e");box("balcony",p.x+9,2.8,p.z+4.5,7.4,.17,.8,"#777d80");
   box("roof",p.x+9,6.2,p.z+9,8.7,.4,8.7,"#263343");
   for(let n=0;n<3;n++)box("window",p.x+6.5+n*2.5,3.8,p.z+4.95,1.5,1.5,.12,"#f8b85f",undefined,true);
   box("sign",p.x+9,5.4,p.z+4.8,6,.65,.2,i===4?"#e78fea":"#eac16f",undefined,true);label(p.name.toUpperCase(),"E • INTERACT",p.x,3.8,p.z+1);
   box("plaza",p.x,.06,p.z,9,.1,9,"#58646b");
   if(p.id!=="home"){const stall=new TransformNode("venue-props-"+p.id,scene);stall.position.set(p.x+2,0,p.z+2);const fallback=box("counter",0,.65,0,2,1.3,1,"#805c48",stall);if(p.id==="tea"){const legs=[-1,1].flatMap(a=>[-1,1].map(b=>box("canopy-post",a*1.2,1.3,b*.65,.07,2.6,.07,"#5b4336",stall)));const roof=box("awning",0,2.6,0,2.7,.12,1.7,"#ac4939",stall);void this.models.attach("stall",stall).then(m=>{if(m){fallback.setEnabled(false);legs.forEach(n=>n.setEnabled(false));roof.setEnabled(false)}})}for(const d of [-1,1]){box("bench",p.x+d*3,.35,p.z+1,1.5,.18,.7,"#9c714c");box("bench-back",p.x+d*3,.65,p.z+.72,1.5,.5,.12,"#825d42")}}
   if(p.id==="hill"){for(let j=0;j<5;j++)box("logs",p.x+Math.cos(j*1.26),.25,p.z+Math.sin(j*1.26),.6,.5,.6,"#80502c");sphere("bonfire",p.x,.8,p.z,1,"#ff8739")}
  }
  // Decorative skyline outside the authoritative playable boundary.
  for(let i=0;i<10;i++){const x=-55+i*12,z=-65;const h=8+(i*7)%15;box("skyline",x,h/2,z,9,h,7,"#273746");for(let row=1;row<h/2;row++)for(const offset of [-2.4,0,2.4])if((row+i)%3!==0)box("distant-window",x+offset,row*2,z+3.55,.8,.85,.08,"#eac587",undefined,true)}
  const backdrop=new TransformNode("apartment-backdrop",scene);backdrop.position.set(-18,0,64);void this.models.attach("apartment",backdrop,.8);
  const lampPositions:Vector3[]=[];
  for(let i=0;i<12;i++){
   const z=-54+i*10;
   for(const x of [-41,5,41]){
    box("lamp",x,2.5,z,.16,5,.16,"#596776");box("lamp-arm",x+.45,5,z,.9,.09,.09,"#6d7881");box("light",x+.8,4.9,z,.45,.18,.35,"#ffd68a",undefined,true);lampPositions.push(new Vector3(x+.8,4.7,z));
   }
  }
  for(let i=0;i<26;i++){
   const x=-54+(i*17)%108,z=-54+(i*29)%108;
   if([-36,0,36].some(a=>Math.abs(x-a)<6||Math.abs(z-a)<6))continue;
   box("trunk",x,.9,z,.35,1.8,.35,"#684a36");sphere("leaves",x,2.7,z,2.5,"#315b4c");
  }
  const self=this;const players=new Map<string,TransformNode>(),bikes=new Map<number,TransformNode>(),bots=new Map<string,TransformNode>();
  const limbs=new Map<TransformNode,TransformNode[]>();const humanModels=new Map<TransformNode,ModelInstance>();const humanFallback=new Map<TransformNode,TransformNode>();const bikeModels=new Map<TransformNode,ModelInstance>();
  function makePlayer(id:string,color:string,name="",role="",gender=""){
   const root=new TransformNode(id,scene);const body=new TransformNode(id+"-fallback",scene);body.parent=root;humanFallback.set(root,body);
   const torso=MeshBuilder.CreateSphere("torso",{diameter:1,segments:12},scene);torso.parent=body;torso.position.set(0,1.28,0);torso.scaling.set(.54,.76,.32);torso.material=mat(color);sphere("head",0,1.89,0,.39,"#ba8969",body);sphere("hair",0,2.02,-.035,.37,"#302a30",body);box("neck",0,1.67,0,.17,.18,.16,"#ba8969",body);for(const a of [-1,1])sphere("eye",a*.07,1.92,.174,.035,"#383137",body);
   const joints:TransformNode[]=[];for(const s of [-1,1]){const arm=new TransformNode("arm-joint",scene);arm.parent=body;arm.position.set(s*.43,1.65,0);box("arm",0,-.32,0,.22,.68,.22,color,arm);const leg=new TransformNode("leg-joint",scene);leg.parent=body;leg.position.set(s*.18,.98,0);box("leg",0,-.43,0,.28,.84,.3,"#33435a",leg);box("shoe",0,-.87,.1,.32,.2,.46,"#d0d5df",leg);joints.push(arm,leg)}limbs.set(root,joints);if(name)label(name,role,0,2.45,0,root);
   const modelId=(gender==="female"||["Meera","Aisha"].includes(name))?"hiker":name==="Arjun"?"mechanic":"walker";void self.models.attach(modelId,root).then(m=>{if(m){humanModels.set(root,m);body.setEnabled(false);if(shadows)m.root.getChildMeshes().forEach(mesh=>shadows.addShadowCaster(mesh));}});
   return root;
  }
  function animate(node:TransformNode,speed:number,riding=false,emote=""){const model=humanModels.get(node);const dramatic=["punch","block","slap","stumble","victory","dance","heart"].includes(emote);if(model){model.root.setEnabled(!riding&&!dramatic);humanFallback.get(node)?.setEnabled(riding||dramatic);if(!riding&&!dramatic)self.models.animate(model,speed,emote)}const l=limbs.get(node);if(!l)return;const swing=Math.sin(performance.now()*(.006+Math.abs(speed)*.001))*Math.min(.7,Math.abs(speed)*.22);for(let i=0;i<l.length;i++)l[i].rotation.x=riding?(i%2===0?-.65:-.8):(i<2?1:-1)*(i%2===0?1:-1)*swing;if(emote==="punch"||emote==="slap"){l[0].rotation.x=-1.4-Math.sin(performance.now()/85)*.4;l[2].rotation.x=-.6}if(emote==="block"){l[0].rotation.x=-1.7;l[2].rotation.x=-1.7}if(emote==="victory"||emote==="heart"){l[0].rotation.x=-2.3;l[2].rotation.x=-2.3}if(emote==="dance"){l[0].rotation.x=-1.8+Math.sin(performance.now()/150)*.6;l[2].rotation.x=-1.8-Math.sin(performance.now()/150)*.6}}
  function makeBike(id:number){
   const root=new TransformNode("bike"+id,scene);const fallback=new TransformNode("bike-detail"+id,scene);fallback.parent=root;
   for(const z of [-.77,.77]){
    const wheel=MeshBuilder.CreateCylinder("wheel",{diameter:.65,height:.18,tessellation:12},scene);wheel.parent=fallback;wheel.position.set(0,.34,z);wheel.rotation.z=Math.PI/2;wheel.material=mat("#171a22");const rim=MeshBuilder.CreateCylinder("rim",{diameter:.43,height:.195,tessellation:16},scene);rim.parent=fallback;rim.position.set(0,.34,z);rim.rotation.z=Math.PI/2;rim.material=mat("#9da6b2");
   }
   const tank=MeshBuilder.CreateSphere("fuel-tank",{diameter:1,segments:16},scene);tank.parent=fallback;tank.position.set(0,.86,.16);tank.scaling.set(.48,.4,.72);tank.material=mat(["#b54d3c","#d0b474","#406e92","#6b7679"][id%4]);box("engine",0,.54,0,.44,.34,.55,"#59606a",fallback);for(let i=0;i<5;i++)box("cooling-fin",0,.45+i*.05,0,.48,.018,.52,"#a0a6ac",fallback);box("seat",0,.96,-.32,.42,.12,.62,"#272936",fallback);box("handle",0,1.1,.65,.85,.09,.12,"#9ba4b3",fallback);sphere("headlight",0,.85,.78,.3,"#ffe7a6",fallback);box("tail",0,.89,-.83,.28,.1,.12,"#e54737",fallback,true);box("exhaust",.28,.37,-.26,.11,.12,.9,"#c1c6ca",fallback);void self.models.attach("bike",root).then(m=>{if(m){fallback.setEnabled(false);bikeModels.set(root,m);if(shadows)m.root.getChildMeshes().forEach(mesh=>shadows.addShadowCaster(mesh));}});return root;
  }
  engine.runRenderLoop(()=>{
   const s=state();if(s){
    const alive=new Set(s.players.map(p=>p.id));
    for(const [id,node] of players)if(!alive.has(id)){humanModels.get(node)?.animations.forEach(a=>a.dispose());humanModels.delete(node);humanFallback.delete(node);limbs.delete(node);node.dispose();players.delete(id)}
    for(const p of s.players){
     let node=players.get(p.id);if(!node){node=makePlayer(p.id,p.color,p.name,p.id===uid?"YOU":"FRIEND");node.position.set(p.x,0,p.z);players.set(p.id,node)}
     const local=p.id===uid;const extra=local&&p.bike===null?.055:0;const a=1-Math.exp(-Math.min(.06,engine.getDeltaTime()/1000)*(local?23:13));node.position.x+=(p.x+(p.vx||0)*extra-node.position.x)*a;node.position.z+=(p.z+(p.vz||0)*extra-node.position.z)*a;
     node.position.y+=( (p.bike!==null?.48:(p.y||0))-node.position.y)*a;node.rotation.y+=Math.atan2(Math.sin(p.yaw-node.rotation.y),Math.cos(p.yaw-node.rotation.y))*a;animate(node,p.speed||0,p.bike!==null,p.emote);
     node.rotation.z=p.emote==="stumble"?-.18:p.emote==="dance"?Math.sin(performance.now()/150)*.16:0;
     if(p.id===uid){if(quality!=="low"){const nearby=lampPositions.slice().sort((a,b)=>Vector3.DistanceSquared(a,node!.position)-Vector3.DistanceSquared(b,node!.position));streetLights.forEach((l,i)=>l.position.copyFrom(nearby[i]));}camera.target=Vector3.Lerp(camera.target,new Vector3(node.position.x,1.4+node.position.y,node.position.z),a);if(p.bike!==null&&Math.abs(p.speed||0)>2){const goal=Math.atan2(-Math.cos(p.yaw),-Math.sin(p.yaw));camera.alpha+=Math.atan2(Math.sin(goal-camera.alpha),Math.cos(goal-camera.alpha))*.025}}
    }
    const liveBots=new Set((s.bots||[]).map(b=>b.id));for(const [id,node] of bots)if(!liveBots.has(id)){humanModels.get(node)?.animations.forEach(a=>a.dispose());humanModels.delete(node);humanFallback.delete(node);limbs.delete(node);node.dispose();bots.delete(id)}
    for(const b of s.bots||[]){let node=bots.get(b.id);if(!node){node=makePlayer(b.id,b.color,b.name,b.role,b.gender);node.position.set(b.x,0,b.z);bots.set(b.id,node)}node.position.x+=(b.x-node.position.x)*.24;node.position.z+=(b.z-node.position.z)*.24;node.rotation.y+=Math.atan2(Math.sin(b.yaw-node.rotation.y),Math.cos(b.yaw-node.rotation.y))*.2;animate(node,b.speed,false,b.emote||"");node.rotation.z=b.emote==="stumble"?.18:b.emote==="dance"?Math.sin(performance.now()/150)*.13:0}
    for(const b of s.bikes){let node=bikes.get(b.id);if(!node){node=makeBike(b.id);node.position.set(b.x,0,b.z);bikes.set(b.id,node)}node.position.x+=(b.x-node.position.x)*.28;node.position.z+=(b.z-node.position.z)*.28;node.rotation.y+=Math.atan2(Math.sin(b.yaw-node.rotation.y),Math.cos(b.yaw-node.rotation.y))*.25;node.rotation.z+=((-((b.steer||0)*Math.min(1,Math.abs(b.speed||0)/6))*.28)-node.rotation.z)*.15}
    const dawn=s.clock<360?Math.max(0,(s.clock-240)/120):0;
    asphalt.roughness=s.event?.id==="rain"?.27:.82;scene.clearColor=new Color4(.035+dawn*.48,.055+dawn*.36,.12+dawn*.22,1);scene.fogColor=new Color3(.035+dawn*.48,.055+dawn*.36,.12+dawn*.22);ambient.intensity=.75+dawn*.45;sun.intensity=.45+dawn*.45;
   }
   scene.render();
  });
  this.resize=()=>engine.resize();window.addEventListener("resize",this.resize);
 }
 dispose(){window.removeEventListener("resize",this.resize);this.engine.stopRenderLoop();this.models.dispose();this.scene.dispose();this.engine.dispose()}
}
