"""Server validated shared mission progression."""
import math
STEPS=[
 ("home","Gather the gang","Rest at the bachelor flat.","rest",25),
 ("ride","Midnight ride","Mount a motorcycle and ride 25 metres to Chai Corner.","ride",50),
 ("tea","Chai break","Park and order cutting chai.","chai",35),
 ("police","Police checkpoint","Park and show your documents.","documents",50),
 ("garage","Garage stop","Visit the mechanic and repair the bike.","repair",50),
 ("club","DJ night","Join the dance floor at Neon Club.","dance",75),
 ("cafe","Cafe date","Enjoy a coffee at the cafe, alone or with a companion.","coffee",50),
 ("forest","Midnight mystery","Investigate the sound at Haunted Grove.","explore",75),
 ("hill","Sunrise finale","Visit Sunrise Hill and light the bonfire.","bonfire",100)]
def current(room):
    if room.mission_index>=len(STEPS):return None
    key,title,description,action,reward=STEPS[room.mission_index]
    return dict(id=key,place="tea" if key=="ride" else key,title=title,description=description,action=action,reward=reward,index=room.mission_index,total=len(STEPS),progress=min(25,int(room.mission_ride)) if key=="ride" else None)
def advance(room,p,place,action):
    m=current(room)
    if room.phase!="playing" or not m or m["place"]!=place or m["action"]!=action:return False
    room.mission_index+=1;p.wallet+=m["reward"];p.helped+=1
    room.chat.append({"name":"City radio","text":"Mission complete: "+m["title"]+" · ₹"+str(m["reward"])+" earned!"})
    room.chat=room.chat[-30:]
    return True
def track_ride(room,p,distance):
    if room.mission_index!=1 or p.bike is None:return
    room.mission_ride+=max(0,distance)
    if room.mission_ride>=25 and math.hypot(p.x,p.z-36)<=8:advance(room,p,"tea","ride")
