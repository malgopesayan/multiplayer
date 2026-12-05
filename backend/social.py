"""Room-authoritative adult NPC relationships and non-graphic arcade encounters."""
import math, random, time

PROFILES={
 "Aisha":("Friendly","Cafe host","open",2,"Let's get to know each other."),
 "Meera":("Adventurous","Explorer","open",3,"I love long walks and the night sky."),
 "Priya":("Independent","Student (adult)","reject",2,"I'm enjoying the evening with friends."),
 "Tara":("Playful","Dancer","open",2,"I love dancing and good company."),
 "Naina":("Direct","Designer","boundary",2,"I appreciate people who respect my space."),
 "Riya":("Committed","Photographer","taken",2,"I'm meeting my boyfriend tonight.")
}
EXTRA=[
 ("Priya","#d38d76",[(1,5),(0,36),(0,0)]),
 ("Tara","#a78cde",[(-34,-2),(-36,0),(-36,-5)]),
 ("Naina","#77b6b4",[(34,5),(36,0),(36,-5)]),
 ("Riya","#efaa79",[(2,34),(0,36),(0,30)])
]
def add_social_bots(bots):
    for name,color,route in EXTRA:
        bots.append(dict(id="social-"+name.lower(),name=name,role=PROFILES[name][1],color=color,x=route[0][0],z=route[0][1],yaw=0,speed=0,line=PROFILES[name][4],route=route,index=1,pause=0))
    for b in bots:
        if b["name"] in PROFILES:
            personality,role,outcome,threshold,line=PROFILES[b["name"]]
            b.update(social=True,personality=personality,role=role,line=line,partner=None,gender="female",emote="",emote_until=0)
    return bots

def dist(p,b): return math.hypot(p.x-b["x"],p.z-b["z"])
def emote(p,kind,now,seconds=1.2): p.emote=kind; p.emote_until=now+seconds
def bot_emote(b,kind,now,seconds=1.2): b["emote"]=kind;b["emote_until"]=now+seconds
def lookup(room,ident): return next((b for b in room.bots if b["id"]==ident),None)
def bond(p,b):
    return p.bonds.setdefault(b["id"],dict(trust=0,status="new",last=0))
def release(room,p):
    b=lookup(room,p.companion) if p.companion else None
    if b and b.get("partner")==p.uid:
        b["partner"]=None;b["speed"]=0;b["pause"]=2
        if b["id"] in p.bonds:p.bonds[b["id"]]["status"]="ended"
    p.companion=None
def finish_fight(room,p,result,now):
    e=p.encounter
    if not e:return
    opponent=lookup(room,e["opponent"])
    if opponent:
        opponent["speed"]=0;opponent["pause"]=3;opponent["target"]=None
        bot_emote(opponent,"wave" if result!="won" else "stumble",now,2)
    p.encounter=None;p.fight_result=result;p.fight_result_at=now
    if result=="won":p.fights_won+=1;p.helped+=1;emote(p,"victory",now,2)
    elif result=="calm":p.peaceful+=1;emote(p,"wave",now,2)
    elif result=="lost":emote(p,"stumble",now,2)
def spawn_encounter(room,p,b,blocked,now):
    if p.encounter:return
    ident="rival-"+p.uid
    old=lookup(room,ident)
    if old:room.bots.remove(old)
    pos=next(((p.x+math.cos(i*math.pi/4)*5,p.z+math.sin(i*math.pi/4)*5) for i in range(8) if not blocked(p.x+math.cos(i*math.pi/4)*5,p.z+math.sin(i*math.pi/4)*5,.35)),(p.x,p.z))
    room.bots.append(dict(id=ident,name="Vikram",role="Riya's boyfriend",color="#aa6951",x=pos[0],z=pos[1],yaw=0,speed=0,line="Hey, what's going on?",route=[pos],index=0,pause=0,target=p.uid,emote="",emote_until=0,gender="male"))
    p.encounter=dict(opponent=ident,stage="challenge",hp=100,next_hit=now+3,guard_until=0,expires=now+45,last_hit=0)
    p.fight_result=""
