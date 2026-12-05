import asyncio, contextlib, logging, math, os, random, re, secrets, time
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
from pydantic import BaseModel, Field
from mechanics import step_player, make_bots, update_bots
from social import add_social_bots, social_action, fight_action, tick_social, public_social, dialogue_choice
from missions import current as current_mission, advance as advance_mission, track_ride

load_dotenv()
MODE = os.getenv("AUTH_MODE", "local")
ORIGINS = [o.strip().rstrip("/") for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()]
PROJECT = os.getenv("FIREBASE_PROJECT_ID", "game-fcf84")
log = logging.getLogger("bachelor")
PLACES = {
    "home": (0, 0, "Bachelor flat"),
    "tea": (0, 36, "Chai corner"),
    "police": (36, 36, "Police checkpoint"),
    "cafe": (36, 0, "Rooftop cafe"),
    "club": (-36, 0, "Neon club"),
    "garage": (-36, 36, "Garage"),
    "forest": (0, -36, "Haunted grove"),
    "hill": (36, -36, "Sunrise hill"),
}
# Matching client decorative buildings, placed off the roads.
BLOCKS = [(x+9, z+9, 4, 4) for x,z,_ in PLACES.values()]
COLORS = ["#e7a94b","#5bc6d1","#b09bef","#f27280","#86cb85","#91a9f0","#f5d477","#e4e5e9"]
EVENTS = [
    ("police","police","Police checkpoint","Show your documents and cooperate."),
    ("puncture","garage","Flat tyre","Visit the garage to help the gang."),
    ("argument","tea","Street trouble","Talk it out or opt for friendly sparring."),
    ("rain","home","Sudden rain","Find shelter at the flat."),
    ("mystery","forest","Haunted grove","Investigate the strange sound together."),
]
rooms = {}
guests = {}
db = None

class Guest(BaseModel):
    name: str = Field(min_length=1,max_length=24)

def clean_name(value):
    return re.sub(r"[\x00-\x1f\x7f]", "", str(value)).strip()[:24] or "Night rider"

@dataclass
class Player:
    uid: str
    name: str
    color: str
    x: float = 0
    z: float = 0
    yaw: float = 0
    move: tuple = (0,0,False)
    input_at: float = 0
    vx: float = 0
    vz: float = 0
    speed: float = 0
    y: float = 0
    vy: float = 0
    steer: float = 0
    drive: tuple | None = None
    jump: bool = False
    punctured: bool = False
    bike: int | None = None
    wallet: int = 500
    health: int = 100
    energy: int = 100
    intox: int = 0
    tea: int = 0
    dates: int = 0
    helped: int = 0
    distance: float = 0
    ready: bool = False
    relationship: str = "new"
    bonds: dict = field(default_factory=dict)
    companion: str | None = None
    encounter: dict | None = None
    fights_won: int = 0
    peaceful: int = 0
    hangouts: int = 0
    fight_result: str = ""
    fight_result_at: float = 0
    emote: str = ""
    emote_until: float = 0
    connected: bool = True
    last_seen: float = 0
    queue: asyncio.Queue | None = None
    last_action: float = 0

    def public(self):
        return dict(id=self.uid,name=self.name,color=self.color,x=round(self.x,2),z=round(self.z,2),yaw=self.yaw,
          bike=self.bike,y=round(self.y,3),speed=round(self.speed,2),steer=round(self.steer,2),vx=round(self.vx,2),vz=round(self.vz,2),punctured=self.punctured,health=self.health,energy=self.energy,wallet=self.wallet,intox=self.intox,ready=self.ready,
          connected=self.connected,emote=self.emote if self.emote_until>time.monotonic() else "",relationship=self.relationship,**public_social(self))

