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
import "@babylonjs/core/Materials/standardMaterial";
import "@babylonjs/core/Culling/ray";
import {State,PLACES} from "./types";

export class Game{
 private engine:Engine;private scene:Scene;private resize:()=>void;private camera:ArcRotateCamera;private input={x:0,z:0,sprint:false,driving:false};
 cameraMove(right:number,forward:number){const a=this.camera.alpha;const fx=-Math.cos(a),fz=-Math.sin(a);return {x:fx*forward+fz*right,z:fz*forward-fx*right}}
 setInput(x:number,z:number,sprint:boolean,driving:boolean){this.input={x,z,sprint,driving}}
 resetCamera(){this.camera.alpha=-Math.PI/2;this.camera.beta=1.13;this.camera.radius=8.5}
 constructor(canvas:HTMLCanvasElement,state:()=>State|null,uid:string){
  const engine=this.engine=new Engine(canvas,true,{preserveDrawingBuffer:false,stencil:false,adaptToDeviceRatio:false});
  engine.setHardwareScalingLevel(Math.max(1,window.devicePixelRatio/1.5));
  const scene=this.scene=new Scene(engine);
  scene.clearColor=new Color4(.035,.055,.12,1);
  scene.fogMode=Scene.FOGMODE_LINEAR;scene.fogStart=65;scene.fogEnd=135;scene.fogColor=new Color3(.035,.055,.12);
  const camera=this.camera=new ArcRotateCamera("follow",-Math.PI/2,1.13,8.5,new Vector3(0,1.5,0),scene);
  camera.lowerRadiusLimit=4;camera.upperRadiusLimit=18;camera.wheelDeltaPercentage=.03;camera.panningSensibility=0;camera.lowerBetaLimit=.35;camera.upperBetaLimit=1.4;camera.attachControl(canvas,true);
  camera.inputs.removeByType("ArcRotateCameraKeyboardMoveInput");
  const ambient=new HemisphericLight("moon",new Vector3(0,1,0),scene);ambient.intensity=.75;ambient.diffuse=new Color3(.62,.7,1);
  const sun=new DirectionalLight("sun",new Vector3(-.5,-1,.4),scene);sun.intensity=.45;sun.diffuse=new Color3(1,.82,.65);
  const materials=new Map<string,StandardMaterial>();
  const mat=(hex:string,glow=false)=>{const key=hex+glow;let m=materials.get(key);if(!m){m=new StandardMaterial(key,scene);m.diffuseColor=Color3.FromHexString(hex);m.specularColor=Color3.Black();if(glow)m.emissiveColor=m.diffuseColor.scale(.8);materials.set(key,m)}return m};
  function box(name:string,x:number,y:number,z:number,w:number,h:number,d:number,color:string,parent?:TransformNode,glow=false){
   const m=MeshBuilder.CreateBox(name,{width:w,height:h,depth:d},scene);m.position.set(x,y,z);m.material=mat(color,glow);if(parent)m.parent=parent;else m.freezeWorldMatrix();return m;
  }
  function sphere(name:string,x:number,y:number,z:number,d:number,color:string,parent?:TransformNode){
   const m=MeshBuilder.CreateSphere(name,{diameter:d,segments:8},scene);m.position.set(x,y,z);m.material=mat(color);if(parent)m.parent=parent;return m;
  }
  box("ground",0,-.2,0,120,.4,120,"#213333");
  const label=(name:string,sub:string,x:number,y:number,z:number,parent?:TransformNode)=>{
    const tex=new DynamicTexture("label-"+name,{width:512,height:128},scene,false);tex.hasAlpha=true;
    // DynamicTexture uses a browser canvas here; Babylon's portable interface omits textAlign.
    const ctx=tex.getContext() as unknown as CanvasRenderingContext2D;ctx.clearRect(0,0,512,128);ctx.fillStyle="#101a2ddd";ctx.fillRect(8,8,496,112);ctx.fillStyle="#ffd58a";ctx.font="bold 34px sans-serif";ctx.textAlign="center";ctx.fillText(name,256,51);ctx.fillStyle="#c2d6df";ctx.font="24px sans-serif";ctx.fillText(sub,256,91);tex.update();
    const m=new StandardMaterial("sign-"+name,scene);m.diffuseTexture=tex;m.opacityTexture=tex;m.emissiveColor=Color3.White();m.disableLighting=true;m.backFaceCulling=false;
    const plane=MeshBuilder.CreatePlane("label",{width:parent?2.6:6,height:parent?.65:1.5},scene);plane.material=m;plane.position.set(x,y,z);if(parent)plane.parent=parent;plane.billboardMode=Mesh.BILLBOARDMODE_ALL;plane.isPickable=false;return plane;
  };
  for(const x of [-36,0,36]){
    for(const d of [-1,1]){box("sidewalk",x+d*5,.08,0,1.5,.16,120,"#657078");box("sidewalk",0,.09,x+d*5,120,.16,1.5,"#657078")}
  }
  for(const x of [-36,0,36]){
   box("road",x,.01,0,8,.04,120,"#303745");box("road",0,.02,x,120,.04,8,"#303745");
   for(let z=-54;z<=54;z+=9){box("lane",x,.06,z,.13,.03,3,"#d3ac61");box("lane",z,.07,x,3,.03,.13,"#d3ac61")}
  }
  for(const [i,p] of PLACES.entries()){
   const color=["#526178","#ad6639","#425b8c","#945b81","#623f8a","#64716d","#334d47","#76644a"][i];
   box("building",p.x+9,3,p.z+9,8,6,8,color);
   box("roof",p.x+9,6.2,p.z+9,8.7,.4,8.7,"#263343");
   for(let n=0;n<3;n++)box("window",p.x+6.5+n*2.5,3.8,p.z+4.95,1.5,1.5,.12,"#f8b85f",undefined,true);
   box("sign",p.x+9,5.4,p.z+4.8,6,.65,.2,i===4?"#e78fea":"#eac16f",undefined,true);label(p.name.toUpperCase(),"E • INTERACT",p.x,3.8,p.z+1);
   box("plaza",p.x,.06,p.z,9,.1,9,"#58646b");
   if(p.id!=="home"){box("counter",p.x+2,.65,p.z+2,2,1.3,1,"#805c48");for(const d of [-1,1]){box("bench",p.x+d*3,.35,p.z+1,1.5,.18,.7,"#9c714c")}}
   if(p.id==="hill"){for(let j=0;j<5;j++)box("logs",p.x+Math.cos(j*1.26),.25,p.z+Math.sin(j*1.26),.6,.5,.6,"#80502c");sphere("bonfire",p.x,.8,p.z,1,"#ff8739")}
  }
  for(let i=0;i<12;i++){
   const z=-54+i*10;
   for(const x of [-41,5,41]){
    box("lamp",x,2.5,z,.16,5,.16,"#596776");box("light",x+.4,5,z,1,.2,.5,"#ffd68a",undefined,true);
   }
  }
  for(let i=0;i<26;i++){
   const x=-54+(i*17)%108,z=-54+(i*29)%108;
   if([-36,0,36].some(a=>Math.abs(x-a)<6||Math.abs(z-a)<6))continue;
   box("trunk",x,.9,z,.35,1.8,.35,"#684a36");sphere("leaves",x,2.7,z,2.5,"#315b4c");
  }
  const players=new Map<string,TransformNode>(),bikes=new Map<number,TransformNode>(),bots=new Map<string,TransformNode>();
  const limbs=new Map<TransformNode,TransformNode[]>();
  function makePlayer(id:string,color:string,name="",role=""){
   const root=new TransformNode(id,scene);
   box("body",0,1.25,0,.65,.85,.4,color,root);sphere("head",0,1.95,0,.52,"#c38c68",root);
   box("hair",0,2.16,0,.42,.17,.42,"#302a30",root);
   const joints:TransformNode[]=[];for(const s of [-1,1]){const arm=new TransformNode("arm-joint",scene);arm.parent=root;arm.position.set(s*.43,1.65,0);box("arm",0,-.32,0,.22,.68,.22,color,arm);const leg=new TransformNode("leg-joint",scene);leg.parent=root;leg.position.set(s*.18,.98,0);box("leg",0,-.43,0,.28,.84,.3,"#33435a",leg);box("shoe",0,-.87,.1,.32,.2,.46,"#d0d5df",leg);joints.push(arm,leg)}limbs.set(root,joints);if(name)label(name,role,0,2.8,0,root);
   return root;
  }
  function animate(node:TransformNode,speed:number,riding=false){const l=limbs.get(node);if(!l)return;const swing=Math.sin(performance.now()*(.006+Math.abs(speed)*.001))*Math.min(.7,Math.abs(speed)*.22);for(let i=0;i<l.length;i++)l[i].rotation.x=riding?(i%2===0?-.65:-.8):(i<2?1:-1)*(i%2===0?1:-1)*swing}
  function makeBike(id:number){
   const root=new TransformNode("bike"+id,scene);
   for(const z of [-.77,.77]){
    const wheel=MeshBuilder.CreateCylinder("wheel",{diameter:.65,height:.18,tessellation:12},scene);wheel.parent=root;wheel.position.set(0,.34,z);wheel.rotation.z=Math.PI/2;wheel.material=mat("#171a22");
   }
   box("frame",0,.65,0,.45,.5,1.3,"#d79d42",root);box("seat",0,.96,-.15,.45,.13,.65,"#272936",root);box("handle",0,1.1,.65,.85,.09,.12,"#9ba4b3",root);box("headlight",0,.85,.78,.3,.24,.12,"#ffe7a6",root,true);return root;
  }
  engine.runRenderLoop(()=>{
   const s=state();if(s){
    const alive=new Set(s.players.map(p=>p.id));
    for(const [id,node] of players)if(!alive.has(id)){node.dispose();players.delete(id)}
    for(const p of s.players){
     let node=players.get(p.id);if(!node){node=makePlayer(p.id,p.color,p.name,p.id===uid?"YOU":"FRIEND");node.position.set(p.x,0,p.z);players.set(p.id,node)}
     const local=p.id===uid;const extra=local&&p.bike===null?.055:0;const a=1-Math.exp(-Math.min(.06,engine.getDeltaTime()/1000)*(local?23:13));node.position.x+=(p.x+(p.vx||0)*extra-node.position.x)*a;node.position.z+=(p.z+(p.vz||0)*extra-node.position.z)*a;
     node.position.y+=( (p.bike!==null?.48:(p.y||0))-node.position.y)*a;node.rotation.y+=Math.atan2(Math.sin(p.yaw-node.rotation.y),Math.cos(p.yaw-node.rotation.y))*a;animate(node,p.speed||0,p.bike!==null);
     node.rotation.z=p.emote==="dance"?Math.sin(performance.now()/150)*.16:0;
     if(p.id===uid){camera.target=Vector3.Lerp(camera.target,new Vector3(node.position.x,1.4+node.position.y,node.position.z),a);if(p.bike!==null&&Math.abs(p.speed||0)>2){const goal=Math.atan2(-Math.cos(p.yaw),-Math.sin(p.yaw));camera.alpha+=Math.atan2(Math.sin(goal-camera.alpha),Math.cos(goal-camera.alpha))*.025}}
    }
    for(const b of s.bots||[]){let node=bots.get(b.id);if(!node){node=makePlayer(b.id,b.color,b.name,b.role);node.position.set(b.x,0,b.z);bots.set(b.id,node)}node.position.x+=(b.x-node.position.x)*.24;node.position.z+=(b.z-node.position.z)*.24;node.rotation.y+=Math.atan2(Math.sin(b.yaw-node.rotation.y),Math.cos(b.yaw-node.rotation.y))*.2;animate(node,b.speed)}
    for(const b of s.bikes){let node=bikes.get(b.id);if(!node){node=makeBike(b.id);node.position.set(b.x,0,b.z);bikes.set(b.id,node)}node.position.x+=(b.x-node.position.x)*.28;node.position.z+=(b.z-node.position.z)*.28;node.rotation.y+=Math.atan2(Math.sin(b.yaw-node.rotation.y),Math.cos(b.yaw-node.rotation.y))*.25;node.rotation.z+=((-((b.steer||0)*Math.min(1,Math.abs(b.speed||0)/6))*.28)-node.rotation.z)*.15}
    const dawn=s.clock<360?Math.max(0,(s.clock-240)/120):0;
    scene.clearColor=new Color4(.035+dawn*.48,.055+dawn*.36,.12+dawn*.22,1);ambient.intensity=.75+dawn*.45;sun.intensity=.45+dawn*.45;
   }
   scene.render();
  });
  this.resize=()=>engine.resize();window.addEventListener("resize",this.resize);
 }
 dispose(){window.removeEventListener("resize",this.resize);this.engine.stopRenderLoop();this.scene.dispose();this.engine.dispose()}
}
