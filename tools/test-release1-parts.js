const {test} = require("node:test");
const a = require("node:assert/strict");
const p = require("../app/js/release1-parts.js");
const snap = require("../app/release1-store-data.json");
test("parts snapshot contains the requested chains and unique source records",()=>{
  a.deepEqual([...new Set(snap.stores.map(s=>s.brand))].sort(),
    ["Ace Hardware","Home Depot","Lowe's","Meijer","Menards","Rural King","Walmart"]);
  a.equal(new Set(snap.stores.map(s=>s.osm)).size,snap.stores.length);
  a.ok(snap.stores.every(x=>x.lat>37.97&&x.lat<38.63&&x.lon> -86.11&&x.lon< -85.29));
  a.ok(snap.stores.some(x=>x.rental===true&&x.rentalSource));
});
test("opening times use Eastern time including both offsets",()=>{
  const hours="Mo-Sa 06:00-21:00; Su 08:00-20:00";
  a.deepEqual(p.availability(hours,new Date("2026-12-07T13:00Z")),{now:true,late:true});
  a.deepEqual(p.availability(hours,new Date("2026-12-07T10:30Z")),{now:false,late:true});
  a.deepEqual(p.availability(hours,new Date("2026-07-05T12:30Z")),{now:true,late:false});
  a.deepEqual(p.availability(hours,new Date("2026-12-08T02:00Z")),{now:false,late:true});
});
test("overnight and split hours work; complex or missing hours stay unknown",()=>{
  a.deepEqual(p.availability("Fr 19:00-02:00",new Date("2026-12-05T06:00Z")),{now:true,late:false});
  a.deepEqual(p.availability("Mo 08:00-11:00,12:00-17:00",new Date("2026-12-07T16:30Z")),{now:false,late:false});
  for(const s of ["Mo-Sa 08:00-19:00; PH off",null,"unknown","Mo 07:00-25:00","Mo 24:00-02:00"]){
    a.deepEqual(p.availability(s,new Date("2026-12-07T16:30Z")),{now:null,late:null});
  }
});
test("ranks by distance, excludes unknown attributes from filters",()=>{
  const stores=[
    {brand:"Meijer", lat:38.35,lon:-85.76,hours:null},
    {brand:"Lowe's", lat:38.13,lon:-85.76,hours:"24/7",rental:true},
    {brand:"Walmart", lat:38.26,lon:-85.76,hours:"24/7",rental:false},
    {brand:"Shop", lat:38.25,lon:-85.76,hours:"24/7",rental:true}
  ];
  const base=[38.25,-85.76], now=new Date("2026-12-07T16:30Z");
  a.deepEqual(p.ranked(stores,base,now).map(x=>x.brand),["Walmart","Meijer","Lowe's"]);
  a.deepEqual(p.ranked(stores,base,now,"now").map(x=>x.brand),["Walmart","Lowe's"]);
  a.deepEqual(p.ranked(stores,base,now,"rental").map(x=>x.brand),["Lowe's"]);
});
test("maps links select appropriate platform without sharing job or device location",()=>{
  const store = {brand:"Home Depot",lat:38.25,lon:-85.75};
  a.match(p.maps(store,"iPhone").primary,/^https:\/\/maps\.apple\.com\/\?daddr=38\.25,-85\.75/);
  a.match(p.maps(store,"Android").primary,/^geo:38\.25,-85\.75/);
  a.match(p.maps(store,"Windows").primary,/^https:\/\/www\.openstreetmap\.org/);
});
test("parts UI dictionaries cover each language",()=>{
  a.deepEqual(Object.keys(p.strings.en),Object.keys(p.strings.es));
  a.equal(p.strings.es.title,"Ir por materiales");
  a.doesNotMatch(JSON.stringify(p.strings),/—|\bAI\b/);
});
test("job area recognizes service towns and ZIPs without sending street addresses",()=>{
  a.equal(p.townFromText("Jeffersonville, IN 47130"),"jeffersonville");
  a.equal(p.townFromText("47111"),"charlestown");
  a.equal(p.townFromText("40222"),"louisville");
  a.equal(p.townFromText("Springfield"),"");
});
