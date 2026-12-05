from fastapi.testclient import TestClient
from app import app, Room, Player, action, mount, tick, blocked
import time

def test_game_rules():
    r=Room("ABC123","a",False,"night")
    p=Player("a","A","#fff",x=0,z=36)
    r.players[p.uid]=p
    assert "Chaiwala" in action(r,p,"tea","chai")
    assert p.wallet==485 and p.tea==1
    assert "disabled" in action(r,p,"tea","smoke")
    assert "closer" in action(r,p,"cafe","meet")
    p.x,p.z=-7,-5
    assert "mounted" in mount(r,p)
    r.phase="playing"; r.start=time.monotonic(); r.next_event=r.start+60
    p.move=(1,0,False); p.input_at=r.start
    tick(r,.05,r.start)
    assert p.x>-7 and r.bikes[0]["rider"]=="a"
    assert blocked(100,0)

def test_real_websocket_lobby():
    with TestClient(app) as client:
        a=client.post("/guest",json={"name":"A"}).json()
        b=client.post("/guest",json={"name":"B"}).json()
        def receive_type(ws,t):
            for _ in range(100):
                m=ws.receive_json()
                if m["type"]==t: return m
            raise AssertionError(t)
        headers={"origin":"http://localhost:5173"}
        with client.websocket_connect("/ws",headers=headers) as one:
            one.send_json({"type":"auth","token":a["token"]})
            receive_type(one,"auth_ok")
            one.send_json({"type":"create"})
            code=receive_type(one,"joined")["code"]
            with client.websocket_connect("/ws",headers=headers) as two:
                two.send_json({"type":"auth","token":b["token"]})
                receive_type(two,"auth_ok")
                two.send_json({"type":"join","code":code})
                receive_type(two,"joined")
                for _ in range(100):
                    state=receive_type(one,"state")
                    if len(state["players"])==2: break
                assert len(state["players"])==2
                two.send_json({"type":"ready"})
                for _ in range(100):
                    state=receive_type(one,"state")
                    if any(p["id"]==b["uid"] and p["ready"] for p in state["players"]): break
                one.send_json({"type":"start"})
                for _ in range(100):
                    state=receive_type(two,"state")
                    if state["phase"]=="playing": break
                assert state["phase"]=="playing"
                two.send_json({"type":"move","x":1,"z":0})
                for _ in range(100):
                    state=receive_type(one,"state")
                    if next(p for p in state["players"] if p["id"]==b["uid"])["x"]>2.0: break
                assert next(p for p in state["players"] if p["id"]==b["uid"])["x"]>2.0

def test_v2_physics_and_bots():
    from mechanics import step_player,make_bots,update_bots
    p=Player("a","A","#fff")
    p.move=(0,1,False); step_player(p,.05,blocked)
    assert 0<p.speed<4.2
    p.jump=True; step_player(p,.05,blocked); assert p.y>0
    p.bike=0; p.drive=(1,0,False); p.speed=0
    for _ in range(10): step_player(p,.05,blocked)
    assert 3<p.speed<5
    yaw=p.yaw; p.drive=(1,1,False); step_player(p,.05,blocked); assert p.yaw!=yaw
    speed=p.speed; p.drive=(0,0,True); step_player(p,.05,blocked); assert p.speed<speed
    bots=make_bots(); z=bots[0]["z"]; update_bots(bots,.05,blocked)
    assert len(bots)==9 and bots[0]["z"]!=z