def social_action(room,p,ident,choice,blocked,now=None):
    now=time.monotonic() if now is None else now
    if choice=="end":
        if not p.companion:return "No active companion."
        release(room,p);return "You said goodbye. Enjoy the rest of the night!"
    if p.encounter:return "Resolve the encounter first."
    b=lookup(room,ident)
    if not b or not b.get("social"):return "This character is not available for dating."
    if p.bike is not None:return "Park your motorcycle before talking."
    if dist(p,b)>5:return "Move closer to "+b["name"]+"."
    s=bond(p,b);name=b["name"];personality,role,outcome,threshold,line=PROFILES[name]
    if b.get("partner") not in (None,p.uid):return name+" is already spending time with someone."
    if s["status"] in ("rejected","ended","slap","taken"):return name+": I've made my choice. Have a good night."
    if choice=="talk":
        if now-s["last"]<3 and s["last"]!=0:return name+": Give me a moment."
        first=s["status"]=="new"
        s["last"]=now;s["trust"]=min(5,s["trust"]+1)
        if s["status"]=="new":s["status"]="met"
        b["pause"]=4;bot_emote(b,"wave",now);emote(p,"wave",now)
        if first: return name+": Hi! Nice to meet you. "+line
        replies={"Aisha":["How is your night going?","The coffee here is really good."],"Meera":["Have you explored the hill yet?","Tell me about your adventures."],"Priya":["My friends and I are having a great time.","The city looks lovely tonight."],"Tara":["Hey! This beat is amazing!","Are you enjoying the DJ?"],"Naina":["Nice chatting with you.","I like a good conversation."],"Riya":["Vikram is meeting me later.","I am enjoying the chai here."]}
        return name+": "+replies[name][s["trust"]%2]
    if choice=="date":
        if s["status"]!="met" or s["trust"]<2:return name+": Let's talk a little more first."
        if outcome!="open":
            s["status"]="taken" if outcome=="taken" else "rejected"
            return name+(": Sorry, I'm already with someone." if outcome=="taken" else ": No thanks, I'm not interested.")
        if p.wallet<60:return "You need ₹60 for this fictional date."
        p.wallet-=60;p.dates+=1;s["status"]="dated";s["trust"]=min(5,s["trust"]+1)
        emote(p,"heart",now,2);bot_emote(b,"heart",now,2)
        return name+": Coffee sounds great! Let's hang out."
    if choice=="propose":
        if p.companion:return "Say goodbye to your current companion first."
        if s["status"] not in ("met","dated"):return "Introduce yourself first."
        if outcome=="taken":
            s["status"]="taken";spawn_encounter(room,p,b,blocked,now)
            return name+": I'm with Vikram. He's coming over. You can explain and walk away."
        if outcome=="reject":
            s["status"]="rejected";bot_emote(b,"wave",now)
            return name+": I'm not interested, but have a nice night."
        if outcome=="boundary":
            if s["trust"]<threshold:
                s["status"]="slap";bot_emote(b,"slap",now);emote(p,"stumble",now)
                return name+": That's too forward! Please give me space."
            s["status"]="rejected";return name+": Thanks, but no."
        if s["status"]!="dated" or s["trust"]<threshold:return name+": Let's take it slow. Have a date first."
        s["status"]="accepted";p.companion=b["id"];p.relationship="accepted";b["partner"]=p.uid
        emote(p,"heart",now,2);bot_emote(b,"heart",now,2)
        return name+": Oh wow! Yes! You made my night. Let's walk around the city together!"
    if choice=="hangout" and b.get("partner")==p.uid:
        emote(p,"dance",now,3);bot_emote(b,"dance",now,3);p.hangouts+=1;return name+": This is fun!"
    return "That interaction is unavailable."
