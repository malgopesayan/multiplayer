import {readSound} from "./audio";
const women=new Set(["Aisha","Meera","Priya","Tara","Naina","Riya"]);
export function prepareVoice(){if("speechSynthesis" in window)window.speechSynthesis.getVoices()}
export function stopVoice(){if("speechSynthesis" in window)window.speechSynthesis.cancel()}
export function speakNPC(speaker:string,text:string){
 if(!("speechSynthesis" in window)||document.hidden)return;
 const settings=readSound();if(!settings.enabled||settings.voice===false||settings.volume<=0)return;
 try{
  const synth=window.speechSynthesis, female=women.has(speaker);
  const local=synth.getVoices().filter(v=>v.localService&&/^en(-|_)/i.test(v.lang));
  const hints=female?/female|zira|samantha|susan|heera|raveena|neerja|aria|jenny/i:/male|david|mark|ravi|daniel|george|guy|prabhat/i;
  const voice=local.find(v=>/en[-_]IN/i.test(v.lang)&&hints.test(v.name))||local.find(v=>hints.test(v.name))||local.find(v=>/en[-_]IN/i.test(v.lang))||local[0];
  const line=text.replace(/^[^:]{1,30}:\s*/,"").slice(0,220);
  if(!line)return;
  const u=new SpeechSynthesisUtterance(line);u.lang=voice?.lang||"en-IN";if(voice)u.voice=voice;
  u.pitch=female?1.12:.92;u.rate=speaker==="Tara"?1.08:.98;u.volume=Math.min(1,settings.volume*1.2);
  synth.cancel();synth.speak(u);
 }catch(e){console.warn("NPC speech unavailable",e)}
}
