// Original procedural score and effects. No recordings, samples or third-party songs.
import type {State} from "./types";
export type SoundSettings={enabled:boolean;music:boolean;volume:number;voice?:boolean};
export function readSound():SoundSettings{
 try{const v=JSON.parse(localStorage.getItem("night-audio")||"{}");return {enabled:v.enabled!==false,music:v.music!==false,voice:v.voice!==false,volume:typeof v.volume==="number"&&Number.isFinite(v.volume)?Math.max(0,Math.min(1,v.volume)):.55}}catch{return {enabled:true,music:true,volume:.55}}
}
const hz=(note:number)=>440*Math.pow(2,(note-69)/12);
const clamp=(n:number,a=0,b=1)=>Math.max(a,Math.min(b,n));
type Zone="lobby"|"street"|"club"|"cafe"|"forest"|"hill"|"finished";
type Bus={osc:OscillatorNode;harm:OscillatorNode;gain:GainNode;filter:BiquadFilterNode;pan:StereoPannerNode};
export class NightAudio{
 private ctx:AudioContext|null=null;
 private master:GainNode|null=null;
 private musicBus:GainNode|null=null;
 private fx:GainNode|null=null;
 private ambience:GainNode|null=null;
 private rain:GainNode|null=null;
 private wind:GainNode|null=null;
 private noiseBuffer:AudioBuffer|null=null;
 private engines:Bus[]=[];
 private loops:AudioBufferSourceNode[]=[];
 private settings=readSound();
 private zone:Zone="lobby";
 private step=0;private nextBeat=0;private nextStep=0;private nextNature=0;private nextTraffic=0;
 private lastMission=-1;private nextVenue=0;private lastEvent="";private lastComplete=0;private lastEmote="";private lastBike=false;private lastHealth=100;private airborne=false;private lastSpeed=0;
 private active=false;private trackPhase="";private lastChat="";
 async unlock(){
  try{
   if(!this.ctx){
    const c=this.ctx=new AudioContext();
    this.master=c.createGain();this.master.gain.value=0;
    const comp=c.createDynamicsCompressor();comp.threshold.value=-18;comp.knee.value=18;comp.ratio.value=5;
    this.master.connect(comp).connect(c.destination);
    this.musicBus=c.createGain();this.musicBus.gain.value=.22;this.musicBus.connect(this.master);
    this.fx=c.createGain();this.fx.gain.value=.58;this.fx.connect(this.master);
    this.ambience=c.createGain();this.ambience.gain.value=.25;this.ambience.connect(this.master);
    const b=c.createBuffer(1,c.sampleRate*2,c.sampleRate);let n=0;
    const samples=b.getChannelData(0);for(let i=0;i<samples.length;i++){n=.98*n+.02*(Math.random()*2-1);samples[i]=Math.random()*.9-.45+n*.5}this.noiseBuffer=b;
    this.rain=this.noiseLoop("highpass",1350);this.wind=this.noiseLoop("lowpass",180);
    for(let i=0;i<3;i++)this.engines.push(this.makeEngine());
    this.nextBeat=c.currentTime+.08;
   }
   if(this.ctx.state==="suspended")await this.ctx.resume();
   this.apply(this.settings);return this.ctx.state==="running";
  }catch(e){console.warn("Game audio unavailable",e);return false}
 }
 apply(s:SoundSettings){this.settings=s;const c=this.ctx;if(c&&this.master){this.master.gain.setTargetAtTime(s.enabled&&!document.hidden?s.volume:0,c.currentTime,.055);this.musicBus?.gain.setTargetAtTime(s.music?.22:0,c.currentTime,.08)}}
 private noiseLoop(kind:BiquadFilterType,freq:number){
  const c=this.ctx!,src=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();
  src.buffer=this.noiseBuffer;src.loop=true;f.type=kind;f.frequency.value=freq;g.gain.value=0;src.connect(f).connect(g).connect(this.ambience!);src.start();this.loops.push(src);return g;
 }
 private makeEngine():Bus{
  const c=this.ctx!,osc=c.createOscillator(),harm=c.createOscillator(),h=c.createGain(),filter=c.createBiquadFilter(),gain=c.createGain(),pan=c.createStereoPanner();
  osc.type="sawtooth";harm.type="triangle";osc.frequency.value=45;harm.frequency.value=90;h.gain.value=.46;filter.type="lowpass";filter.frequency.value=200;filter.Q.value=.65;gain.gain.value=0;
  osc.connect(filter);harm.connect(h).connect(filter);filter.connect(gain).connect(pan).connect(this.fx!);osc.start();harm.start();return {osc,harm,gain,filter,pan}
 }
 private tone(at:number,f:number,d:number,vol:number,type:OscillatorType="sine",to=this.fx!,end=f,attack=.012,pan=0){
  const c=this.ctx;if(!c||!to)return;
  const o=c.createOscillator(),g=c.createGain(),p=c.createStereoPanner();o.type=type;o.frequency.setValueAtTime(Math.max(18,f),at);o.frequency.exponentialRampToValueAtTime(Math.max(18,end),at+d);
  g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(Math.max(.0002,vol),at+Math.min(d*.3,attack));g.gain.exponentialRampToValueAtTime(.0001,at+d);p.pan.value=clamp(pan,-1,1);
  o.connect(g).connect(p).connect(to);o.start(at);o.stop(at+d+.015);o.onended=()=>{o.disconnect();g.disconnect();p.disconnect()}
 }
 private noise(at:number,d:number,vol:number,freq:number,kind:BiquadFilterType="bandpass",to=this.fx!,pan=0){
  const c=this.ctx;if(!c||!this.noiseBuffer||!to)return;const s=c.createBufferSource(),filter=c.createBiquadFilter(),g=c.createGain(),p=c.createStereoPanner();
  s.buffer=this.noiseBuffer;filter.type=kind;filter.frequency.value=freq;filter.Q.value=.8;g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(Math.max(.0002,vol),at+Math.min(.012,d*.2));g.gain.exponentialRampToValueAtTime(.0001,at+d);p.pan.value=clamp(pan,-1,1);s.connect(filter).connect(g).connect(p).connect(to);s.start(at,Math.random());s.stop(at+d+.02);s.onended=()=>{s.disconnect();filter.disconnect();g.disconnect();p.disconnect()}
 }
 private kick(t:number,volume=.55){this.tone(t,130,.19,volume,"sine",this.musicBus!,43,.005)}
 private score(t:number){
  // Original motifs, 16-step phrases with scene-dependent tempo and arrangement.
  const club=this.zone==="club",quiet=this.zone==="forest"||this.zone==="hill",cafe=this.zone==="cafe",final=this.zone==="finished";
  const i=this.step%16,bar=Math.floor(this.step/16)%4;
  const roots=[45,41,48,43],root=roots[bar];
  const chords=[[0,3,7,10],[0,4,7,11],[0,4,7,11],[0,3,7,10]];
  const motif=[12,-1,15,-1,19,17,-1,15,12,-1,10,-1,7,10,-1,15];
  if(i===0){for(const n of chords[bar])this.tone(t,hz(root+12+n),club?1.65:2.5,quiet?.045:.06,"sine",this.musicBus!,hz(root+12+n),.45)}
  if(club){if(i%4===0)this.kick(t,.65);if(i%4===2)this.noise(t,.07,.15,7500,"highpass",this.musicBus!);if(i===4||i===12)this.noise(t,.16,.23,1800,"bandpass",this.musicBus!);if(i%2===0)this.tone(t,hz(root+(i===14?12:0)),.16,.25,"triangle",this.musicBus!)}
  else if(!quiet&&!final){if(i===0||i===10)this.kick(t,.22);if(i===4||i===12)this.noise(t,.12,.10,1500,"bandpass",this.musicBus!);if(i%2===0)this.noise(t,.045,.04,6800,"highpass",this.musicBus!);if(i%4===0)this.tone(t,hz(root),.45,.13,"triangle",this.musicBus!)}
  if(motif[i]>=0&&(!quiet||i%4===0)){const note=hz(root+motif[i]+(cafe?12:0));this.tone(t,note,club?.18:.54,club?.115:.08,club?"triangle":"sine",this.musicBus!);if(!club)this.tone(t+.17,note,.35,.02,"sine",this.musicBus!,note,.02,.25)}
  this.step++;
 }
 cue(kind:string){
  const c=this.ctx;if(!c||c.state!=="running"||!this.settings.enabled||document.hidden)return;const t=c.currentTime+.005;
  if(kind==="click"){this.tone(t,510,.055,.055,"sine");return}
  if(kind==="message"){this.tone(t,660,.09,.07,"sine");this.tone(t+.09,880,.13,.05);return}
  if(kind==="start"){[45,52,57,60,64].forEach((n,i)=>this.tone(t+i*.09,hz(n),.5,.12,"triangle"));return}
  if(kind==="proposal-accepted"){[60,64,67,72,76,79].forEach((n,i)=>this.tone(t+i*.085,hz(n),.68,.09,"sine"));return}
  if(kind==="proposal-rejected"){this.tone(t,380,.25,.13,"triangle",this.fx!,150);return}
  if(kind==="proposal-rival"){this.tone(t,130,.42,.17,"sawtooth",this.fx!,45,.02);this.noise(t+.05,.2,.12,200,"lowpass");return}
  if(kind==="event"){this.tone(t,250,.18,.16,"triangle",this.fx!,330);this.tone(t+.2,440,.24,.12);return}
  if(kind==="success"||kind==="victory"){[60,64,67,72].forEach((n,i)=>this.tone(t+i*.10,hz(n),.42,.12,"sine"));return}
  if(kind==="horn"){this.tone(t,320,.38,.15,"triangle");this.tone(t,410,.38,.07,"sine");return}
  if(kind==="mount"){this.noise(t,.15,.13,240);this.tone(t+.08,58,.24,.12,"triangle",this.fx!,105);return}
  if(kind==="dismount"){this.noise(t,.16,.12,600);return}
  if(kind==="spar"||kind==="impact"||kind==="punch"||kind==="slap"||kind==="stumble"){this.noise(t,.14,.30,160,"lowpass");this.tone(t,100,.16,.17,"sine",this.fx!,38);return}
  if(kind==="jump"){this.noise(t,.13,.09,850);return}
  if(kind==="land"){this.noise(t,.13,.15,250,"lowpass");return}
  if(kind==="chai"||kind==="food"||kind==="drink"){this.tone(t,1300,.12,.08,"sine");this.tone(t+.06,1850,.13,.045,"sine");this.noise(t+.11,.32,.08,620);return}
  if(kind==="repair"){for(let i=0;i<3;i++)this.tone(t+i*.11,1200+i*170,.12,.09,"triangle");return}
  if(kind==="heart"){[67,71,74,79].forEach((n,i)=>this.tone(t+i*.14,hz(n),.55,.12));return}
  if(kind==="police"){this.tone(t,520,.35,.13,"triangle",this.fx!,780);this.tone(t+.35,780,.35,.13,"triangle",this.fx!,520);return}
  this.tone(t,570,.13,.07,"sine",this.fx!,720)
 }
 update(state:State|null,uid:string,connected:boolean){
  const c=this.ctx;if(!c||c.state!=="running")return;const t=c.currentTime;
  const playing=state?.phase==="playing"&&connected;
  const me=playing?state?.players.find(p=>p.id===uid):undefined;
  let zone:Zone=state?.phase==="finished"?"finished":"lobby";
  if(me){const near=(x:number,z:number,r:number)=>Math.hypot(me.x-x,me.z-z)<r;zone=near(-36,0,13)?"club":near(36,0,12)||near(0,36,10)?"cafe":near(0,-36,14)?"forest":near(36,-36,14)?"hill":"street"}
  if(zone!==this.zone){this.zone=zone;this.step=0;this.nextBeat=t+.12}
  if(this.trackPhase!==state?.phase){if(state?.phase==="playing")this.cue("start");if(state?.phase==="finished")this.cue("success");this.trackPhase=state?.phase||""}
  if(this.nextBeat<t-.3)this.nextBeat=t+.04;
  const tempo=zone==="club"?124:zone==="forest"?69:zone==="hill"||zone==="finished"?74:zone==="cafe"?86:96;
  if(this.settings.enabled&&this.settings.music&&!document.hidden){let budget=0;while(this.nextBeat<t+.14&&budget++<5){this.score(this.nextBeat);this.nextBeat+=60/tempo/4}}
  else this.nextBeat=t+.04;
  const rain=me&&state?.event?.id==="rain";this.rain?.gain.setTargetAtTime(rain?.32:0,t,.3);
  this.wind?.gain.setTargetAtTime(me?(me.bike!=null?.10+clamp(Math.abs(me.speed||0)/19)*.4:zone==="forest"||zone==="hill"?.22:.12):0,t,.2);
  const engineList:{speed:number;distance:number;pan:number;local:boolean}[]=[];
  if(me&&state){
   if(me.bike!=null)engineList.push({speed:Math.abs(me.speed||0),distance:0,pan:0,local:true});
   for(const p of state.players.filter(p=>p.id!==uid&&p.connected&&p.bike!=null).sort((a,b)=>Math.hypot(a.x-me.x,a.z-me.z)-Math.hypot(b.x-me.x,b.z-me.z)).slice(0,me.bike!=null?2:3)){
    const dx=p.x-me.x,dz=p.z-me.z,d=Math.hypot(dx,dz);if(d<28)engineList.push({speed:Math.abs(p.speed||0),distance:d,pan:clamp((dx*Math.cos(me.yaw)-dz*Math.sin(me.yaw))/Math.max(4,d),-1,1),local:false});
   }
  }
  this.engines.forEach((e,i)=>{const p=engineList[i],v=p?.speed||0;const rpm=39+v*6.8;const gear=Math.floor(v/5);const f=rpm-gear*10;e.osc.frequency.setTargetAtTime(f,t,.08);e.harm.frequency.setTargetAtTime(f*2.02,t,.08);e.filter.frequency.setTargetAtTime(145+v*31,t,.12);e.gain.gain.setTargetAtTime(p?(p.local?.10+v*.006:(.075+v*.003)*Math.max(0,1-p.distance/28)):0,t,.12);e.pan.pan.setTargetAtTime(p?.pan||0,t,.1)});
  if(!me||!state){this.active=false;this.lastMission=-1;this.lastEvent="";this.lastEmote="";this.lastChat="";return}
  if(!this.active){this.active=true;this.lastComplete=state.completed;this.lastEvent=state.event?.id||"";this.lastHealth=me.health;this.lastBike=me.bike!=null;this.lastSpeed=0;this.airborne=false;this.lastEmote="";this.nextStep=t;this.nextNature=t+2;this.nextTraffic=t+5}
  const mission=state.missionsDone||0;if(this.lastMission>=0&&mission>this.lastMission)this.cue("success");this.lastMission=mission;
  const event=state.event?.id||"";if(event&&event!==this.lastEvent){this.cue(event==="police"?"police":"event")}this.lastEvent=event;
  if(state.completed>this.lastComplete)this.cue("success");this.lastComplete=state.completed;
  if((me.bike!=null)!==this.lastBike)this.cue(me.bike!=null?"mount":"dismount");this.lastBike=me.bike!=null;
  if(me.emote&&me.emote!==this.lastEmote)this.cue(me.emote);this.lastEmote=me.emote;
  const speed=Math.abs(me.speed||0);if(me.health<this.lastHealth||(me.bike!=null&&this.lastSpeed-speed>5))this.cue("impact");this.lastHealth=me.health;this.lastSpeed=speed;
  const up=(me.y||0)>.1;if(up!==this.airborne)this.cue(up?"jump":"land");this.airborne=up;
  if(this.settings.enabled&&!document.hidden){
   if(me.bike==null&&!up&&speed>.6&&t>=this.nextStep){this.noise(t,.14,.105,zone==="forest"?440:300,"bandpass");this.tone(t,90,.09,.05,"sine",this.fx!,45);this.nextStep=t+clamp(1.3/speed,.19,.5)}
   if(t>=this.nextNature&&(zone==="forest"||zone==="hill")){const p=Math.random()*1.4-.7;for(let i=0;i<3;i++)this.tone(t+i*.09,2900+i*180,.075,.036,"sine",this.ambience!,3200+i*80,.012,p);this.nextNature=t+2+Math.random()*4}
   if(t>=this.nextVenue&&(zone==="club"||zone==="cafe"||zone==="hill")){const pan=Math.random()*1.4-.7;if(zone==="club"){for(let i=0;i<3;i++)this.noise(t+i*.09,.17,.085,1000+i*300,"bandpass",this.ambience!,pan);this.tone(t,110,.45,.045,"triangle",this.ambience!,74,.02,pan)}else if(zone==="cafe"){this.tone(t,1450,.12,.042,"sine",this.ambience!,1270,.012,pan);this.noise(t+.13,.3,.05,450,"bandpass",this.ambience!,pan)}else{this.noise(t,.23,.07,1800,"highpass",this.ambience!,pan)}this.nextVenue=t+1.5+Math.random()*3}
   if(t>=this.nextTraffic&&zone==="street"){const p=Math.random()>.5?.75:-.75;this.noise(t,1.1,.09,360,"lowpass",this.ambience!,p);this.tone(t,180,.8,.018,"triangle",this.ambience!,95,.2,p);this.nextTraffic=t+5+Math.random()*9}
  }
  const msg=state.chat[state.chat.length-1];const key=msg?state.chat.length+":"+msg.name+":"+msg.text:"";
  if(this.lastChat&&key!==this.lastChat&&msg?.name!==me.name&&msg?.name!=="City radio")this.cue("message");this.lastChat=key;
 }
 dispose(){const c=this.ctx;this.ctx=null;if(c){for(const e of this.engines){e.osc.stop();e.harm.stop()}for(const l of this.loops)l.stop();void c.close()}this.engines=[];this.loops=[]}
}