def fight_action(room,p,choice,now=None):
    now=time.monotonic() if now is None else now;e=p.encounter
    if not e:return "No active encounter."
    b=lookup(room,e["opponent"])
    if not b:finish_fight(room,p,"calm",now);return "Encounter ended."
    if choice=="calm":finish_fight(room,p,"calm",now);return "Vikram: Fair enough. No trouble tonight."
    if choice=="leave":finish_fight(room,p,"left",now);return "You walked away safely."
    if p.bike is not None:return "Dismount first."
    if choice=="fight" and e["stage"]=="challenge":
        e["stage"]="fight";e["expires"]=now+35;e["next_hit"]=now+1.5
        return "Arcade sparring started. Punch, block or walk away."
    if e["stage"]!="fight":return "Choose talk, leave or spar first."
    if choice=="block":
        e["guard_until"]=now+1.5;emote(p,"block",now,1.5);return "Guard up."
    if choice=="punch":
        if dist(p,b)>2.7:return "Too far away. Move closer."
        if now-e["last_hit"]<.7:return "Wait for the next move."
        p.yaw=math.atan2(b["x"]-p.x,b["z"]-p.z)
        e["last_hit"]=now;e["hp"]=max(0,e["hp"]-18);emote(p,"punch",now,.65);bot_emote(b,"stumble",now,.6)
        if e["hp"]==0:finish_fight(room,p,"won",now);return "You won the arcade fight. Vikram backs off."
        return "Hit landed."
    return "Unknown encounter action."
def move_bot(b,x,z,dt,blocked,speed):
    dx,dz=x-b["x"],z-b["z"];d=math.hypot(dx,dz)
    if d<.3:b["speed"]=0;return
    step=min(d,speed*dt);nx=b["x"]+dx/d*step;nz=b["z"]+dz/d*step
    if not blocked(nx,b["z"],.35):b["x"]=nx
    if not blocked(b["x"],nz,.35):b["z"]=nz
    b["yaw"]=math.atan2(dx,dz);b["speed"]=speed
def tick_social(room,dt,now,blocked):
    for p in room.players.values():
        if not p.connected:
            if p.companion:release(room,p)
            if p.encounter:finish_fight(room,p,"left",now)
            continue
        if p.companion:
            b=lookup(room,p.companion)
            if b:
                # Walking companions wait when the player rides, and can resume on foot nearby.
                if p.bike is not None:b["speed"]=0
                elif dist(p,b)>30:release(room,p)
                else:
                    dx=math.cos(p.yaw)*1.25-math.sin(p.yaw)*.55;dz=-math.sin(p.yaw)*1.25-math.cos(p.yaw)*.55
                    move_bot(b,p.x+dx,p.z+dz,dt,blocked,6.7 if p.speed>4 else 4.5)
            else:p.companion=None
        e=p.encounter
        if not e:continue
        b=lookup(room,e["opponent"])
        if not b or now>e["expires"] or dist(p,b)>25:finish_fight(room,p,"left",now);continue
        d=dist(p,b)
        if d>1.8:move_bot(b,p.x,p.z,dt,blocked,3.4 if e["stage"]=="fight" else 2.3)
        else:b["speed"]=0;b["yaw"]=math.atan2(p.x-b["x"],p.z-b["z"])
        if e["stage"]=="fight" and now>=e["next_hit"] and d<2.8:
            e["next_hit"]=now+1.55;bot_emote(b,"punch",now,.65)
            if now>e["guard_until"]:p.health=max(10,p.health-9);emote(p,"stumble",now,.6)
            if p.health<=10:finish_fight(room,p,"lost",now)
    for b in list(room.bots):
        if b.get("partner") and b["partner"] not in room.players:b["partner"]=None
        if b["id"].startswith("rival-") and not b.get("target") and b.get("emote_until",0)<now:room.bots.remove(b)
        elif b.get("target") and b["target"] not in room.players:room.bots.remove(b)
def public_social(p):
    e=p.encounter
    return dict(companion=p.companion,bonds={k:{"trust":v["trust"],"status":v["status"]} for k,v in p.bonds.items()},encounter=({"opponent":e["opponent"],"stage":e["stage"],"hp":e["hp"]} if e else None),fightResult=p.fight_result if time.monotonic()-p.fight_result_at<8 else "",fightsWon=p.fights_won,hangouts=p.hangouts)


def dialogue_choice(text):
    """Classify short typed dialogue locally, with no external LLM."""
    import re
    words=set(re.findall(r"[a-z]+",str(text).lower()[:160]))
    if words & {"bye","goodbye"}: return "end"
    if words & {"propose","proposal","marry","girlfriend"} or ("love" in words and "you" in words): return "propose"
    if words & {"date","coffee","chai"}: return "date"
    if words & {"dance","hangout"}: return "hangout"
    return "talk"