@dataclass
class Room:
    code: str
    host: str
    adult: bool
    mode: str
    players: dict = field(default_factory=dict)
    bikes: list = field(default_factory=lambda:[{"id":i,"x":-7+i*2,"z":-5,"yaw":0,"rider":None} for i in range(8)])
    phase: str = "lobby"
    start: float = 0
    session_id: str = field(default_factory=lambda:secrets.token_hex(12))
    event: dict | None = None
    next_event: float = 0
    completed: int = 0
    mission_index: int = 0
    mission_ride: float = 0
    seen: list = field(default_factory=list)
    recap: dict | None = None
    chat: list = field(default_factory=list)
    bots: list = field(default_factory=lambda:add_social_bots(make_bots()))

    def snapshot(self):
        elapsed = max(0,time.monotonic()-self.start) if self.start else 0
        minute = 1260 + min(540,int(elapsed/5))
        return dict(type="state", code=self.code, host=self.host, phase=self.phase, adult=self.adult, mode=self.mode,
                    clock=minute%1440, players=[p.public() for p in self.players.values()], bikes=[dict(b) for b in self.bikes],bots=[{**{k:v for k,v in b.items() if k not in ("route","index","pause","target","emote_until")},"emote":b.get("emote","") if b.get("emote_until",0)>time.monotonic() else ""} for b in self.bots],
                    event=self.event, completed=self.completed, mission=current_mission(self),missionsDone=self.mission_index,recap=self.recap, chat=self.chat[-30:])

def send(p,msg):
    if p.queue is not None:
        if p.queue.full():
            with contextlib.suppress(asyncio.QueueEmpty): p.queue.get_nowait()
        p.queue.put_nowait(msg)

def notify(room, text):
    room.chat.append({"name":"City radio","text":text})
    room.chat=room.chat[-30:]

def broadcast(room):
    snapshot=room.snapshot()
    for p in room.players.values(): send(p,snapshot)

def near(p,place, radius=8):
    x,z,_=PLACES[place]
    return math.hypot(p.x-x,p.z-z)<=radius

def blocked(x,z,radius=.35):
    return abs(x)>59-radius or abs(z)>59-radius or any(abs(x-a)<w+radius and abs(z-b)<h+radius for a,b,w,h in BLOCKS)

def mount(room,p):
    if p.bike is not None:
        b=room.bikes[p.bike]
        if abs(p.speed)>2: return "Brake before dismounting."
        b["rider"]=None; p.bike=None; p.speed=p.vx=p.vz=p.steer=0; p.drive=None; b.update(speed=0,steer=0)
        return "Parked your bike."
    if p.encounter: return "Resolve the encounter before riding."
    candidates=[b for b in room.bikes if b["rider"] is None and math.hypot(b["x"]-p.x,b["z"]-p.z)<4]
    if not candidates: return "Move closer to a free motorcycle."
    if p.intox>=30: return "Too intoxicated to ride. Rest or arrange a safe ride."
    b=min(candidates,key=lambda b:math.hypot(b["x"]-p.x,b["z"]-p.z))
    b["rider"]=p.uid; p.bike=b["id"]; p.x=b["x"]; p.z=b["z"]; p.yaw=b["yaw"]
    p.y=p.vy=p.speed=p.vx=p.vz=p.steer=0; p.drive=None
    return "Bike mounted. Ride safely!"

def complete_event(room,p,place):
    if room.event and room.event["place"]==place:
        room.completed+=1; p.helped+=1; room.event=None
        room.next_event=time.monotonic()+45
        notify(room, "Challenge completed together!")

