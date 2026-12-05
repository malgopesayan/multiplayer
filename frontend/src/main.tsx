import React,{useEffect,useRef,useState} from "react";
import {createRoot} from "react-dom/client";
import {API,getToken} from "./firebase";
import {Game} from "./world";
import {Quality,readQuality} from "./models";
import {NightAudio,readSound,SoundSettings} from "./audio";
import {PLACES,State} from "./types";
import "./style.css";

function App(){
 const [name,setName]=useState(sessionStorage.getItem("name")||"");
 const [code,setCode]=useState(new URLSearchParams(location.search).get("room")||sessionStorage.getItem("room")||"");
 const [adult,setAdult]=useState(false),[mode,setMode]=useState("night");
 const [quality,setQuality]=useState<Quality>(readQuality);
 const [sound,setSound]=useState<SoundSettings>(readSound),[soundOpen,setSoundOpen]=useState(false);
 const audio=useRef<NightAudio|null>(null);
 function unlockSound(){if(!audio.current)audio.current=new NightAudio();void audio.current.unlock()}
 function changeSound(next:SoundSettings){setSound(next);localStorage.setItem("night-audio",JSON.stringify(next));if(!audio.current)audio.current=new NightAudio();audio.current.apply(next);if(next.enabled)void audio.current.unlock()}
 const soundButton=<button type="button" className="sound-toggle" aria-label="Audio settings" aria-expanded={soundOpen} onClick={()=>{unlockSound();setSoundOpen(v=>!v)}}>{sound.enabled?"♫ Sound":"Sound off"}</button>;
 const [state,setState]=useState<State|null>(null),[uid,setUid]=useState("");
 const [notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[online,setOnline]=useState(false);
 const [chat,setChat]=useState(""),[menu,setMenu]=useState(false);
 const ws=useRef<WebSocket|null>(null), latest=useRef<State|null>(null), canvas=useRef<HTMLCanvasElement>(null), keys=useRef(new Set<string>());
 const send=(data:object)=>{if(ws.current?.readyState===WebSocket.OPEN){ws.current.send(JSON.stringify(data));if("type" in data&&data.type!=="move"&&data.type!=="chat")audio.current?.cue("click")}};
 async function connect(kind:"create"|"join"){
  unlockSound();audio.current?.cue("click");
  if(!name.trim()){setNotice("Enter your nickname.");return}
  setBusy(true);setNotice("");
  try{
   const token=await getToken(name.trim(),kind==="join");
   const socket=new WebSocket(API.replace(/^http/,"ws")+"/ws");ws.current=socket;
   socket.onopen=()=>{setOnline(true);socket.send(JSON.stringify({type:"auth",token,name:name.trim()}))};
   socket.onmessage=(e)=>{
    const m=JSON.parse(e.data);
    if(m.type==="auth_ok"){setUid(m.uid);socket.send(JSON.stringify({type:kind,code,adult,mode}))}
    else if(m.type==="joined"){setCode(m.code);sessionStorage.setItem("room",m.code);sessionStorage.setItem("name",name);setBusy(false)}
    else if(m.type==="state"){latest.current=m;setState(m)}
    else if(m.type==="notice"||m.type==="error"){setNotice(m.text);setBusy(false)}
   };
   socket.onerror=()=>{setNotice("Connection failed. Is the Python server running?");setBusy(false)};
   socket.onclose=()=>{setOnline(false);setBusy(false);keys.current.clear()};
  }catch(e){setNotice(e instanceof Error?e.message:"Unable to connect");setBusy(false)}
 }
 useEffect(()=>{const timer=window.setInterval(()=>audio.current?.update(latest.current,uid,online),65);return()=>window.clearInterval(timer)},[uid,online]);
 useEffect(()=>{const visibility=()=>audio.current?.apply(readSound());document.addEventListener("visibilitychange",visibility);return()=>{document.removeEventListener("visibilitychange",visibility);audio.current?.dispose()}},[]);
 function leave(){ws.current?.close();setState(null);latest.current=null;sessionStorage.removeItem("room");setCode("");setMenu(false)}
 const me=state?.players.find(p=>p.id===uid);
 const place=me?PLACES.find(p=>Math.hypot(me.x-p.x,me.z-p.z)<=8):undefined;
 const playing=state?.phase==="playing";
 const nearestBot=me?(state?.bots||[]).filter(b=>Math.hypot(me.x-b.x,me.z-b.z)<5).sort((a,b)=>Math.hypot(me.x-a.x,me.z-a.z)-Math.hypot(me.x-b.x,me.z-b.z))[0]:undefined;
 const bikeNearby=me&&state?.bikes.some(b=>!b.rider&&Math.hypot(b.x-me.x,b.z-me.z)<4);
 const destination=state?.event?PLACES.find(p=>p.id===state.event?.place):PLACES.find(p=>p.id==="hill");
 useEffect(()=>{
  if(!playing||!canvas.current)return;
  let game:Game; try{game=new Game(canvas.current,()=>latest.current,uid)}catch(e){setNotice("3D initialization failed. Enable browser hardware acceleration and WebGL.");return}
  canvas.current.focus(); let jump=false;
  const down=(e:KeyboardEvent)=>{if((e.target as HTMLElement)?.closest("input,textarea,select,[contenteditable=true]")){keys.current.clear();return;}const k=e.key.toLowerCase();if(["w","a","s","d","arrowup","arrowdown","arrowleft","arrowright"," "].includes(k))e.preventDefault();keys.current.add(k);if(!e.repeat&&k===" "){jump=true;}if(!e.repeat&&k==="c"){game.resetCamera()}if(!e.repeat&&k==="h"&&latest.current?.players.find(p=>p.id===uid)?.bike!=null)audio.current?.cue("horn");if(!e.repeat&&k==="f")send({type:"mount"});if(!e.repeat&&k==="e")setMenu(v=>!v)};
  const up=(e:KeyboardEvent)=>keys.current.delete(e.key.toLowerCase());
  const blur=()=>{keys.current.clear();jump=false;send({type:"move",x:0,z:0,throttle:0,steer:0,brake:true})};
  const focus=(e:FocusEvent)=>{if((e.target as HTMLElement)?.closest("input,textarea,select"))blur()};
  window.addEventListener("keydown",down);window.addEventListener("keyup",up);window.addEventListener("blur",blur);document.addEventListener("visibilitychange",blur);document.addEventListener("focusin",focus);
  const timer=setInterval(()=>{const k=keys.current;const right=Number(k.has("d")||k.has("arrowright"))-Number(k.has("a")||k.has("arrowleft"));const forward=Number(k.has("w")||k.has("arrowup"))-Number(k.has("s")||k.has("arrowdown"));const move=game.cameraMove(right,forward);const driving=latest.current?.players.find(p=>p.id===uid)?.bike!=null;game.setInput(move.x,move.z,k.has("shift"),driving);send({type:"move",x:move.x,z:move.z,sprint:k.has("shift"),throttle:forward,steer:right,brake:k.has(" "),jump:jump&&!driving});jump=false},50);
  return()=>{game.dispose();clearInterval(timer);window.removeEventListener("keydown",down);window.removeEventListener("keyup",up);window.removeEventListener("blur",blur);document.removeEventListener("visibilitychange",blur);document.removeEventListener("focusin",focus);keys.current.clear()};
 },[playing,uid]);
 const hh=Math.floor((state?.clock||0)/60),mm=(state?.clock||0)%60;
 return <main className={playing?"game":"shell"}>
 {!state?<section className="hero"><div className="eyebrow">THE MIDNIGHT MULTIPLAYER CLUB</div><h1>Bachelor<span>Nights.</span></h1><p className="tag">One gang. One night. Unlimited chaos.</p><div className="skyline" aria-hidden="true">{Array.from({length:14},(_,i)=><i key={i} style={{height:40+(i*47)%120}}/>)}</div><div className="panel entry"><label>YOUR NICKNAME<input maxLength={24} value={name} onChange={e=>setName(e.target.value)} placeholder="Night rider"/></label><div className="split"><label>ADVENTURE<select value={mode} onChange={e=>setMode(e.target.value)}><option value="night">One night</option><option value="free">Free roam</option></select></label><label className="check"><input type="checkbox" checked={adult} onChange={e=>setAdult(e.target.checked)}/> Enable fictional adult activities (18+)</label></div><label>GRAPHICS QUALITY<select value={quality} onChange={e=>{const v=e.target.value as Quality;setQuality(v);localStorage.setItem("graphics-quality",v)}}><option value="low">Low · integrated GPU</option><option value="medium">Medium · detailed models</option><option value="high">High · shadows and glow</option></select></label><button className="primary" disabled={busy} onClick={()=>connect("create")}>Create private room</button><div className="join"><input aria-label="Room code" maxLength={6} placeholder="ROOM CODE" value={code} onChange={e=>setCode(e.target.value.toUpperCase())}/><button disabled={busy||code.length!==6} onClick={()=>connect("join")}>Join room</button></div><div className="sound-entry">{soundButton}<small>Original soundtrack · no external music</small></div><small>1–8 real players · 9 autonomous NPCs · No downloads</small></div></section>
 :state.phase==="lobby"?<section className="panel lobby"><div className="eyebrow">PRIVATE ROOM / {state.mode.toUpperCase()}</div><h2>The gang is assembling.</h2><div className="roomcode">{state.code}</div><button onClick={()=>navigator.clipboard.writeText(location.origin+"?room="+state.code).then(()=>setNotice("Invite copied")).catch(()=>setNotice("Share room code "+state.code))}>Copy invite</button><div className="players">{state.players.map(p=><div key={p.id}><i style={{background:p.color}}/>{p.name} {p.id===state.host?" · Host":""}<span>{!p.connected?"Offline":p.ready?"Ready":"Waiting"}</span></div>)}</div><button onClick={()=>send({type:"ready"})}>{me?.ready?"Not ready":"Ready up"}</button>{uid===state.host&&<button className="primary" onClick={()=>{unlockSound();send({type:"start"})}}>Start the night →</button>}{soundButton}<button onClick={leave}>Leave room</button></section>
 :playing?<><canvas ref={canvas} className="world" tabIndex={0} aria-label="3D city game"/>{state.event?.id==="rain"&&<div className="rain"/>}<header className="hud"><div><b>BACHELOR NIGHTS</b><small>{state.code} · {String(hh).padStart(2,"0")}:{String(mm).padStart(2,"0")} · {state.players.length} players · {(state.bots||[]).length} NPCs</small></div><div className="wallet">₹{me?.wallet??0}</div>{soundButton}<button onClick={leave}>Exit</button></header><aside className="map panel"><svg viewBox="-62 -62 124 124" aria-label="City minimap">{[-36,0,36].map(x=><g key={x}><path d={`M${x} -60 V60 M-60 ${x} H60`} stroke="#48546a" strokeWidth="7"/></g>)}{PLACES.map(p=><g key={p.id}><circle cx={p.x} cy={-p.z} r="3" fill="#efb858"/><title>{p.name}</title></g>)}{(state.bots||[]).map(b=><circle key={b.id} cx={b.x} cy={-b.z} r="1.4" fill="#8ce8db"/>)}{destination&&<circle cx={destination.x} cy={-destination.z} r="5" fill="none" stroke="#ffd46d" strokeWidth="1.5"/>}{state.players.map(p=><circle key={p.id} cx={p.x} cy={-p.z} r={p.id===uid?3:2} fill={p.id===uid?"white":p.color}/>)}</svg><small>{place?.name||"City streets"}</small></aside><div className="status panel">HP {me?.health} · Energy {me?.energy} · {me?.bike!=null?`${Math.round(Math.abs(me.speed||0)*3.6)} km/h`:"On foot"}{me?.punctured?" · Flat tyre":""}<div className="bar"><i style={{width:(me?.health||0)+"%"}}/></div></div>{state.event&&<aside className="event panel"><small>LIVE ADVENTURE · {destination&&me?Math.round(Math.hypot(me.x-destination.x,me.z-destination.z))+" m":""}</small><b>{state.event.title}</b><p>{state.event.description}</p></aside>}<section className="actions panel"><b>{place?.name||"Explore the city"}</b><small>{destination?("Destination: "+destination.name):""}</small>{nearestBot&&<button onClick={()=>send({type:"talk",id:nearestBot.id})}>Talk to {nearestBot.name} · {nearestBot.role}</button>}<div className="split"><button onClick={()=>send({type:"mount"})}>{me?.bike!=null?"F · Dismount":bikeNearby?"F · Mount bike":"F · Find bike"}</button><button onClick={()=>setMenu(v=>!v)}>E · Interact</button></div>{menu&&place&&place.actions.filter(([a])=>state.adult||!["smoke","drink"].includes(a)).map(([a,label])=><button key={a} onClick={()=>send({type:"action",place:place.id,choice:a})}>{label}</button>)}{place?.id==="hill"&&uid===state.host&&<button className="primary" onClick={()=>send({type:"finish"})}>Finish the night</button>}<small>{me?.bike!=null?"W accelerate · A/D steer · S reverse · Space brake · H horn":"WASD camera-relative · Shift run · Space jump"} · C recenter · Drag camera</small></section><div className="touch">{[["w","↑"],["a","←"],["s","↓"],["d","→"],[" ","Brake"]].map(([k,l])=><button key={k} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);keys.current.add(k)}} onPointerUp={()=>keys.current.delete(k)} onPointerCancel={()=>keys.current.delete(k)} onLostPointerCapture={()=>keys.current.delete(k)}>{l}</button>)}</div></>
 :<section className="panel lobby"><div className="eyebrow">SUNRISE / NIGHT COMPLETE</div><h2>What a night.</h2><p>{state.recap?.friends} friends · {state.recap?.challenges} challenges completed</p>{state.recap?.players.map(p=><div className="summary" key={p.name}><b>{p.name}</b><small>{p.distance} m travelled · {p.chai} chai · {p.dates} dates · {p.helped} assists · ₹{p.cash}</small></div>)}<button className="primary" onClick={leave}>Start another night</button></section>}
 {state&&state.phase!=="finished"&&<aside className={"chat panel "+(playing?"chat-game":"")}><div className="messages">{state.chat.slice(-5).map((m,i)=><div key={i}><b>{m.name}: </b>{m.text}</div>)}</div><form onSubmit={e=>{e.preventDefault();if(chat.trim()){send({type:"chat",text:chat});setChat("")}}}><input maxLength={200} placeholder="Message the gang" value={chat} onChange={e=>setChat(e.target.value)}/><button>Send</button></form></aside>}
 {state&&!online&&<div className="disconnect panel">Disconnected. <button disabled={busy} onClick={()=>connect("join")}>Reconnect</button><button onClick={leave}>Leave</button></div>}
 {soundOpen&&<section className="sound-panel panel" aria-label="Audio settings"><div className="split"><b>Audio settings</b><button onClick={()=>setSoundOpen(false)}>Close</button></div><label className="check"><input type="checkbox" checked={sound.enabled} onChange={e=>changeSound({...sound,enabled:e.target.checked})}/> Game sound</label><label className="check"><input type="checkbox" checked={sound.music} onChange={e=>changeSound({...sound,music:e.target.checked})}/> Original music</label><label className="volume-label">Master volume <b>{Math.round(sound.volume*100)}%</b><input type="range" min="0" max="100" value={Math.round(sound.volume*100)} onChange={e=>changeSound({...sound,volume:Number(e.target.value)/100})}/></label><small>Music changes by location. Audio is generated on your device.</small><button onClick={()=>{unlockSound();audio.current?.cue("success")}}>Test sound</button></section>}
 {notice&&<div role="status" className="toast" onClick={()=>setNotice("")}>{notice} <span>×</span></div>}
 </main>
}
createRoot(document.getElementById("root")!).render(<App/>);
