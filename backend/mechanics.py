"""Lightweight authoritative arcade simulation."""
import math

def approach(v,target,amount):
    return v+max(-amount,min(amount,target-v))

def step_player(p,dt,blocked,rain=False):
    x,z,sprint=p.move
    if p.bike is not None:
        if p.drive is None:
            length=math.hypot(x,z)
            if length>.01: p.yaw=math.atan2(x,z)
            throttle,steer,brake=min(1,length),0,False
        else: throttle,steer,brake=p.drive
        cap=5 if p.punctured else 19
        if rain: cap*=.8
        target=0 if brake else (cap*throttle if throttle>=0 else 4*throttle)
        p.speed=approach(p.speed,target,(18 if brake else 8 if throttle else 5)*dt)
        p.steer=approach(p.steer,steer,5*dt)
        if abs(p.speed)>.15:
            p.yaw=(p.yaw+p.steer*(1.75-min(abs(p.speed),19)*.035)*dt*(1 if p.speed>0 else -1))%(2*math.pi)
        p.vx=math.sin(p.yaw)*p.speed; p.vz=math.cos(p.yaw)*p.speed
        p.y=p.vy=0; p.jump=False
    else:
        norm=max(1,math.hypot(x,z)); cap=6.5 if sprint else 4.2
        p.vx=approach(p.vx,x/norm*cap,28*dt); p.vz=approach(p.vz,z/norm*cap,28*dt)
        p.speed=math.hypot(p.vx,p.vz)
        if p.speed>.15:
            delta=(math.atan2(p.vx,p.vz)-p.yaw+math.pi)%(2*math.pi)-math.pi
            p.yaw=(p.yaw+max(-12*dt,min(12*dt,delta)))%(2*math.pi)
        if p.jump and p.y<=.001: p.vy=4.6
        p.jump=False; p.vy-=12*dt; p.y=max(0,p.y+p.vy*dt)
        if p.y==0: p.vy=0
    dx,dz=p.vx*dt,p.vz*dt; radius=.7 if p.bike is not None else .35
    nx,nz=p.x,p.z; steps=max(1,math.ceil(max(abs(dx),abs(dz))/.25)); hit=False
    for _ in range(steps):
        if not blocked(nx+dx/steps,nz,radius): nx+=dx/steps
        else: p.vx=0; hit=True
        if not blocked(nx,nz+dz/steps,radius): nz+=dz/steps
        else: p.vz=0; hit=True
    if hit and p.bike is not None: p.speed*=.25
    p.distance+=math.hypot(nx-p.x,nz-p.z); p.x,p.z=nx,nz

def make_bots():
    specs=[
      ("Rohan","Night rider","#cf7548",[(0,-8),(0,-36),(36,-36),(36,0),(0,0)],"Chal bhai, chai peete hain!"),
      ("Kabir","Foodie","#638fb8",[(0,8),(0,36),(-36,36),(-36,0),(0,0)],"Chai corner has hot Maggi tonight."),
      ("Meera","Explorer","#bd7cad",[(36,-8),(36,36),(0,36),(0,0),(36,0)],"The hilltop is beautiful near sunrise."),
      ("Arjun","Mechanic friend","#79aa8a",[(-36,28),(-36,0),(0,0),(0,36),(-36,36)],"Need a repair? Visit the garage."),
      ("Aisha","Cafe host","#d997b1",[(34,2)],"Hi! Come over to the cafe to chat."),
      ("Raju","Chaiwala","#d6a35d",[(2,38)],"Ek cutting chai? Order at the stall."),
      ("Inspector","Police","#8194ad",[(38,34),(33,34)],"Keep your documents ready and ride safely."),
      ("DJ Dev","Club host","#976de0",[(-34,2)],"The dance floor is open!"),
      ("Nikhil","Camper","#8ab9a2",[(36,-34),(33,-34)],"Meet everyone at the bonfire for sunrise.")
    ]
    return [dict(id="npc-"+str(i),name=n,role=role,color=c,x=route[0][0],z=route[0][1],yaw=0,speed=0,line=line,route=route,index=1%len(route),pause=0) for i,(n,role,c,route,line) in enumerate(specs)]

def update_bots(bots,dt,blocked):
    for b in bots:
        if b["pause"]>0: b["pause"]-=dt; b["speed"]=0; continue
        route=b["route"]; tx,tz=route[b["index"]]
        dx,dz=tx-b["x"],tz-b["z"]; dist=math.hypot(dx,dz)
        if dist<.25:
            b["index"]=(b["index"]+1)%len(route); b["pause"]=1.8; b["speed"]=0; continue
        speed=min(2.1,dist/dt); nx=b["x"]+dx/dist*speed*dt; nz=b["z"]+dz/dist*speed*dt
        if blocked(nx,nz,.35):
            b["index"]=(b["index"]+1)%len(route); b["pause"]=.8; b["speed"]=0; continue
        b["x"],b["z"],b["yaw"],b["speed"]=nx,nz,math.atan2(dx,dz),speed