def action(room,p,place,choice):
    if place not in PLACES or not near(p,place): return "Move closer to the location."
    if p.bike is not None: return "Park your bike before interacting."
    if choice in ("drink","smoke") and not room.adult: return "Adult activities disabled in this room."
    def buy(price):
        if p.wallet<price: return False
        p.wallet-=price; return True
    def emote(name):
        p.emote=name; p.emote_until=time.monotonic()+4
    if place=="tea" and choice in ("chai","food","smoke"):
        if not buy({"chai":15,"food":40,"smoke":20}[choice]): return "Not enough virtual cash."
        if choice=="chai": p.tea+=1
        if choice!="smoke": p.energy=min(100,p.energy+15)
        advance_mission(room,p,place,choice)
        emote(choice); return "Chaiwala: Arre bhai, welcome back!"
    if place=="police" and choice=="documents":
        complete_event(room,p,place); advance_mission(room,p,place,choice); return "Officer: Documents checked. Ride safely."
    if place=="garage" and choice=="repair":
        for member in room.players.values(): member.punctured=False
        complete_event(room,p,place); advance_mission(room,p,place,choice); emote("repair"); return "Mechanic: Bike repaired, boss!"
    if place=="tea" and choice in ("calm","spar"):
        if choice=="spar":
            p.health=max(40,p.health-5); emote("spar")
        complete_event(room,p,place); return "Everyone calmed down. No hard feelings."
    if place=="cafe" and choice in ("meet","date","propose"):
        npc=next((b for b in room.bots if b["name"]=="Aisha"),None)
        return social_action(room,p,npc["id"],"talk" if choice=="meet" else choice,blocked) if npc else "Aisha is unavailable."
    if place=="cafe" and choice=="coffee":
        if not buy(25): return "Not enough virtual cash."
        advance_mission(room,p,place,choice); emote("chai"); return "Enjoy your coffee and the night view!"
    if place=="club" and choice=="dance":
        advance_mission(room,p,place,choice); emote("dance"); return "Dance floor unlocked!"
    if place=="club" and choice=="drink":
        if not buy(50): return "Not enough virtual cash."
        p.intox=min(100,p.intox+25); emote("drink"); return "Take a break before riding again."
    if place in ("club","home") and choice=="rest":
        p.intox=max(0,p.intox-35); p.energy=min(100,p.energy+25); p.health=min(100,p.health+10)
        if place=="home": complete_event(room,p,place); advance_mission(room,p,place,choice)
        emote("rest"); return "Rested and recovered."
    if place=="forest" and choice=="explore":
        complete_event(room,p,place); advance_mission(room,p,place,choice); emote("wave"); return "It was only an owl. The gang laughs!"
    if place=="hill" and choice=="bonfire":
        advance_mission(room,p,place,choice); emote("dance"); return "Bonfire lit. Enjoy the view!"
    return "That action is unavailable here."

async def persist(room):
    if db is None or room.recap is None: return
    for p in room.players.values():
        try:
            record={"code":room.code,"sessionId":room.session_id,"stats":room.recap,"player":p.name}
            await asyncio.to_thread(db.collection("players").document(p.uid).collection("sessions").document(room.session_id).set,record)
        except Exception: log.exception("Could not save recap")

def finish(room):
    if room.phase!="playing": return
    room.phase="finished"; room.event=None
    room.recap={"friends":len(room.players),"challenges":room.completed,"missions":room.mission_index,"players":[
        {"name":p.name,"distance":round(p.distance),"chai":p.tea,"dates":p.dates,"helped":p.helped,"cash":p.wallet,"fights":p.fights_won,"hangouts":p.hangouts,"peaceful":p.peaceful}
        for p in room.players.values()]}
    asyncio.create_task(persist(room))

def tick(room, dt, now):
    for uid,p in list(room.players.items()):
        if not p.connected and now-p.last_seen>60:
            if p.bike is not None: room.bikes[p.bike]["rider"]=None
            del room.players[uid]
    if room.host not in room.players or not room.players[room.host].connected:
        room.host=next((p.uid for p in room.players.values() if p.connected),next(iter(room.players),""))
    if room.phase!="playing": return
    for p in room.players.values():
        if not p.connected or now-p.input_at>0.5:
            p.move=(0,0,False); p.drive=(0,0,True) if p.bike is not None else None; p.jump=False
        before=p.distance
        step_player(p,dt,blocked, bool(room.event and room.event["id"]=="rain"))
        if p.connected: track_ride(room,p,p.distance-before)
        if p.bike is not None:
            room.bikes[p.bike].update(x=p.x,z=p.z,yaw=p.yaw,speed=p.speed,steer=p.steer)
    update_bots([b for b in room.bots if not b.get("partner") and not b.get("target") and not b["id"].startswith("rival-")],dt,blocked)
    tick_social(room,dt,now,blocked)
    if room.event is None and now>=room.next_event:
        options=[e for e in EVENTS if e[0] not in room.seen] or EVENTS
        key,place,title,desc=random.choice(options); room.seen.append(key)
        room.event={"id":key,"place":place,"title":title,"description":desc}
        if key=="puncture":
            rider=next((a for a in room.players.values() if a.bike is not None),None)
            if rider: rider.punctured=True
        notify(room,title+" — "+desc)
    if room.mode=="night" and now-room.start>=2700: finish(room)

