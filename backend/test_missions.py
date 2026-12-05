from app import Room,Player,action
from missions import current,track_ride
def test_guided_night():
    r=Room("A","p",False,"night");r.phase="playing"
    p=Player("p","P","#fff");r.players[p.uid]=p
    assert current(r)["id"]=="home"
    action(r,p,"tea","chai");assert r.mission_index==0
    action(r,p,"home","rest");assert r.mission_index==1 and p.wallet==525
    p.bike=0;p.x=0;p.z=36;track_ride(r,p,24);assert r.mission_index==1
    track_ride(r,p,1);assert r.mission_index==2
    p.bike=None;action(r,p,"tea","chai");assert r.mission_index==3
    for place,x,z,choice in [("police",36,36,"documents"),("garage",-36,36,"repair"),("club",-36,0,"dance"),("cafe",36,0,"coffee"),("forest",0,-36,"explore"),("hill",36,-36,"bonfire")]:
        p.x,p.z=x,z;action(r,p,place,choice)
    assert current(r) is None and r.mission_index==9
