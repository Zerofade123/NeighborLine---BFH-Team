// Approximate centers of New York City neighborhoods, used only to compare a request's
// travel radius with a giver's neighborhood. Never stores or asks for a street address.
// Names outside this list still match, but only when both neighborhoods are spelled the same.
const places:Record<string,[number,number]>={
  "inwood":[40.8677,-73.9212],"washington heights":[40.8417,-73.9394],"hamilton heights":[40.8253,-73.9497],
  "harlem":[40.8116,-73.9465],"east harlem":[40.7957,-73.9389],"morningside heights":[40.8090,-73.9624],
  "upper west side":[40.7870,-73.9754],"upper east side":[40.7736,-73.9566],"midtown":[40.7549,-73.9840],
  "hells kitchen":[40.7638,-73.9918],"chelsea":[40.7465,-74.0014],"murray hill":[40.7479,-73.9757],
  "gramercy":[40.7368,-73.9845],"flatiron":[40.7410,-73.9897],"greenwich village":[40.7336,-74.0027],
  "west village":[40.7358,-74.0036],"east village":[40.7265,-73.9815],"soho":[40.7233,-74.0030],
  "lower east side":[40.7150,-73.9843],"chinatown":[40.7158,-73.9970],"tribeca":[40.7163,-74.0086],
  "financial district":[40.7075,-74.0113],"battery park city":[40.7115,-74.0156],
  "williamsburg":[40.7081,-73.9571],"greenpoint":[40.7305,-73.9515],"bushwick":[40.6944,-73.9213],
  "bedford stuyvesant":[40.6872,-73.9418],"bed stuy":[40.6872,-73.9418],"clinton hill":[40.6897,-73.9661],
  "fort greene":[40.6920,-73.9748],"downtown brooklyn":[40.6935,-73.9867],"brooklyn heights":[40.6960,-73.9936],
  "dumbo":[40.7033,-73.9881],"park slope":[40.6710,-73.9814],"prospect heights":[40.6775,-73.9692],
  "crown heights":[40.6694,-73.9422],"flatbush":[40.6409,-73.9624],"east flatbush":[40.6415,-73.9303],
  "sunset park":[40.6455,-74.0124],"bay ridge":[40.6264,-74.0299],"bensonhurst":[40.6047,-73.9937],
  "brownsville":[40.6627,-73.9087],"east new york":[40.6663,-73.8822],"canarsie":[40.6402,-73.9060],
  "coney island":[40.5755,-73.9707],"sheepshead bay":[40.5915,-73.9441],"red hook":[40.6754,-74.0090],
  "astoria":[40.7644,-73.9235],"long island city":[40.7447,-73.9485],"sunnyside":[40.7433,-73.9196],
  "woodside":[40.7454,-73.9055],"jackson heights":[40.7557,-73.8831],"elmhurst":[40.7365,-73.8780],
  "corona":[40.7450,-73.8621],"flushing":[40.7675,-73.8331],"forest hills":[40.7181,-73.8448],
  "rego park":[40.7256,-73.8625],"ridgewood":[40.7043,-73.9018],"jamaica":[40.7027,-73.7890],
  "bayside":[40.7685,-73.7771],"far rockaway":[40.6054,-73.7558],
  "mott haven":[40.8091,-73.9229],"south bronx":[40.8160,-73.9180],"hunts point":[40.8094,-73.8803],
  "morrisania":[40.8292,-73.9067],"highbridge":[40.8370,-73.9262],"concourse":[40.8270,-73.9230],
  "fordham":[40.8615,-73.8905],"belmont":[40.8557,-73.8885],"kingsbridge":[40.8784,-73.9049],
  "riverdale":[40.9006,-73.9065],"parkchester":[40.8382,-73.8608],"soundview":[40.8251,-73.8689],
  "pelham bay":[40.8510,-73.8303],"co op city":[40.8739,-73.8294],
  "st george":[40.6437,-74.0736],"stapleton":[40.6268,-74.0776],"new brighton":[40.6404,-74.0934],
  "port richmond":[40.6355,-74.1254],"great kills":[40.5543,-74.1563],"tottenville":[40.5121,-74.2405],
  // CUNY campuses (approximate). Students can use their campus as "My area" and meet in its public spaces.
  "bmcc":[40.7187,-74.0118],"hunter college":[40.7685,-73.9647],"city college":[40.8200,-73.9493],
  "baruch college":[40.7402,-73.9834],"john jay college":[40.7705,-73.9886],"cuny graduate center":[40.7486,-73.9840],
  "guttman community college":[40.7525,-73.9836],"city tech":[40.6955,-73.9874],"brooklyn college":[40.6311,-73.9524],
  "medgar evers college":[40.6665,-73.9571],"kingsborough community college":[40.5784,-73.9343],
  "queens college":[40.7366,-73.8170],"york college":[40.7010,-73.7960],"laguardia community college":[40.7440,-73.9350],
  "queensborough community college":[40.7537,-73.7579],"lehman college":[40.8730,-73.8946],
  "hostos community college":[40.8180,-73.9270],"bronx community college":[40.8576,-73.9133],
  "college of staten island":[40.6018,-74.1485]
};
// Common ways students write their campus.
const aliases:Record<string,string>={
  "borough of manhattan community college":"bmcc","bmcc cuny":"bmcc","hunter":"hunter college","ccny":"city college",
  "city college of new york":"city college","baruch":"baruch college","john jay":"john jay college","graduate center":"cuny graduate center",
  "guttman":"guttman community college","new york city college of technology":"city tech","citytech":"city tech",
  "brooklyn college cuny":"brooklyn college","medgar evers":"medgar evers college","kingsborough":"kingsborough community college",
  "kbcc":"kingsborough community college","queens college cuny":"queens college","york":"york college","laguardia":"laguardia community college",
  "lagcc":"laguardia community college","queensborough":"queensborough community college","qcc":"queensborough community college",
  "lehman":"lehman college","hostos":"hostos community college","bronx community":"bronx community college","bcc":"bronx community college",
  "csi":"college of staten island"
};
export const cunyCampuses=["bmcc","hunter college","city college","baruch college","john jay college","cuny graduate center","guttman community college","city tech","brooklyn college","medgar evers college","kingsborough community college","queens college","york college","laguardia community college","queensborough community college","lehman college","hostos community college","bronx community college","college of staten island"];
export function placeKey(value:string){
  const key=String(value||"").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g,"").replace(/[^a-z0-9 ]/g," ").replace(/\bsaint\b/g,"st").replace(/^the /,"").replace(/\s+/g," ").trim();
  if(places[key])return key;
  if(aliases[key])return aliases[key];
  // "Harlem, Manhattan" or "Astoria NY" still find the neighborhood.
  const short=key.replace(/( (nyc|ny|new york|manhattan|brooklyn|queens|the bronx|bronx|staten island|cuny))+$/,"").trim();
  return aliases[short]||short;
}
export const knownPlaces=Object.keys(places).filter(k=>k!=="bed stuy");
export function milesBetween(a:string,b:string):number|null{
  const p=places[placeKey(a)],q=places[placeKey(b)];
  if(!p||!q)return null;
  const rad=Math.PI/180,dLat=(q[0]-p[0])*rad,dLon=(q[1]-p[1])*rad;
  const h=Math.sin(dLat/2)**2+Math.cos(p[0]*rad)*Math.cos(q[0]*rad)*Math.sin(dLon/2)**2;
  return 3958.8*2*Math.asin(Math.sqrt(h));
}
export const radiusChoices=[0,1,3,5,10];