async def loop():
    previous=time.monotonic(); accumulator=0; frame=0
    while True:
        now=time.monotonic(); accumulator+=min(.25,now-previous); previous=now
        while accumulator>=.05:
            frame+=1; accumulator-=.05
            for code,room in list(rooms.items()):
                tick(room,.05,now)
                if not room.players: del rooms[code]
                elif frame%2==0 or room.phase!="playing": broadcast(room)
        await asyncio.sleep(.012)

@asynccontextmanager
async def lifespan(app):
    global db
    if MODE=="firebase":
        import firebase_admin
        from firebase_admin import firestore
        if not firebase_admin._apps: firebase_admin.initialize_app(options={"projectId":PROJECT})
        db=firestore.client()
    task=asyncio.create_task(loop())
    try: yield
    finally:
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError): await task

app=FastAPI(title="Bachelor Nights",lifespan=lifespan)
app.add_middleware(CORSMiddleware,allow_origins=ORIGINS,allow_methods=["GET","POST"],allow_headers=["*"])
@app.get("/")
def root(): return {"game":"Bachelor Nights","version":"2.0","health":"/health"}
@app.get("/health")
def health(): return {"ok":True,"auth":MODE,"rooms":len(rooms),"version":"2.0"}
@app.post("/guest")
def guest(body:Guest):
    if MODE!="local": raise HTTPException(403,"Use Firebase Authentication")
    now=time.monotonic()
    for k,v in list(guests.items()):
        if v[2]<now: del guests[k]
    if len(guests)>=2000: raise HTTPException(503,"Guest capacity reached")
    token=secrets.token_urlsafe(32); uid=secrets.token_hex(12)
    guests[token]=(uid,clean_name(body.name),now+86400)
    return {"token":token,"uid":uid}

async def identity(token,name):
    if MODE=="local":
        record=guests.get(token)
        if not record or record[2]<time.monotonic(): raise ValueError("Guest session expired")
        return record[:2]
    from firebase_admin import auth
    result=await asyncio.to_thread(auth.verify_id_token,token)
    return result["uid"],clean_name(name)

async def writer(ws,q):
    while True: await asyncio.wait_for(ws.send_json(await q.get()),timeout=5)

