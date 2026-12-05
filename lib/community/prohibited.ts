// Items Ayllo never lets anyone ask for or give away. Checked on the server for every
// conversation turn and every published listing, whatever the AI says.
// Tools whose names contain a banned word (glue gun, weed trimmer...) are allowed.
const harmless=/\b(glue|hot glue|nail|heat|staple|caulk|caulking|water|squirt|toy|paint|spray|massage|grease|label|price|temperature|thermometer)\s+guns?\b|\bweed\s+(whackers?|eaters?|killers?|trimmers?|pullers?)\b|\bpill\s+(organizers?|boxes|box)\b/g;
const banned=new RegExp("\\b("+[
  "guns?","handguns?","firearms?","pistols?","rifles?","shotguns?","revolvers?","ghost guns?","ar ?15s?","ak ?47s?","glocks?",
  "ammo","ammunition","bullets","cartridges? of ammo","magazines? for (a )?(gun|rifle|pistol)","silencers?","suppressors?",
  "bb guns?","pellet guns?","airsoft","paintball guns?","crossbows?","tasers?","stun guns?","stun batons?","pepper spray","mace spray",
  "brass knuckles","knuckle dusters?","switchblades?","butterfly knives","butterfly knife","machetes?","daggers?","swords?","combat knives","combat knife","throwing stars?","nunchucks?","batons?",
  "weapons?","explosives?","grenades?","bombs?","dynamite","fireworks?","gunpowder",
  "cocaine","crack cocaine","heroin","fentanyl","meth","methamphetamine","weed","marijuana","cannabis","edibles","thc","lsd","mdma","ecstasy","shrooms",
  "opioids?","oxycodone","oxy","percocet","xanax","adderall","prescription (drugs?|meds|medication|pills)","pills","medication",
  "alcohol","liquor","vodka","whiskey","tequila","cigarettes?","vapes?","nicotine","tobacco"
].join("|")+")\\b","i");
export function prohibitedItem(text:string):boolean{
  const value=String(text||"").toLowerCase().normalize("NFKC").replace(/[-_]/g," ");
  return banned.test(value.replace(harmless," "));
}
export const prohibitedMessage="Ayllo can't help with weapons, tasers, explosives, drugs, medication, alcohol or tobacco. What else can I help you find?";
