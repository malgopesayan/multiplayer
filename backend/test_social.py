from app import Room,Player,blocked
from social import social_action,fight_action,tick_social

def setup(name):
    r=Room("TEST01","p",False,"free")
    b=next(b for b in r.bots if b["name"]==name)
    p=Player("p","P","#fff",x=b["x"],z=b["z"]);r.players[p.uid]=p
    return r,p,b

def test_date_and_companion():
    r,p,b=setup("Aisha")
    social_action(r,p,b["id"],"talk",blocked,10)
    social_action(r,p,b["id"],"talk",blocked,14)
    social_action(r,p,b["id"],"date",blocked,15)
    assert p.wallet==440 and p.dates==1
    social_action(r,p,b["id"],"propose",blocked,16)
    assert p.companion==b["id"] and b["partner"]==p.uid
    x=b["x"];tick_social(r,.1,17,blocked);assert b["x"]!=x
    social_action(r,p,b["id"],"end",blocked,18);assert not p.companion and not b["partner"]
def test_rejection_and_slap():
    for name,expected in [("Priya","rejected"),("Naina","slap")]:
        r,p,b=setup(name);social_action(r,p,b["id"],"talk",blocked,10)
        social_action(r,p,b["id"],"propose",blocked,14)
        assert p.bonds[b["id"]]["status"]==expected
        assert not p.companion and not p.encounter
        assert "choice" in social_action(r,p,b["id"],"propose",blocked,18)
def test_boyfriend_encounter_and_fight():
    r,p,b=setup("Riya");social_action(r,p,b["id"],"talk",blocked,10)
    social_action(r,p,b["id"],"propose",blocked,14)
    assert p.encounter and p.bonds[b["id"]]["status"]=="taken"
    rival=next(b for b in r.bots if b["id"]==p.encounter["opponent"])
    rival["x"],rival["z"]=p.x+1,p.z
    fight_action(r,p,"fight",15)
    fight_action(r,p,"block",16);tick_social(r,.05,16.6,blocked);assert p.health==100
    for i in range(6):fight_action(r,p,"punch",18+i)
    assert p.fights_won==1 and p.encounter is None
def test_deescalation():
    r,p,b=setup("Riya");social_action(r,p,b["id"],"talk",blocked,10);social_action(r,p,b["id"],"propose",blocked,14)
    fight_action(r,p,"calm",15);assert p.peaceful==1 and p.encounter is None


def test_dialogue_choice_and_greeting():
    from social import dialogue_choice
    assert dialogue_choice("Hi, how are you?")=="talk"
    assert dialogue_choice("Would you like coffee?")=="date"
    assert dialogue_choice("I love you")=="propose"
    r,p,b=setup("Aisha")
    assert "Hi!" in social_action(r,p,b["id"],"talk",blocked,10)