@app.websocket("/ws")
async def socket(ws:WebSocket):
    if ws.headers.get("origin") not in ORIGINS:
        await ws.close(code=1008); return
    await ws.accept()
    room=None; p=None; task=None; q=asyncio.Queue(maxsize=16)
    try:
        hello=await asyncio.wait_for(ws.receive_json(),10)
        if not isinstance(hello,dict) or hello.get("type")!="auth": raise ValueError("Authenticate first")
        uid,name=await identity(str(hello.get("token","")),hello.get("name",""))
        await ws.send_json({"type":"auth_ok","uid":uid})
        cmd=await asyncio.wait_for(ws.receive_json(),30)
        if cmd.get("type")=="create":
            if len(rooms)>=100: raise ValueError("Server room capacity reached")
            code="".join(secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(6))
            while code in rooms: code="".join(secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(6))
            room=rooms[code]=Room(code,uid,bool(cmd.get("adult",False)), "free" if cmd.get("mode")=="free" else "night")
        elif cmd.get("type")=="join":
            room=rooms.get(str(cmd.get("code","")).strip().upper())
            if room is None: raise ValueError("Room not found")
        else: raise ValueError("Create or join a room")
        if uid in room.players:
            p=room.players[uid]
            if p.connected: p=None; raise ValueError("Already connected")
        else:
            if room.phase!="lobby": raise ValueError("Night already started")
            if len(room.players)>=8: raise ValueError("Room full")
            p=room.players[uid]=Player(uid,name,COLORS[len(room.players)%len(COLORS)],x=(len(room.players)%4)*1.4)
        p.connected=True; p.queue=q; p.move=(0,0,False)
        task=asyncio.create_task(writer(ws,q))
        send(p,{"type":"joined","code":room.code,"uid":uid})
        notify(room,p.name+" joined the gang.")
        window=time.monotonic(); count=0
        while True:
            raw=await ws.receive_text()
            if len(raw)>4096: raise ValueError("Message too large")
            import json
            try: data=json.loads(raw)
            except ValueError: continue
            if not isinstance(data,dict): continue
            now=time.monotonic()
            if now-window>=1: window=now; count=0
            count+=1
            if count>60: continue
            t=data.get("type")
            if t=="ready" and room.phase=="lobby": p.ready=not p.ready
            elif t=="start" and p.uid==room.host and room.phase=="lobby":
                if not all(a.ready for a in room.players.values() if a.uid!=p.uid and a.connected):
                    send(p,{"type":"notice","text":"Wait for friends to ready up."}); continue
                room.phase="playing"; room.start=now; room.next_event=now+20
                notify(room,"The night begins!")
            elif t=="chat":
                text=clean_name(data.get("text","")) if len(str(data.get("text","")))<=24 else re.sub(r"[\x00-\x1f\x7f]","",str(data.get("text","")))[:200].strip()
                room.chat.append({"name":p.name,"text":text}); room.chat=room.chat[-30:]
            elif room.phase=="playing" and t=="move":
                try:
                    x=float(data.get("x",0)); z=float(data.get("z",0))
                    if not math.isfinite(x) or not math.isfinite(z): continue
                    p.move=(max(-1,min(1,x)),max(-1,min(1,z)),bool(data.get("sprint"))); p.input_at=now
                    if "throttle" in data and "steer" in data:
                        throttle=float(data["throttle"]); steer=float(data["steer"])
                        if math.isfinite(throttle) and math.isfinite(steer): p.drive=(max(-1,min(1,throttle)),max(-1,min(1,steer)),bool(data.get("brake")))
                    else: p.drive=None
                    if data.get("jump") is True: p.jump=True
                except (ValueError,TypeError): continue
            elif room.phase=="playing" and t in ("mount","action","finish","talk","social","fight") and now-p.last_action>.35:
                p.last_action=now
                speaker=None; reaction=None
                if t=="mount": msg=mount(room,p)
                elif t=="action": msg=action(room,p,str(data.get("place","")),str(data.get("choice","")))
                elif t=="social":
                    ident=str(data.get("id","")); choice=str(data.get("choice",""))
                    if choice=="say": choice=dialogue_choice(data.get("text",""))
                    npc=next((b for b in room.bots if b["id"]==ident and b.get("social")),None)
                    old_status=p.bonds.get(ident,{}).get("status")
                    msg=social_action(room,p,ident,choice,blocked,now)
                    if npc and msg.startswith(npc["name"]+":"):
                        speaker=npc["name"]
                        new_status=p.bonds.get(ident,{}).get("status")
                        if choice=="propose" and new_status!=old_status and new_status in ("accepted","rejected","slap","taken"): reaction=new_status
                elif t=="fight": msg=fight_action(room,p,str(data.get("choice","")),now)
                elif t=="talk":
                    bot=next((b for b in room.bots if b["id"]==data.get("id") and math.hypot(b["x"]-p.x,b["z"]-p.z)<5),None)
                    msg=(bot["name"]+": "+bot["line"]) if bot else "Move closer to a character to talk."
                    if bot and bot.get("social"): msg=social_action(room,p,bot["id"],"talk",blocked,now)
                    elif bot: bot["pause"]=2
                    if bot and msg.startswith(bot["name"]+":"): speaker=bot["name"]
                elif p.uid==room.host and all(near(a,"hill",12) for a in room.players.values() if a.connected):
                    finish(room); msg="A night to remember."
                else: msg="Only the host can finish when everyone is at the hilltop."
                if t=="fight" and msg.startswith("Vikram:"): speaker="Vikram"
                if t=="action" and ":" in msg:
                    prefix=msg.split(":",1)[0]
                    if prefix in ("Chaiwala","Officer","Mechanic","Aisha"): speaker=prefix
                send(p,{"type":"notice","text":msg,**({"speaker":speaker} if speaker else {}),**({"reaction":reaction} if reaction else {})})
    except WebSocketDisconnect: pass
    except Exception as exc:
        if task is None:
            with contextlib.suppress(Exception): await ws.send_json({"type":"error","text":str(exc) if isinstance(exc,ValueError) else "Connection failed"})
        else: log.exception("Socket failed")
    finally:
        if p:
            p.connected=False; p.last_seen=time.monotonic(); p.queue=None; p.move=(0,0,False)
        if task:
            task.cancel()
            with contextlib.suppress(asyncio.CancelledError,Exception): await task
        with contextlib.suppress(Exception): await ws.close()
