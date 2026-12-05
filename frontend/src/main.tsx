import React,{useEffect,useRef,useState} from "react";
import {createRoot} from "react-dom/client";
import {API,getToken} from "./firebase";
import {Game} from "./world";
import {PLACES,State} from "./types";
import "./style.css";

function App(){
 const [name,setName]=useState(sessionStorage.getItem("name")||"");
 const [code,setCode]=useState(new URLSearchParams(location.search).get("room")||sessionStorage.getItem("room")||"");
 const [adult,setAdult]=useState(false),[mode,setMode]=useState("night");
 const [state,setState]=useState<State|null>(null),[uid,setUid]=useState("");
 const [notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[online,setOnline]=useState(false);
 const [chat,setChat]=useState(""),[menu,setMenu]=useState(false);
 const ws=useRef<WebSocket|null>(null), latest=useRef<State|null>(null), canvas=useRef<HTMLCanvasElement>(null), keys=useRef(new Set<string>());
 const send=(data:object)=>{if(ws.current?.readyState===WebSocket.OPEN)ws.current.send(JSON.stringify(data))};
 async function connect(kind:"create"|"join"){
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
 function leave(){ws.current?.close();setState(null);latest.current=null;sessionStorage.removeItem("room");setCode("");setMenu(false)}
 const me=state?.players.find(p=>p.id===uid);
 const place=me?PLACES.find(p=>Math.hypot(me.x-p.x,me.z-p.z)<=8):undefined;
 const playing=state?.phase==="playing";
 useEffect(()=>{
  if(!playing||!canvas.current)return;
  const game=new Game(canvas.current,()=>latest.current,uid);
  const down=(e:KeyboardEvent)=>{if((e.target as HTMLElement)?.matches("input,textarea,button"))return;const k=e.key.toLowerCase();if(["w","a","s","d","arrowup","arrowdown","arrowleft","arrowright"," "].includes(k))e.preventDefault();keys.current.add(k);if(!e.repeat&&k==="f")send({type:"mount"});if(!e.repeat&&k==="e")setMenu(v=>!v)};
  const up=(e:KeyboardEvent)=>keys.current.delete(e.key.toLowerCase());
  const blur=()=>keys.current.clear();
  window.addEventListener("keydown",down);window.addEventListener("keyup",up);window.addEventListener("blur",blur);
  const timer=setInterval(()=>{const k=keys.current;send({type:"move",x:Number(k.has("d")||k.has("arrowright"))-Number(k.has("a")||k.has("arrowleft")),z:Number(k.has("w")||k.has("arrowup"))-Number(k.has("s")||k.has("arrowdown")),sprint:k.has("shift")})},50);
  return()=>{game.dispose();clearInterval(timer);window.removeEventListener("keydown",down);window.removeEventListener("keyup",up);window.removeEventListener("blur",blur);keys.current.clear()};
 },[playing,uid]);
 const hh=Math.floor((state?.clock||0)/60),mm=(state?.clock||0)%60;
 return <main className={playing?"game":"shell"}>
 {!state?<section className="hero"><div className="eyebrow">THE MIDNIGHT MULTIPLAYER CLUB</div><h1>Bachelor<span>Nights.</span></h1><p className="tag">One gang. One night. Unlimited chaos.</p><div className="skyline" aria-hidden="true">{Array.from({length:14},(_,i)=><i key={i} style={{height:40+(i*47)%120}}/>)}</div><div className="panel entry"><label>YOUR NICKNAME<input maxLength={24} value={name} onChange={e=>setName(e.target.value)} placeholder="Night rider"/></label><div className="split"><label>ADVENTURE<select value={mode} onChange={e=>setMode(e.target.value)}><option value="night">One night</option><option value="free">Free roam</option></select></label><label className="check"><input type="checkbox" checked={adult} onChange={e=>setAdult(e.target.checked)}/> Enable fictional adult activities (18+)</label></div><button className="primary" disabled={busy} onClick={()=>connect("create")}>Create private room</button><div className="join"><input aria-label="Room code" maxLength={6} placeholder="ROOM CODE" value={code} onChange={e=>setCode(e.target.value.toUpperCase())}/><button disabled={busy||code.length!==6} onClick={()=>connect("join")}>Join room</button></div><small>2–8 friends · Solo allowed · No downloads</small></div></section>
 :state.phase==="lobby"?<section className="panel lobby"><div className="eyebrow">PRIVATE ROOM / {state.mode.toUpperCase()}</div><h2>The gang is assembling.</h2><div className="roomcode">{state.code}</div><button onClick={()=>navigator.clipboard.writeText(location.origin+"?room="+state.code).then(()=>setNotice("Invite copied")).catch(()=>setNotice("Share room code "+state.code))}>Copy invite</button><div className="players">{state.players.map(p=><div key={p.id}><i style={{background:p.color}}/>{p.name} {p.id===state.host?" · Host":""}<span>{!p.connected?"Offline":p.ready?"Ready":"Waiting"}</span></div>)}</div><button onClick={()=>send({type:"ready"})}>{me?.ready?"Not ready":"Ready up"}</button>{uid===state.host&&<button className="primary" onClick={()=>send({type:"start"})}>Start the night →</button>}<button onClick={leave}>Leave room</button></section>
 :playing?<><canvas ref={canvas} className="world" tabIndex={0}/><header className="hud"><div><b>BACHELOR NIGHTS</b><small>{state.code} · {String(hh).padStart(2,"0")}:{String(mm).padStart(2,"0")} · {state.players.length} riders</small></div><div className="wallet">₹{me?.wallet??0}</div><button onClick={leave}>Exit</button></header><aside className="map panel"><svg viewBox="-62 -62 124 124" aria-label="City minimap">{[-36,0,36].map(x=><g key={x}><path d={`M${x} -60 V60 M-60 ${x} H60`} stroke="#48546a" strokeWidth="7"/></g>)}{PLACES.map(p=><g key={p.id}><circle cx={p.x} cy={-p.z} r="3" fill="#efb858"/><title>{p.name}</title></g>)}{state.players.map(p=><circle key={p.id} cx={p.x} cy={-p.z} r={p.id===uid?3:2} fill={p.id===uid?"white":p.color}/>)}</svg><small>{place?.name||"City streets"}</small></aside><div className="status panel">HP {me?.health} · Energy {me?.energy} · {me?.bike!==null?"Riding":"Walking"}<div className="bar"><i style={{width:(me?.health||0)+"%"}}/></div></div>{state.event&&<aside className="event panel"><small>RANDOM EVENT</small><b>{state.event.title}</b><p>{state.event.description}</p></aside>}<section className="actions panel"><b>{place?.name||"Explore the city"}</b><div className="split"><button onClick={()=>send({type:"mount"})}>F · Bike</button><button onClick={()=>setMenu(v=>!v)}>E · Interact</button></div>{menu&&place&&place.actions.filter(([a])=>state.adult||!["smoke","drink"].includes(a)).map(([a,label])=><button key={a} onClick={()=>send({type:"action",place:place.id,choice:a})}>{label}</button>)}{place?.id==="hill"&&uid===state.host&&<button className="primary" onClick={()=>send({type:"finish"})}>Finish the night</button>}<small>WASD / arrows · Drag to orbit</small></section><div className="touch">{[["w","↑"],["a","←"],["s","↓"],["d","→"]].map(([k,l])=><button key={k} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);keys.current.add(k)}} onPointerUp={()=>keys.current.delete(k)} onPointerCancel={()=>keys.current.delete(k)}>{l}</button>)}</div></>
 :<section className="panel lobby"><div className="eyebrow">SUNRISE / NIGHT COMPLETE</div><h2>What a night.</h2><p>{state.recap?.friends} friends · {state.recap?.challenges} challenges completed</p>{state.recap?.players.map(p=><div className="summary" key={p.name}><b>{p.name}</b><small>{p.distance} m travelled · {p.chai} chai · {p.dates} dates · {p.helped} assists · ₹{p.cash}</small></div>)}<button className="primary" onClick={leave}>Start another night</button></section>}
 {state&&state.phase!=="finished"&&<aside className={"chat panel "+(playing?"chat-game":"")}><div className="messages">{state.chat.slice(-5).map((m,i)=><div key={i}><b>{m.name}: </b>{m.text}</div>)}</div><form onSubmit={e=>{e.preventDefault();if(chat.trim()){send({type:"chat",text:chat});setChat("")}}}><input maxLength={200} placeholder="Message the gang" value={chat} onChange={e=>setChat(e.target.value)}/><button>Send</button></form></aside>}
 {state&&!online&&<div className="disconnect panel">Disconnected. <button disabled={busy} onClick={()=>connect("join")}>Reconnect</button><button onClick={leave}>Leave</button></div>}
 {notice&&<div role="status" className="toast" onClick={()=>setNotice("")}>{notice} <span>×</span></div>}
 </main>
}
createRoot(document.getElementById("root")!).render(<App/>);
