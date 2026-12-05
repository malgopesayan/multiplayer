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
 private engine:Engine;private scene:Scene;private resize:()=>void;private camera:ArcRotateCamera;private models:Models;private view=0;private zoom=6.8;private lastYaw=0;private orbitUntil=0;private pointerDown=false;private detachCamera:()=>void=()=>{};private input={x:0,z:0,sprint:false,driving:false};
 cameraMove(right:number,forward:number){const a=this.camera.alpha;const fx=-Math.cos(a),fz=-Math.sin(a);return {x:fx*forward+fz*right,z:fz*forward-fx*right}}
 setInput(x:number,z:number,sprint:boolean,driving:boolean){this.input={x,z,sprint,driving}}
 cameraName(){return ["Follow","Wide","Close"][this.view]}
 fps(){return this.engine.getFps()}
 cycleCamera(){this.view=(this.view+1)%3;this.resetCamera();return this.cameraName()}
 resetCamera(){this.camera.alpha=Math.atan2(-Math.cos(this.lastYaw),-Math.sin(this.lastYaw));this.camera.beta=[1.23,.95,1.35][this.view];this.zoom=[6.8,10.5,4.2][this.view];this.orbitUntil=0;this.camera.inertialAlphaOffset=0;this.camera.inertialBetaOffset=0}
 constructor(canvas:HTMLCanvasElement,state:()=>State|null,uid:string){
  const engine=this.engine=new Engine(canvas,true,{preserveDrawingBuffer:false,stencil:false,adaptToDeviceRatio:false});
  engine.setHardwareScalingLevel(Math.max(1,window.devicePixelRatio/1.5));
  const scene=this.scene=new Scene(engine);
  const quality=readQuality();this.models=new Models(scene,quality);engine.setHardwareScalingLevel(quality==="low"?Math.max(1.5,window.devicePixelRatio):quality==="high"?Math.max(1,window.devicePixelRatio/1.8):Math.max(1,window.devicePixelRatio/1.3));
  const glow=quality==="low"?null:new GlowLayer("neon-glow",scene,{mainTextureRatio:.5,blurKernelSize:32});if(glow)glow.intensity=.22;
  scene.clearColor=new Color4(.035,.055,.12,1);
  scene.fogMode=Scene.FOGMODE_LINEAR;scene.fogStart=65;scene.fogEnd=135;scene.fogColor=new Color3(.035,.055,.12);
  const camera=this.camera=new ArcRotateCamera("follow",-Math.PI/2,1.23,6.8,new Vector3(0,1.4,0),scene);
  camera.lowerRadiusLimit=1.6;camera.upperRadiusLimit=15;camera.wheelDeltaPercentage=.03;camera.panningSensibility=0;camera.lowerBetaLimit=.35;camera.upperBetaLimit=1.4;camera.attachControl(canvas,true);
  camera.inputs.removeByType("ArcRotateCameraKeyboardMoveInput");camera.inputs.removeByType("ArcRotateCameraMouseWheelInput");
  const drag=()=>{this.pointerDown=true;this.orbitUntil=performance.now()+2500};const release=()=>{this.pointerDown=false;this.orbitUntil=performance.now()+2500};const wheel=(e:WheelEvent)=>{e.preventDefault();this.zoom=Math.max(2.6,Math.min(13,this.zoom+Math.sign(e.deltaY)*.65))};canvas.addEventListener("pointerdown",drag);window.addEventListener("pointerup",release);window.addEventListener("pointercancel",release);canvas.addEventListener("wheel",wheel,{passive:false});this.detachCamera=()=>{canvas.removeEventListener("pointerdown",drag);window.removeEventListener("pointerup",release);window.removeEventListener("pointercancel",release);canvas.removeEventListener("wheel",wheel)};
  const ambient=new HemisphericLight("moon",new Vector3(0,1,0),scene);ambient.intensity=.75;ambient.diffuse=new Color3(.62,.7,1);
  const sun=new DirectionalLight("sun",new Vector3(-.5,-1,.4),scene);sun.intensity=.45;sun.diffuse=new Color3(1,.82,.65);
  sun.position=new Vector3(20,35,-20);sun.shadowMinZ=1;sun.shadowMaxZ=120;
  const shadows=quality==="high"?new ShadowGenerator(1024,sun):null;if(shadows){shadows.usePercentageCloserFiltering=true;shadows.bias=.001;shadows.normalBias=.03;}
  const streetLights:PointLight[]=[];for(let i=0;i<2;i++){const l=new PointLight("near-lamp-"+i,new Vector3(0,5,0),scene);l.diffuse=new Color3(1,.72,.38);l.intensity=2.7;l.range=15;l.setEnabled(quality!=="low");streetLights.push(l)}
  const venueLight=new PointLight("venue-light",new Vector3(0,4,0),scene);venueLight.range=17;venueLight.intensity=0;venueLight.setEnabled(quality!=="low");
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
  // Static furniture with no network simulation, beside the road.
  for(const v of PLACES.filter(v=>["tea","cafe","club","home"].includes(v.id))){for(const side of [-1,1]){const xx=v.x+side*6.2,zz=v.z-2.2;const t=new TransformNode("outdoor-table",scene);t.position.set(xx,0,zz);box("table-top",0,.78,0,1.15,.12,.8,"#756353",t);for(const x of [-.43,.43])for(const z of [-.26,.26])box("table-leg",x,.37,z,.08,.74,.08,"#424b52",t);for(const d of [-1,1]){box("chair",0,.43,d*.78,.5,.12,.48,"#79695b",t);box("chair-back",0,.72,d*1,.5,.5,.08,"#79695b",t);for(const x of [-.18,.18])box("chair-leg",x,.2,d*.78,.06,.4,.06,"#424b52",t)}for(let j=0;j<2;j++)box("cup",j*.27-.15,.9,0,.12,.16,.12,"#d8c7a0",t);box("bin",xx,.45,zz-1.9,.44,.9,.45,"#556762");}}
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
  // Local ambience: simple shared geometry and proximity-gated animation; no server traffic.
  const crowds:{root:TransformNode;x:number;z:number;people:{node:TransformNode;yaw:number;style:number;phase:number}[]}[]=[];
  const crowdColors=["#b97d63","#8272b0","#5e869d","#d4b16e","#759883","#b5758f"];
  for(const venue of [{x:-36,z:0,n:quality==="low"?6:16},{x:0,z:36,n:quality==="low"?3:7},{x:36,z:0,n:quality==="low"?3:7},{x:36,z:-36,n:quality==="low"?2:4}]){
   const root=new TransformNode("crowd-zone",scene);root.position.set(venue.x,0,venue.z);const people:{node:TransformNode;yaw:number;style:number;phase:number}[]=[];
   for(let i=0;i<venue.n;i++){const node=new TransformNode("ambient-person",scene);node.parent=root;const pair=Math.floor(i/2),angle=pair*2.399,rad=2.9+(pair%3)*1.25;node.position.set(Math.cos(angle)*rad+(i%2)*.78,0,Math.sin(angle)*rad);const yaw=i%2?Math.PI/2:-Math.PI/2;node.rotation.y=yaw;const body=sphere("ambient-torso",0,1.19,0,1,crowdColors[i%6],node);body.scaling.set(.45,.72,.3);sphere("ambient-head",0,1.8,0,.36,"#b48769",node);for(const side of [-1,1]){box("ambient-leg",side*.12,.47,0,.18,.88,.22,"#33404b",node);box("ambient-arm",side*.28,1.2,.06,.12,.62,.14,crowdColors[i%6],node)}const style=venue.x===-36?(pair%3===0?0:pair%3===1?1:2):pair%2?1:2;if(style===2&&i%2===0)node.scaling.y=.78;people.push({node,yaw,style,phase:i*.71});}
   root.setEnabled(false);crowds.push({...venue,root,people});
  }
  const floor=new TransformNode("dj-stage",scene);floor.position.set(-36,0,0);box("dance-floor",0,.105,0,12,.09,10,"#28243d",floor);box("dj-booth",0,.7,4,3,1.4,1,"#332947",floor);for(const d of [-1,1]){box("speaker",d*3.5,1,4,.75,2,.7,"#242329",floor);box("speaker-neon",d*3.5,1.1,3.62,.5,.7,.04,"#b47bee",floor,true)}
  const tiles:Mesh[]=[];for(let i=0;i<12;i++)tiles.push(box("dance-tile",(i%4-1.5)*1.45,.16,(Math.floor(i/4)-1)*1.45,1.3,.025,1.3,["#a746ba","#407ebb","#c28255"][i%3],floor,true));
  const pools:Mesh[]=[];const poolTex=new DynamicTexture("light-pool",{width:128,height:128},scene,false);const pc=poolTex.getContext() as unknown as CanvasRenderingContext2D;const gradient=pc.createRadialGradient(64,64,0,64,64,64);gradient.addColorStop(0,"rgba(255,216,140,.42)");gradient.addColorStop(1,"rgba(255,216,140,0)");pc.fillStyle=gradient;pc.fillRect(0,0,128,128);poolTex.hasAlpha=true;poolTex.update();const poolMat=new StandardMaterial("baked-light-pool",scene);poolMat.diffuseTexture=poolTex;poolMat.opacityTexture=poolTex;poolMat.emissiveColor=Color3.White();poolMat.disableLighting=true;poolMat.alpha=.65;for(const v of PLACES){const g=MeshBuilder.CreateGround("venue-pool",{width:15,height:15},scene);g.position.set(v.x,.185,v.z);g.material=poolMat;g.isPickable=false;g.freezeWorldMatrix();pools.push(g)}
  const self=this;const players=new Map<string,TransformNode>(),bikes=new Map<number,TransformNode>(),bots=new Map<string,TransformNode>();
  const limbs=new Map<TransformNode,TransformNode[]>();const humanModels=new Map<TransformNode,ModelInstance>();const humanFallback=new Map<TransformNode,TransformNode>();const bikeModels=new Map<TransformNode,ModelInstance>();
  function makePlayer(id:string,color:string,name="",role="",gender=""){
   const root=new TransformNode(id,scene);const body=new TransformNode(id+"-fallback",scene);body.parent=root;humanFallback.set(root,body);
   const torso=MeshBuilder.CreateSphere("torso",{diameter:1,segments:12},scene);torso.parent=body;torso.position.set(0,1.28,0);torso.scaling.set(.54,.76,.32);torso.material=mat(color);sphere("head",0,1.89,0,.39,"#ba8969",body);sphere("hair",0,2.02,-.035,.37,"#302a30",body);box("neck",0,1.67,0,.17,.18,.16,"#ba8969",body);for(const a of [-1,1])sphere("eye",a*.07,1.92,.174,.035,"#383137",body);
   const joints:TransformNode[]=[];for(const s of [-1,1]){const arm=new TransformNode("arm-joint",scene);arm.parent=body;arm.position.set(s*.43,1.65,0);box("arm",0,-.32,0,.22,.68,.22,color,arm);const leg=new TransformNode("leg-joint",scene);leg.parent=body;leg.position.set(s*.18,.98,0);box("leg",0,-.43,0,.28,.84,.3,"#33435a",leg);box("shoe",0,-.87,.1,.32,.2,.46,"#d0d5df",leg);joints.push(arm,leg)}limbs.set(root,joints);if(name)label(name,role,0,2.45,0,root).scaling.set(.68,.68,.68);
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
  let lastLocal=0,lastPerf=0,slowFrames=0;let localZone="";let lastEncounter="";let lastCompanion="";let cinematicUntil=0;
  const cameraDistance=(desired:number)=>{const dir=new Vector3(Math.cos(camera.alpha)*Math.sin(camera.beta),Math.cos(camera.beta),Math.sin(camera.alpha)*Math.sin(camera.beta));for(let d=1.65;d<desired;d+=.3){const pos=camera.target.add(dir.scale(d));if(pos.y<6.5&&PLACES.some(p=>Math.abs(pos.x-p.x-9)<4.45&&Math.abs(pos.z-p.z-9)<4.45))return Math.max(1.6,d-.4)}return desired};
  engine.runRenderLoop(()=>{
   const s=state();if(s){
    const alive=new Set(s.players.map(p=>p.id));
    for(const [id,node] of players)if(!alive.has(id)){humanModels.get(node)?.animations.forEach(a=>a.dispose());humanModels.delete(node);humanFallback.delete(node);limbs.delete(node);node.dispose();players.delete(id)}
    for(const p of s.players){
     let node=players.get(p.id);if(!node){node=makePlayer(p.id,p.color,p.name,p.id===uid?"YOU":"FRIEND");node.position.set(p.x,0,p.z);players.set(p.id,node)}
     const local=p.id===uid;const extra=local&&p.bike===null?.055:0;const a=1-Math.exp(-Math.min(.06,engine.getDeltaTime()/1000)*(local?23:13));node.position.x+=(p.x+(p.vx||0)*extra-node.position.x)*a;node.position.z+=(p.z+(p.vz||0)*extra-node.position.z)*a;
     node.position.y+=( (p.bike!==null?.48:(p.y||0))-node.position.y)*a;node.rotation.y+=Math.atan2(Math.sin(p.yaw-node.rotation.y),Math.cos(p.yaw-node.rotation.y))*a;animate(node,p.speed||0,p.bike!==null,p.emote);
     node.rotation.z=p.emote==="stumble"?-.18:p.emote==="dance"?Math.sin(performance.now()/150)*.16:0;
     if(p.id===uid){
      const now=performance.now();this.lastYaw=p.yaw;const dt=Math.min(.07,engine.getDeltaTime()/1000);
      const follow=1-Math.exp(-dt*9);const opponent=p.encounter?s.bots?.find(b=>b.id===p.encounter?.opponent):undefined;const companion=p.companion?s.bots?.find(b=>b.id===p.companion):undefined;const encounterId=p.encounter?.opponent||"";if(encounterId!==lastEncounter){lastEncounter=encounterId;if(opponent&&!this.pointerDown){const angle=Math.atan2(opponent.x-p.x,opponent.z-p.z);camera.alpha=Math.atan2(-Math.cos(angle),-Math.sin(angle))+.9;camera.beta=1.13}}if((p.companion||"")!==lastCompanion){lastCompanion=p.companion||"";if(companion)cinematicUntil=now+1700}const target=new Vector3(node.position.x,1.35+node.position.y,node.position.z);const focus=opponent||((now<cinematicUntil&&!this.pointerDown)?companion:undefined);if(focus&&Math.hypot(focus.x-p.x,focus.z-p.z)<7){target.x=target.x*.58+focus.x*.42;target.z=target.z*.58+focus.z*.42}camera.target=Vector3.Lerp(camera.target,target,follow);
      if(!this.pointerDown&&now>this.orbitUntil&&p.bike!==null&&Math.abs(p.speed||0)>1.5){const goal=Math.atan2(-Math.cos(p.yaw),-Math.sin(p.yaw));camera.alpha+=Math.atan2(Math.sin(goal-camera.alpha),Math.cos(goal-camera.alpha))*(1-Math.exp(-dt*2.6))}
      const targetRadius=cameraDistance(opponent?Math.max(6.8,Math.min(9,this.zoom)):now<cinematicUntil&&!this.pointerDown?Math.min(this.zoom,5.1):this.zoom+(p.bike!==null?1.3:0));camera.radius+=(targetRadius-camera.radius)*(targetRadius<camera.radius?.35:follow);
      if(now-lastLocal>180){
       lastLocal=now;const nearest=PLACES.reduce((best,v)=>Math.hypot(v.x-p.x,v.z-p.z)<Math.hypot(best.x-p.x,best.z-p.z)?v:best,PLACES[0]);const near=Math.hypot(nearest.x-p.x,nearest.z-p.z)<18;localZone=near?nearest.id:"";
       if(quality!=="low"){const lamps=lampPositions.slice().sort((a,b)=>Vector3.DistanceSquared(a,node!.position)-Vector3.DistanceSquared(b,node!.position));streetLights.forEach((l,i)=>l.position.copyFrom(lamps[i]));venueLight.position.set(nearest.x,4,nearest.z);venueLight.diffuse=localZone==="club"?new Color3(.65,.25,1):localZone==="forest"?new Color3(.4,.65,1):new Color3(1,.68,.39);venueLight.intensity=near?3.4:0;}
       pools.forEach((g,i)=>g.setEnabled(Math.hypot(PLACES[i].x-p.x,PLACES[i].z-p.z)<25));
       crowds.forEach(g=>g.root.setEnabled(Math.hypot(g.x-p.x,g.z-p.z)<(quality==="low"?16:24)));
      }
      if(now-lastPerf>3000){lastPerf=now;if(quality!=="high"){if(engine.getFps()<27)slowFrames++;else slowFrames=0;if(slowFrames>=2){engine.setHardwareScalingLevel(Math.min(2.5,engine.getHardwareScalingLevel()+.15));slowFrames=0}}}
     }
    }
    const liveBots=new Set((s.bots||[]).map(b=>b.id));for(const [id,node] of bots)if(!liveBots.has(id)){humanModels.get(node)?.animations.forEach(a=>a.dispose());humanModels.delete(node);humanFallback.delete(node);limbs.delete(node);node.dispose();bots.delete(id)}
    for(const b of s.bots||[]){let node=bots.get(b.id);if(!node){node=makePlayer(b.id,b.color,b.name,b.role,b.gender);node.position.set(b.x,0,b.z);bots.set(b.id,node)}node.position.x+=(b.x-node.position.x)*.24;node.position.z+=(b.z-node.position.z)*.24;node.rotation.y+=Math.atan2(Math.sin(b.yaw-node.rotation.y),Math.cos(b.yaw-node.rotation.y))*.2;animate(node,b.speed,false,b.emote||"");node.rotation.z=b.emote==="stumble"?.18:b.emote==="dance"?Math.sin(performance.now()/150)*.13:0}
    for(const b of s.bikes){let node=bikes.get(b.id);if(!node){node=makeBike(b.id);node.position.set(b.x,0,b.z);bikes.set(b.id,node)}node.position.x+=(b.x-node.position.x)*.28;node.position.z+=(b.z-node.position.z)*.28;node.rotation.y+=Math.atan2(Math.sin(b.yaw-node.rotation.y),Math.cos(b.yaw-node.rotation.y))*.25;node.rotation.z+=((-((b.steer||0)*Math.min(1,Math.abs(b.speed||0)/6))*.28)-node.rotation.z)*.15}
    if(quality!=="low"){const t=performance.now()/1000;for(const g of crowds)if(g.root.isEnabled())for(const person of g.people){const phase=t*3.1+person.phase;person.node.rotation.y=person.yaw+(person.style===0?Math.sin(phase)*.38:Math.sin(phase*.5)*.09);person.node.position.y=person.style===0?Math.abs(Math.sin(phase))*.10:person.style===2?-.07+Math.sin(phase*.4)*.025:0;person.node.rotation.z=person.style===0?Math.sin(phase)*.10:person.style===2?.06:0}if(localZone==="club"){const beat=Math.floor(t*2)%tiles.length;tiles.forEach((tile,i)=>tile.scaling.y=i===beat?1.35:1);}}
    const dawn=s.clock<360?Math.max(0,(s.clock-240)/120):0;
    asphalt.roughness=s.event?.id==="rain"?.27:.82;scene.clearColor=new Color4(.035+dawn*.48,.055+dawn*.36,.12+dawn*.22,1);scene.fogColor=new Color3(.035+dawn*.48,.055+dawn*.36,.12+dawn*.22);ambient.intensity=.75+dawn*.45;sun.intensity=.45+dawn*.45;
   }
   scene.render();
  });
  this.resize=()=>engine.resize();window.addEventListener("resize",this.resize);
 }
 dispose(){window.removeEventListener("resize",this.resize);this.engine.stopRenderLoop();this.detachCamera();this.models.dispose();this.scene.dispose();this.engine.dispose()}
}
