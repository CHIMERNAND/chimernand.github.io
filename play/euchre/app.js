// Kitchen Table: Euchre — the app: screens, table, bots on a timer, coach, settings. Rules live in engine.js.
"use strict";
const E = window.Euchre;
const RED = new Set(["H","D"]);
const GLYPH = {S:"♠",C:"♣",D:"♦",H:"♥"};
const SUIT_NAME = E.SUIT_NAME;
const NAMES = ["You","West","North","East"];
const APP_VERSION = "1.4.0";
const LEVEL_NAME = {easy:"Easy",standard:"Standard",strong:"Strong"};
const K = { // localStorage keys — shared prefs match Five Hundred so one Settings change covers both games
  level:"euchre_level", coach:"kt_coach", sound:"kt_sound", haptics:"kt_haptics", suits:"kt_suits", felt:"kt_felt", text:"kt_text",
  rules:"euchre_rules", stats:"euchre_stats", welcomed:"euchre_welcomed", leftTip:"euchre_tip_left", save:"euchre_save",
  freeStrong:"five_hundred_free_strong", strongNudge:"euchre_strong_nudge" };
const LEGACY = { kt_coach:"euchre_coach", kt_sound:"euchre_sound", kt_haptics:"euchre_haptics", kt_suits:"five_hundred_suits", kt_felt:"euchre_felt",
  // Also accept the Five Hundred spellings so a choice in either game sticks.
  _coach:["five_hundred_coach"], _sound:["five_hundred_sound"], _haptics:["five_hundred_haptics"], _felt:["five_hundred_felt"], _text:["five_hundred_text"] };
const store = {
  get(k,d){ try{
      let v=localStorage.getItem(k); if(v!=null) return v;
      const leg=LEGACY[k]; if(leg){ v=localStorage.getItem(leg); if(v!=null){ localStorage.setItem(k,v); return v; } }
      const alt=LEGACY["_"+k.replace(/^kt_/,"")]; if(alt){ for(const a of alt){ v=localStorage.getItem(a); if(v!=null){ localStorage.setItem(k,v); return v; } } }
      return d;
    }catch(e){ return d; } },
  set(k,v){ try{ localStorage.setItem(k,v);
      // Keep the Five Hundred keys in sync so both homes stay matched.
      if(k==="kt_sound") localStorage.setItem("five_hundred_sound",v);
      if(k==="kt_haptics") localStorage.setItem("five_hundred_haptics",v);
      if(k==="kt_suits") localStorage.setItem("five_hundred_suits",v);
      if(k==="kt_coach") localStorage.setItem("five_hundred_coach",v);
      if(k==="kt_felt") localStorage.setItem("five_hundred_felt",v);
      if(k==="kt_text") localStorage.setItem("five_hundred_text",v);
    }catch(e){} },
  json(k,d){ try{ const v=JSON.parse(localStorage.getItem(k)); return v==null?d:v; }catch(e){ return d; } },
  del(k){ try{ localStorage.removeItem(k); }catch(e){} }
};
const fxOn = k => store.get(k,"1")!=="0";
const coachOn = () => store.get(K.coach,"1")!=="0";
const suitsFour = () => store.get(K.suits,"two")==="four";
const TEXT_SIZES={normal:1,larger:1.25,largest:1.5};
function textPref(){ const v=store.get(K.text,"normal"); return Object.hasOwn(TEXT_SIZES,v)?v:"normal"; }
// Full Table: same product and entitlement key as Five Hundred.
const STORE_PRODUCT_ID = "com.drewclarke.fivehundred.fulltable";
const OWNED_KEY = "five_hundred_owned";
const FREE_STRONG_KEY = K.freeStrong;
function flagOn(k){ return store.get(k,"0")==="1"; }
function flagSet(k){ store.set(k,"1"); }
function isClip(){ try{ return window.KT_CLIP===true; }catch(e){ return false; } }
function isSite(){ try{ return window.KT_SITE===true; }catch(e){ return false; } }
const APP_STORE_URL="https://apps.apple.com/app/id6827233529";
const DEVELOPER_URL="https://apps.apple.com/developer/andrew-clarke/id6819444998";
function openOut(url){ try{ window.location.href=url; }catch(e){} }
// Ask for an App Store rating after any won, offline game that is not a practice game, starting with the player's first win (Drew, 2026-12-21). At most once every 60 days, never in the Clip, on the website, or for a practice-game win.
// Call this only just after a win. kt_review_wins still counts real wins across both games.
function ktMaybeAskReview(){
  try{
    if(isClip()||isSite()||state.practice) return false;
    const wins=(Number(localStorage.getItem("kt_review_wins"))||0)+1;
    localStorage.setItem("kt_review_wins",String(wins));
    const last=Number(localStorage.getItem("kt_review_last"))||0;
    if(Date.now()-last<60*86400000) return false;
    const P=nativePlugin("KTNative"); if(!P||typeof P.requestReview!=="function") return false;
    setTimeout(()=>{ try{ const r=P.requestReview(); if(r&&r.catch) r.catch(()=>{}); }catch(e){} }, window.__ktReviewDelay!=null?window.__ktReviewDelay:2500);
    localStorage.setItem("kt_review_last",String(Date.now()));
    return true;
  }catch(e){ return false; }
}
window.__ktMaybeAskReview=ktMaybeAskReview;

// Ads (Drew, 2026-12-21): one full-screen ad between bot games for players who do not own Full Table.
// Nothing shows until the iPhone app ships a KTAds plugin: without it ktAdsLive() is false and every
// "no ads" line in the app stays true. The first KT_AD_FREE_GAMES finished real games are ad-free
// (kt_ad_games counts both games together). Never mid-hand, in a practice game, in the Clip or on the website.
const KT_AD_FREE_GAMES=3;
function ktAdsPlugin(){ try{ if(isClip()||isSite()) return null; const P=nativePlugin("KTAds"); return P&&typeof P.showInterstitial==="function"?P:null; }catch(e){ return null; } }
function ktAdsLive(){ return !!ktAdsPlugin(); }
// Ads only for players the App Store has told us do not own Full Table. Unknown ownership means no ad.
function ktAdsOn(){ return ktAdsLive()&&storeAvailable()&&state.owned===false; }
// Call once for each finished real game (not practice).
function ktAdGameDone(){ try{ const n=(Number(localStorage.getItem("kt_ad_games"))||0)+1; localStorage.setItem("kt_ad_games",String(n)); if(n>=KT_AD_FREE_GAMES) localStorage.setItem("kt_ad_due","1"); if(n>=KT_AD_FREE_GAMES-1) ktAdPrepare(); }catch(e){} }
// Get an ad ready ahead of time, one game before the first is due. The iPhone side asks Google whether this player
// needs a consent message (EU, UK, Switzerland), shows it if so, then loads the ad. Never for Full Table owners.
let ktAdChoices=false;
function ktAdPrepare(){ try{ const P=ktAdsOn()?ktAdsPlugin():null; if(!P||typeof P.prepare!=="function") return; const r=P.prepare(); if(r&&r.then) r.then(()=>{ try{ const q=typeof P.privacyOptionsRequired==="function"?P.privacyOptionsRequired():null; if(q&&q.then) q.then(v=>{ ktAdChoices=!!(v&&v.required); },()=>{}); }catch(e){} },()=>{}); }catch(e){} }
function ktAdPrepareIfDue(){ try{ if((Number(localStorage.getItem("kt_ad_games"))||0)>=KT_AD_FREE_GAMES-1) ktAdPrepare(); }catch(e){} }
// "Ad choices" in the Privacy sheet, only where Google says the player must be able to change the consent answer.
function ktAdChoiceButtons(){ const P=ktAdChoices&&ktAdsOn()?ktAdsPlugin():null; return P&&typeof P.showPrivacyOptions==="function"?[{ label:"Ad choices", run:()=>{ try{ const r=P.showPrivacyOptions(); if(r&&r.catch) r.catch(()=>{}); }catch(e){} } }]:[]; }
// Run fn (start the next bot game), showing one ad first when one is due. fn always runs exactly once.
function ktAdThen(fn){
  let due=false; try{ due=localStorage.getItem("kt_ad_due")==="1"; }catch(e){}
  const P=due&&ktAdsOn()?ktAdsPlugin():null;
  if(!P) return fn();
  try{ localStorage.removeItem("kt_ad_due"); }catch(e){}
  let done=false; const go=()=>{ if(done) return; done=true; fn(); };
  setTimeout(go, window.__ktAdTimeout!=null?window.__ktAdTimeout:60000);
  // No ad was loaded: the game starts at once and the ad stays due for the next new game.
  const miss=v=>{ if(v&&v.shown===false){ try{ localStorage.setItem("kt_ad_due","1"); }catch(e){} } go(); };
  try{ const r=P.showInterstitial(); if(r&&r.then) r.then(miss,go); else go(); }catch(e){ go(); }
}
window.__ktAds={ live:ktAdsLive, on:ktAdsOn, gameDone:ktAdGameDone, then:ktAdThen, prepare:ktAdPrepare, choices:()=>ktAdChoices, list:r=>fullTableList(r), setOwned:v=>{ state.owned=v; } };
let _NP = null;
function np(){ try{ if(!_NP){ const c=window.Capacitor; if(c&&c.isNativePlatform&&c.isNativePlatform()&&!(c.isPluginAvailable&&!c.isPluginAvailable("NativePurchases"))) _NP=ktCapPlugin(c,"NativePurchases"); } }catch(e){} return _NP; }
function storeAvailable(){ return !isClip()&&!isSite()&&!!STORE_PRODUCT_ID&&!!np(); }
function isUnlocked(){ return !isClip()&&!isSite()&&(!storeAvailable()||state.owned===true); }
function strongTrialLeft(){ return !isUnlocked()&&!isClip()&&!flagOn(FREE_STRONG_KEY); }
async function refreshEntitlement(){
  if(!storeAvailable()) return;
  let own;
  try{ const r=await np().getPurchases({productType:"inapp",onlyCurrentEntitlements:true}); own=((r&&r.purchases)||[]).some(p=>p.productIdentifier===STORE_PRODUCT_ID); }catch(e){ return; }
  try{ localStorage.setItem(OWNED_KEY, own?"1":"0"); }catch(e){}
  if(own===false) ktAdPrepareIfDue();
  if(state.owned!==own){ state.owned=own; render(); }
}
// The Full Table benefits as one short list, the same as Five Hundred's sheet. The one that matches why the sheet opened goes first, in bold.
function fullTableList(reason){
  const L=[["strong","Strong and Pro bots. Pro remembers how you bid."],["rules","Six more rule sets: American, Australian, Canadian, Minnesota, Ohio and New Zealand."],["host","Host online tables. Friends always join free."],["match","Find a table with strangers after your first three free games."],["felt","Three more table colours, in both games."],["euchre","Euchre: the Strong bots. Easy and Standard stay free."]];
  if(ktAdsLive()) L.unshift(["ads","No ads between games."]);
  const i=L.findIndex(x=>x[0]===reason), a=i>=0?[L[i]].concat(L.filter((x,j)=>j!==i)):L;
  return '<ul class="ft-list">'+a.map((x,j)=>"<li>"+(i>=0&&j===0?"<b>"+esc(x[1])+"</b>":esc(x[1]))+"</li>").join("")+"</ul>";
}
// ---- App Clip (mobile/ios/App/AppClip). Same page; the clip sets window.KT_CLIP before it loads. It joins friends'
// tables and plays free bots, and leaves Full Table and Sign in with Apple to the full app — the same sheet and
// Apple banner ("Get the app") as Five Hundred, never a purchase from inside the Clip.
function clipFullApp(reason){
  const why=reason==="host"?"Hosting a table is part of Full Table, in the full app.":reason==="strong"||reason==="euchre"?"Strong bots are part of Full Table in the full app.":reason==="felt"?"More table colours come with Full Table, in the full app.":reason==="match"?"Find a table is in the full app. Friends' invite codes still work here.":"Get the full app to keep your games, host your own tables and earn Game Center achievements.";
  appSheet("Euchre",[why,"Friends always join tables free."],[{label:"Get the app",primary:true,run:()=>clipOverlay(true)},{label:"Not now"}]);
}
let clipShown=false;
function clipOverlay(force){ if(!isClip()||(clipShown&&!force)) return; clipShown=true; const P=nativePlugin("AppClip");
  try{ const q=P&&typeof P.showFullApp==="function"?P.showFullApp():null; if(q&&q.catch) q.catch(()=>openOut(APP_STORE_URL)); else if(!q) openOut(APP_STORE_URL); }catch(e){ openOut(APP_STORE_URL); } }
async function showPaywall(then,reason,again){
  if(isClip()) return clipFullApp(reason);
  if(isSite()){
    // The same words as siteFullApp in Five Hundred.
    const why=reason==="host"?"Hosting a table after your free first game is part of Full Table in the iPhone app."
      :reason==="felt"?"More table colours come with Full Table in the iPhone app."
      :reason==="match"?"Full Table unlocks Strong and Pro bots, six more rule sets, hosting tables and Euchre's Strong bots — in the iPhone app."
      :"Euchre's Strong bots are part of Full Table in the iPhone app.";
    appSheet("Full Table",[
      why,
      "Easy and Standard bots, Learn to Play, and joining a friend's table stay free here."
    ],[{label:"Get the app",primary:true,run:()=>openOut(APP_STORE_URL)},{label:"Not now"}]);
    return;
  }
  const P=np(); if(!P){ if(then) then(); return; }
  let price="";
  try{ const r=await Promise.race([P.getProduct({productIdentifier:STORE_PRODUCT_ID,productType:"inapp"}), new Promise((_,j)=>setTimeout(j,2000))]); const p=(r&&r.product)||{}; price=p.priceString||""; }catch(e){}
  if(isUnlocked()){ if(then) then(); return; }
  appSheet("Full Table",[
    {html:fullTableList(reason)},
    ...(again?["Nothing was charged. If Apple just asked you to sign in, tap Unlock again."]:[]),
    ktAdsLive()?(price?"One purchase of "+price+". No subscription, and no ads once it is yours.":"One purchase, no subscription, and no ads once it is yours. The App Store shows the price before you confirm."):(price?"One purchase of "+price+". No subscription, no ads.":"One purchase, no subscription, no ads. The App Store shows the price before you confirm.")
  ],[
    { label:price?"Unlock — "+price:"Unlock Full Table", primary:true, run:async()=>{
        try{ await P.purchaseProduct({productIdentifier:STORE_PRODUCT_ID,productType:"inapp"}); }catch(e){ if(!/cancel/i.test(String((e&&e.message)||e))) appAlert("The purchase didn't go through. You have not been charged."); else if(!isUnlocked()) showPaywall(then,reason,true); return; }
        await refreshEntitlement(); if(isUnlocked()&&then) then();
      } },
    { label:"Restore Purchases", run:async()=>{ try{ await P.restorePurchases(); }catch(e){ appAlert("Couldn't restore purchases right now."); return; } await refreshEntitlement(); if(isUnlocked()&&then) then(); else appAlert("No previous purchase found for this Apple account."); } },
    { label:"Not now" }
  ]);
}
// The house rules in a few words, for Home and the welcome ("stick the dealer, going alone, game to 10").
function houseLine(){ const o=houseRules(); return [o.stickDealer?"stick the dealer":"the dealer may pass", o.alone?"going alone":"no going alone", o.deck===32?"32 cards":"", "game to "+o.target].filter(Boolean).join(", "); }
function houseRules(){ const r=store.json(K.rules,{}); return E.opts({target:[5,7,10,11].includes(r.target)?r.target:10, stickDealer:r.stickDealer!==false, alone:r.alone!==false,
  deck:r.deck===32?32:24, canadianLoner:r.canadianLoner===true, defendAlone:r.defendAlone===true}); }
function saveRules(o){ store.set(K.rules, JSON.stringify({target:o.target, stickDealer:o.stickDealer, alone:o.alone, deck:o.deck, canadianLoner:o.canadianLoner, defendAlone:o.defendAlone})); }

const state = { screen:"home", homeMode:null, owned:null, trial:false, strongNudge:false, aiLevel:["easy","standard","strong"].includes(store.get(K.level))?store.get(K.level):"standard",
  practice:false, g:null, selected:[], alone:false, undo:[], token:0, timer:null, bubble:null, statsDone:null,
  server:null, mySeat:null, netInfo:null, netVersion:-1 };
state.owned = (()=>{ try{ const v=localStorage.getItem(OWNED_KEY); return v==="1"?true:v==="0"?false:null; }catch(e){ return null; } })();
try{ if(storeAvailable()){ refreshEntitlement(); const l=np().addListener("transactionUpdated",()=>{refreshEntitlement()}); if(l&&l.catch) l.catch(()=>{}); } }catch(e){}


// ---- Small helpers ---------------------------------------------------------------------------------------------
function esc(s){ return String(s??"").replace(/[&<>"']/g, c => "&#"+c.charCodeAt(0)+";"); }
function who(seat,you,they){ return seat===0?"You "+you:NAMES[seat]+" "+they; }
function teamName(k){ return k===0?"You & North":"East & West"; }
function shortTeam(k){ return k===0?"Us":"Them"; }
function suitWord(s){ return SUIT_NAME[s].toLowerCase(); }
function cardText(c,t){ return E.RANK_NAME[c.r]+" of "+SUIT_NAME[c.s]; }
function announce(m){ const el=document.getElementById("sr-status"); if(!el) return; el.textContent=""; setTimeout(()=>{ el.textContent=m; },30); }
function reduceMotion(){ try{ return matchMedia("(prefers-reduced-motion: reduce)").matches; }catch(e){ return false; } }
function actor(g){ return !g?-1:g.phase==="deal"?g.dealer:g.phase==="discard"?g.dealer:(g.phase==="order"||g.phase==="call"||g.phase==="defend"||g.phase==="play")?g.turn:-1; }
const FAST=/[?&]fast\b/.test(location.search); // tests: quick bots
function botDelay(){ return FAST?40:reduceMotion()?250:650; }
function undoAllowed(){ return !state.server&&!state.daily&&(state.practice||state.aiLevel==="easy"); }
function coachShown(){ return !state.server&&(state.practice||coachOn()); }
function appAlert(msg){ appSheet("",[msg],[{label:"OK",primary:true}]); }
// Bridge for net.js (online tables).
window.__euchreApp={ get BOT_FACE(){ return BOT_FACE; }, gnPanelHtml, gnWaitingHtml, APP_VERSION, state, E, render, act, startGame, houseRules, appSheet, appAlert, appConfirm, announce, showPaywall, clipFullApp, clipOverlay, isUnlocked, isClip, isSite, nativePlugin, nativeCap };

// ---- Sound and haptics (same voice as Five Hundred) -------------------------------------------------------------
let _H=null,_ac=null,_mg=null;
function nativeCap(){ try{ const c=window.Capacitor; return c&&c.isNativePlatform&&c.isNativePlatform()?c:null; }catch(e){ return null; } }
// On a real iPhone the page has no Capacitor script of its own, so window.Capacitor comes only from the native bridge.
// That bridge puts each plugin at Capacitor.Plugins.<Name> and has no registerPlugin(). Use registerPlugin when a
// Capacitor script (or a test stub) provides it, else the bridge's own object. Without this every plugin looked missing.
function ktCapPlugin(c,name){ if(typeof c.registerPlugin==="function") return c.registerPlugin(name)||null; return (c.Plugins&&c.Plugins[name])||null; }
function nativePlugin(name){ const c=nativeCap(); try{ if(c&&!(c.isPluginAvailable&&!c.isPluginAvailable(name))) return ktCapPlugin(c,name); }catch(e){} return null; }
function haptic(kind,style){ if(!fxOn(K.haptics)) return; try{ if(!_H) _H=nativePlugin("Haptics"); if(!_H) return; const p=kind==="n"?_H.notification({type:style}):_H.impact({style}); if(p&&p.catch) p.catch(()=>{}); }catch(e){} }
function unlockAudio(){ if(_ac) return; try{ const A=window.AudioContext||window.webkitAudioContext; if(!A) return; _ac=new A(); _mg=_ac.createGain(); _mg.gain.value=.18; _mg.connect(_ac.destination); const p=_ac.resume&&_ac.resume(); if(p&&p.catch) p.catch(()=>{}); }catch(e){ _ac=null; } }
// Card sounds: all made in code, nothing fetched. Every sound ramps from and to zero (no clicks); one shared noise buffer per context.
function nbuf(){if(!_ac._nb){const n=Math.ceil(_ac.sampleRate*1.2),b=_ac.createBuffer(1,n,_ac.sampleRate),a=b.getChannelData(0);for(let i=0;i<n;i++)a[i]=Math.random()*2-1;_ac._nb=b}return _ac._nb}
function env(g,t,v,att,d){g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+att);g.gain.exponentialRampToValueAtTime(.001,t+d);g.gain.linearRampToValueAtTime(0,t+d+.008)}
function tone(type,f,at,d,v){const o=_ac.createOscillator(),g=_ac.createGain(),t=_ac.currentTime+at;o.type=type;o.frequency.value=f;env(g,t,v,.008,d);o.connect(g);g.connect(_mg);o.start(t);o.stop(t+d+.02)}
// Filtered noise burst: bandpass or lowpass at f (sweeping to f2 if given), peak v, attack a, length d.
function puff(type,f,f2,q,at,d,v,a){const s=_ac.createBufferSource(),fl=_ac.createBiquadFilter(),g=_ac.createGain(),t=_ac.currentTime+at;s.buffer=nbuf();s.loop=true;fl.type=type;fl.Q.value=q;fl.frequency.setValueAtTime(f,t);if(f2)fl.frequency.exponentialRampToValueAtTime(f2,t+d);env(g,t,v,a,d);s.connect(fl);fl.connect(g);g.connect(_mg);s.start(t,Math.random()*.5);s.stop(t+d+.02)}
function sound(name,at,other){if(!_ac||!fxOn(K.sound))return;at=at||0;
  try{const r=1+(Math.random()-.5)*.16;
    if(name==="card"){const k=other?.7:1,p=r*(other?.92:1);puff("bandpass",3000*p,0,.8,at,.085,.7*k,.008);tone("sine",150*p,at,.04,.4*k)}
    else if(name==="slide")puff("lowpass",3200,450,.5,at,.27,.9,.04);
    else if(name==="shuffle"){const n=12;for(let i=0;i<n;i++){const x=i/(n-1);puff("bandpass",2600+Math.random()*1800,0,1,at+.52*(x+.6*Math.sin(2*Math.PI*x)/(2*Math.PI)),.016,.45+Math.random()*.2,.008)}
      puff("bandpass",700,1700,.6,at+.55,.2,.7,.07)}
    else if(name==="win"){tone("sine",660,at,.12,.8);tone("sine",880,at+.1,.16,.8)}
    else if(name==="buzz")tone("triangle",110,at,.08,.8);
    else if(name==="jingle"||name==="sad"){(name==="jingle"?[523,659,784]:[392,330,262]).forEach((x,i)=>tone("sine",x,at+i*.12,.18,.8))}}catch(e){}}
function fx(name,mine){ try{ switch(name){ case"play": sound("card",0,!mine); if(mine) haptic("i","LIGHT"); break; case"turn": haptic("i","LIGHT"); break;
  case"trickWin": haptic("n","SUCCESS"); sound("win",.26); break; case"slide": sound("slide"); break; case"illegal": haptic("n","ERROR"); sound("buzz"); break;
  case"gameWin": haptic("n","SUCCESS"); sound("jingle"); break; case"gameLose": haptic("n","WARNING"); sound("sad"); break; case"deal": sound("shuffle"); haptic("i","MEDIUM"); break;
  case"fete": haptic("n","SUCCESS"); break; } }catch(e){} }
// Confetti for a win, in the same colours as Five Hundred. Nothing is drawn when Reduce Motion is on.
function fete(big){
  try{
    if(reduceMotion()||typeof document==="undefined"||!document.createElement||typeof requestAnimationFrame!=="function") return;
    const old=document.getElementById("fete"); if(old) old.remove();
    const c=document.createElement("canvas"); c.id="fete"; c.setAttribute("aria-hidden","true"); document.body.appendChild(c);
    const W=c.width=innerWidth, H=c.height=innerHeight, g=c.getContext("2d"); if(!g){ c.remove(); return; }
    const cols=["#e7d7bc","#c9a24a","#f4f7f4","#e46a6f","#9fd3c7"], n=big?110:50, ps=[];
    for(let i=0;i<n;i++) ps.push({x:W/2+(Math.random()-.5)*W*.5,y:H*.42,vx:(Math.random()-.5)*9,vy:-6-Math.random()*8,w:6+Math.random()*6,h:4+Math.random()*5,r:Math.random()*6.28,vr:(Math.random()-.5)*.3,c:cols[i%cols.length]});
    const t0=performance.now(), dur=big?2600:1600;
    const tick=t=>{ const p=(t-t0)/dur; g.clearRect(0,0,W,H); if(p>=1||!document.contains(c)){ c.remove(); return; }
      g.globalAlpha=p<.75?1:1-(p-.75)/.25;
      for(const q of ps){ q.vy+=.28; q.vx*=.99; q.x+=q.vx; q.y+=q.vy; q.r+=q.vr; g.save(); g.translate(q.x,q.y); g.rotate(q.r); g.fillStyle=q.c; g.fillRect(-q.w/2,-q.h/2,q.w,q.h*Math.abs(Math.cos(q.r*2))+1); g.restore(); }
      requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }catch(e){}
}

// ---- Native glass buttons (iOS 26), same plugin contract as Five Hundred ----------------------------------------
const NATIVE_BUTTONS = true;
const nb={p:undefined,shown:"",listening:false,
  plugin(){ if(this.p===undefined){ const P=nativePlugin("GlassButtons"); this.p=P&&typeof P.show==="function"&&typeof P.hide==="function"?P:null; } return this.p; },
  listen(){ if(this.listening) return; const P=this.plugin(); if(!P||typeof P.addListener!=="function") return; this.listening=true;
    try{ const l=P.addListener("tap",e=>{ const el=e&&e.id?document.getElementById(e.id):null; if(el&&el.classList.contains("nb-hidden")) el.click(); }); if(l&&l.catch) l.catch(()=>{}); }catch(e){} },
  specs(){ const out=[]; if(document.querySelector("[role=dialog]")) return out;
    for(const [id,symbol,text,label,corner] of [["menu","line.3.horizontal","","Game menu",12],["nav-home","chevron.left","Home","Back to Home",22]]){
      const el=document.getElementById(id); if(!el) continue; const r=el.getBoundingClientRect(); if(!r.width||!r.height) continue;
      out.push({id,symbol,text,label,corner,x:Math.round(r.left),y:Math.round(r.top),w:Math.round(r.width),h:Math.round(r.height)}); }
    return out; },
  sync(){ if(isClip()&&state.server&&state.g&&state.g.phase==="over") clipOverlay(); const P=this.plugin(); if(!P||!NATIVE_BUTTONS) return;
    try{ this.listen(); const specs=this.specs(), ids=new Set(specs.map(s=>s.id));
      document.querySelectorAll("#menu, #nav-home").forEach(el=>el.classList.toggle("nb-hidden",ids.has(el.id)));
      const key=JSON.stringify(specs); if(key===this.shown) return; this.shown=key;
      const q=specs.length?P.show({buttons:specs}):P.hide(); if(q&&q.catch) q.catch(()=>{}); }catch(e){} } };

// ---- Cards -----------------------------------------------------------------------------------------------------
const PIPS={7:[[0,0],[100,0],[50,25],[0,50],[100,50],[0,100],[100,100]],8:[[0,0],[100,0],[50,25],[0,50],[100,50],[50,75],[0,100],[100,100]],
  9:[[0,0],[100,0],[0,33],[100,33],[50,50],[0,67],[100,67],[0,100],[100,100]],10:[[0,0],[100,0],[50,17],[0,33],[100,33],[0,67],[100,67],[50,83],[0,100],[100,100]]};
const CROWN='<svg class="crown" viewBox="0 0 24 14" aria-hidden="true"><path d="M2 13h20l1.5-10-6 4.5L12 0 6.5 7.5.5 3z" fill="#c9a24a" stroke="#8a6a22" stroke-width=".8" stroke-linejoin="round"/><circle cx="12" cy="1.6" r="1.4" fill="#e8c98a"/></svg>';
function faceHtml(c,g){
  if(c.r==="J"||c.r==="Q"||c.r==="K") return `<span class="face court" aria-hidden="true"><span class="frame">${c.r==="J"?"":CROWN}<b>${c.r}</b><span class="cs">${g}</span></span></span>`;
  if(c.r==="A") return `<span class="face ace" aria-hidden="true">${g}</span>`;
  const L=PIPS[+c.r]; if(!L) return "";
  return `<span class="face pips" aria-hidden="true">${L.map(([x,y])=>`<i style="left:${x}%;top:${y}%"${y>50?' class="u"':""}>${g}</i>`).join("")}</span>`;
}
function trumpNow(){ const g=state.g; return g&&g.trump||null; }
function cardEl(c,extra,a,st){
  const t=trumpNow(), b=E.bower(c,t); a=a===undefined?'role="img"':a;
  // The left bower keeps its own suit on the card and gets an outlined "Left" tag; the right bower's tag is solid.
  const g=GLYPH[c.s];
  return `<div class="card ${RED.has(c.s)?"red":""} ${b?"bower":""} suit-${c.s} ${extra||""}" data-id="${esc(c.id)}"${st?` style="${st}"`:""} ${a}${a.includes("aria-hidden")?"":` aria-label="${esc(E.cardName(c,t))}"`}>${esc(c.r)}<div>${g}</div>${b?`<div class="tag ${b.toLowerCase()}">${b}</div>`:""}<span class="pip" aria-hidden="true">${g}</span>${faceHtml(c,g)}<span class="idx2" aria-hidden="true">${esc(c.r)}<br>${g}</span></div>`;
}
let newCards=new Map();
function handHtml(seat){
  const g=state.g, cards=g.hands[seat], t=g.trump, mineTurn=actor(g)===seat&&seat===0;
  const lead=g.phase==="play"&&g.trick.length?E.suitOf(g.trick[0].card,t):null;
  const ok=g.phase==="play"&&mineTurn&&g.trick.length<E.trickSize(g)?E.legal(cards,lead,t):null;
  const picking=g.phase==="discard"&&mineTurn;
  let prev=""; return cards.map(c=>{ const grp=E.suitOf(c,t); const gap=prev&&grp!==prev?" gap":""; prev=grp;
    const bad=ok&&!ok.some(x=>x.id===c.id)?" bad":"";
    const a=picking?`role="button" tabindex="0" aria-pressed="${state.selected.includes(c.id)}"`:ok&&!bad?'role="button" tabindex="0"':'role="button" aria-disabled="true"';
    const nw=newCards.has(c.id), fresh=picking&&c.id===g.up.id;
    return cardEl(c,gap+(state.selected.includes(c.id)?" sel":"")+bad+(nw?" in":"")+(fresh?" fresh":""),a,nw?`--i:${newCards.get(c.id)}`:""); }).join("");
}
function layoutHand(){
  try{ document.querySelectorAll(".seat.me .hrow").forEach(r=>{ const cs=[...r.children].filter(e=>e.classList.contains("card")); if(!cs.length) return; cs.forEach(c=>c.style.marginLeft="");
    const W=(r.closest(".fan")||r).clientWidth, cw=cs[0].offsetWidth; if(cs.length<2||!W||!cw) return;
    const step=Math.min(cw+6,(W-cw)/(cs.length-1)); r.classList.toggle("tight",step<cw*.8); cs.forEach((c,i)=>{ if(i) c.style.marginLeft=(step-cw)+"px"; }); }); }catch(e){}
}

// ---- Stats -----------------------------------------------------------------------------------------------------
function statsDefault(){ return {v:1,games:0,wins:0,hands:0,called:0,made:0,euchred:0,euchredThem:0,alone:0,aloneMarch:0,streak:0,bestStreak:0,byLevel:{}}; }
function loadStats(){ return Object.assign(statsDefault(), store.json(K.stats,{})); }
function saveStats(s){ store.set(K.stats, JSON.stringify(s)); }
function statsHand(last){ if(state.practice||!last||last.thrownIn) return; const s=loadStats(); s.hands++;
  if(last.maker===0){ s.called++; if(last.made) s.made++; else s.euchred++; if(last.alone){ s.alone++; if(last.march) s.aloneMarch++; } }
  else if(E.team(last.maker)===1&&last.euchred) s.euchredThem++; saveStats(s); }
function statsGame(g){ if(state.practice||state.statsDone===g) return; state.statsDone=g; ktAdGameDone(); clearSave();
  const s=loadStats(); s.games++; const won=g.winner===0; if(won) s.wins++;
  const prev=s.streak||0; s.streak=won?(prev>0?prev+1:1):(prev<0?prev-1:-1); if(s.streak>(s.bestStreak||0)) s.bestStreak=s.streak;
  const l=s.byLevel[state.aiLevel]||(s.byLevel[state.aiLevel]={games:0,wins:0}); l.games++; if(won) l.wins++; saveStats(s);
  // One gentle nudge, once ever: after a few Standard wins, offer Strong (same idea as Five Hundred).
  if(won&&state.aiLevel==="standard"&&!isUnlocked()&&!isClip()&&((s.byLevel.standard||{}).wins||0)>=3&&!flagOn(K.strongNudge)){ flagSet(K.strongNudge); state.strongNudge=true; }
}
function statsLines(){ const s=loadStats(), pc=(a,b)=>b?" ("+Math.round(100*a/b)+"%)":"";
  if(!s.games&&!s.hands) return ["No games yet."];
  const L=[`Games: won ${s.wins} of ${s.games}${pc(s.wins,s.games)}`, `Trump you called: made ${s.made} of ${s.called}${pc(s.made,s.called)}`];
  if(s.alone) L.push(`Alone: ${s.alone}, all five taken ${s.aloneMarch} time${s.aloneMarch===1?"":"s"}`);
  if(s.euchredThem) L.push(`Times you euchred them: ${s.euchredThem}`);
  if(s.streak>0) L.push(`Current streak: ${s.streak} win${s.streak===1?"":"s"}.`);
  else if(s.streak<0) L.push(`Current streak: ${-s.streak} loss${s.streak===-1?"":"es"}.`);
  if(s.bestStreak>1) L.push(`Best win streak: ${s.bestStreak}.`);
  for(const k of ["easy","standard","strong"]){ const v=s.byLevel[k]; if(v&&v.games) L.push(`${LEVEL_NAME[k]}: won ${v.wins} of ${v.games}${pc(v.wins,v.games)}`); }
  return L; }

// ---- Game flow -------------------------------------------------------------------------------------------------
function startGame(practice, trial){ if(practice) return startGameNow(practice, trial); ktAdThen(()=>startGameNow(practice, trial)); }
function startGameNow(practice, trial){
  clearTimeout(state.timer); state.token++;
  state.practice=!!practice; state.trial=!!trial; state.strongNudge=false; talkSeen={};
  if(trial){ state.aiLevel="strong"; flagSet(FREE_STRONG_KEY); store.set(K.level,"strong"); }
  if(state.aiLevel==="strong"&&!isUnlocked()&&!trial&&!practice) state.aiLevel="standard";
  state.screen="table"; state.homeMode=null; state.undo=[]; state.selected=[]; state.alone=false; state.statsDone=null;
  const o=houseRules(); if(practice) o.target=PRACTICE_TARGET;
  state.g=E.newGame(o, 1+Math.floor(Math.random()*3)); // a bot deals first, so you see a hand right away
  dealNext(); saveGame();
}
function strongTrialSheet(){
  appSheet("Try the Strong bots",["Play one full game against the Strong bots, free. They think the hand through.","There's one free Strong game in all, in Euchre or Five Hundred. After that, Strong is part of Full Table, the same unlock as Five Hundred."],
    [{label:"Deal me in",primary:true,run:()=>startGame(false,true)},{label:"Not now"}]);
}
// Save an unfinished bot game so closing the app mid-hand can come back to the same cards.
function saveGame(){
  if(state.daily) return; // Today's hand is never saved or resumed, and never touches a saved game
  try{
    if(state.server||state.screen!=="table"||!state.g||state.practice||state.g.phase==="over"){ if(!state.server) store.del(K.save); return; }
    store.set(K.save, JSON.stringify({ v:1, aiLevel:state.aiLevel, trial:!!state.trial, alone:!!state.alone, g:state.g }));
  }catch(e){}
}
function clearSave(){ store.del(K.save); }
function loadSavedGame(){
  try{
    const raw=store.json(K.save,null); if(!raw||raw.v!==1||!raw.g) return false;
    if(raw.g.phase==="over"||raw.g.phase==="deal"&&raw.g.winner!=null){ clearSave(); return false; }
    state.practice=false; state.trial=!!raw.trial; state.aiLevel=raw.aiLevel||"standard";
    if(state.aiLevel==="strong"&&!isUnlocked()&&!state.trial){ clearSave(); return false; }
    state.g=raw.g; state.alone=!!raw.alone; state.screen="table"; state.homeMode=null; state.undo=[]; state.selected=[]; state.statsDone=null;
    return true;
  }catch(e){ clearSave(); return false; }
}
function level(seat){ return state.practice?"easy":state.aiLevel; }
function dealNext(){
  if(state.server){ window.EuchreNet&&window.EuchreNet.netAct({type:"deal"}); return; }
  state.g=E.deal(state.g); talkOnce={}; state.undo=[]; state.selected=[]; state.alone=false; state.lastTrick=null; anim.deal=-1; fx("deal"); render();
}
function saveUndo(){ if(!undoAllowed()) return; state.undo.push({g:state.g,alone:state.alone,lastTrick:state.lastTrick}); if(state.undo.length>20) state.undo.shift(); }
function act(a, byHuman){
  if(state.server && byHuman){
    // Online: send the move; the seat view comes back from the server (rotated so you are seat 0).
    if(a.type==="play") fx("play",true);
    state.selected=[];
    window.EuchreNet&&window.EuchreNet.netAct(a);
    return;
  }
  try{ if(byHuman) saveUndo(); const before=state.g; state.g=E.apply(state.g,a);
    if(a.type==="play"){ fx("play",byHuman); }
    if(before.trump==null&&state.g.trump){ const m=state.g.maker; if(m!==0){ bubble(m, state.g.said[m]+(state.g.alone?", alone":"")); if(!state.server) callTalk(before,a,state.g); } }
  }catch(e){ if(byHuman){ fx("illegal"); announce(e.message); } else console.error(e); }
  state.selected=[]; saveGame(); render();
}
function bubble(seat,text){ state.bubble={seat,text,at:Date.now()}; setTimeout(()=>{ if(state.bubble&&Date.now()-state.bubble.at>=1900){ state.bubble=null; if(state.screen==="table") render(); } },2000); }
// ---- Table talk: a bot's short remark beside its avatar (same system and the same three people as Five Hundred) --------------------
// West is bold, North (your partner) is steady, East is careful. Bubbles use state.bubble, so only one shows at a time, and they only
// run at bot tables on this phone (never online). Lines are picked with Math.random only: never the seeded rnd, so Today's hand is unchanged.
const BOT_STYLE_NAME={1:"bold",2:"steady",3:"careful"};
const BOT_LINES={
  bold:{call:["Mine. Let's go.","Trump's set. I'm in.","I'll take that one."],alone:["Going alone. Watch this.","Solo, please. Trust me."],stuck:["Stuck? Fine, I'll pick.","Stuck with it. Here goes."],
    euchredSelf:["Well, that went sideways.","Too bold. My bad."],euchredOpp:["Got you. Euchred!","We stopped you. Nice try!"],march:["All five. Sorry, friends.","Clean sweep! Whew."],marchLost:["All five. Well played.","Ouch. Every trick."],
    euchredConsole:["Shake it off, partner.","Next hand's ours."],euchredCheer:["We got them! Nice.","They're euchred. Nice."],marchWe:["All five! Great teamwork.","Clean sweep, partner!"],marchThey:["They swept us. Next one!","Ouch. We'll get it back."],
    partnerWon:["Got that one for us.","I've got this trick."],partnerNice:["Nice one, partner!","That's my partner."],partnerGame:["Good game, partner.","Fun one. Again?"],gameWin:["Good game, everybody.","That was a good one."],gameLose:["Well played. Again?","You earned that one."]},
  steady:{call:["I'll take it.","That should hold.","I think I can."],alone:["I'll try this alone.","Alone, nice and steady."],stuck:["Stuck, so I'll name one.","Have to pick. Here goes."],
    euchredSelf:["That one got away.","Not my day there."],euchredOpp:["Euchred. Good try, though.","That one's ours."],march:["That's all five.","We took every trick."],marchLost:["Well played. All five.","A clean sweep. Nice."],
    euchredConsole:["Can't win them all.","We'll get the next one."],euchredCheer:["Well done. They're euchred.","That's two for us."],marchWe:["All five. Well done!","Every trick. Lovely."],marchThey:["They swept that one.","Tough hand. Onward."],
    partnerWon:["Thanks, partner. Got it.","That one's for us."],partnerNice:["Good play, partner.","Well played, partner."],partnerGame:["Good game, partner.","Thanks for the game."],gameWin:["Good game, all.","Well played, everyone."],gameLose:["Good game to you.","You played it well."]},
  careful:{call:["Hmm. I'll try.","Just enough, I hope.","Maybe, maybe."],alone:["Oh, here goes alone.","Alone. Fingers crossed."],stuck:["Oh. I'm stuck. Hmm.","Stuck. I'll pick one."],
    euchredSelf:["I was too hopeful.","Oof. That was rough."],euchredOpp:["Oh, euchred. Sorry!","Phew. We stopped them."],march:["Oh, all five. Sorry!","Phew. Every trick."],marchLost:["Oh my. All five.","Well played. Truly."],
    euchredConsole:["It was a brave try.","These things happen."],euchredCheer:["Oh good. They're euchred.","Phew. We got them."],marchWe:["All five! Oh, nice.","What a sweep, partner."],marchThey:["Oh dear. All five.","Oof. Next hand."],
    partnerWon:["Oh good, I had it.","Phew. That one's ours."],partnerNice:["Oh, well played.","Good one, partner."],partnerGame:["What a nice game.","Thank you, partner."],gameWin:["What a nice game.","Thank you for playing."],gameLose:["Well played. Truly.","Good game. You earned it."]}};
// Opponents only (gentle ribbing or a gracious loss) and the human's partner only (always supportive). The rest suit anyone.
const TALK_OPP=new Set(["euchredOpp","march","marchLost","gameWin","gameLose"]), TALK_PARTNER=new Set(["euchredConsole","euchredCheer","marchWe","marchThey","partnerWon","partnerNice","partnerGame"]);
let lastTalk=0, talkSeen={}, talkLast={}, talkOnce={}; // the time of the last remark, lines used this game, the last line per seat, and once-a-hand moments already spoken
function talkLine(seat,kind){
  const pool=(BOT_LINES[BOT_STYLE_NAME[seat]]||BOT_LINES.steady)[kind]; if(!pool) return "";
  const seen=talkSeen[seat]||(talkSeen[seat]=new Set());
  let c=pool.filter(l=>l!==talkLast[seat]); if(!c.length) c=pool;
  const fresh=c.filter(l=>!seen.has(l)); if(fresh.length) c=fresh;
  const t=c[Math.floor(Math.random()*c.length)]; talkLast[seat]=t; seen.add(t); return t;
}
function tableTalk(seat,kind,always){
  if(state.server||state.screen!=="table"||!state.g||seat<1||seat>3) return;
  if(TALK_OPP.has(kind)&&seat===2) return; if(TALK_PARTNER.has(kind)&&seat!==2) return;
  const now=Date.now(); if(!always&&now-lastTalk<6000) return;
  if(!always&&Math.random()<.45) return;
  const once=kind==="partnerWon"||kind==="partnerNice"; if(once&&talkOnce[kind]===state.g.handNo) return;
  const text=talkLine(seat,kind); if(!text) return;
  if(once) talkOnce[kind]=state.g.handNo;
  lastTalk=now; bubble(seat,text);
}
// A call's own bubble ("Hearts, alone") shows first; the remark follows it, and is dropped if the hand or game has moved on.
function talkLater(seat,kind,always){ const hn=state.g.handNo, tok=state.token; setTimeout(()=>{ if(state.token===tok&&state.g&&state.g.handNo===hn) tableTalk(seat,kind,always); },2050); }
function callTalk(before,a,g){
  const m=g.maker; if(m===0||m==null) return;
  if(a.type==="call"&&before.turn===before.dealer&&before.opts.stickDealer) talkLater(m,"stuck",true); // the dealer had to name a suit
  else talkLater(m,g.alone?"alone":"call");
}
function trickTalk(g,w){
  const c=g.trick.find(x=>x.seat===w).card, t=g.trump, mt=E.team(g.maker); if(!E.active(g,2)) return;
  if(w===2&&mt===0&&(E.suitOf(c,t)===t||c.r==="A")) tableTalk(2,"partnerWon");
  else if(w===0&&mt===0&&(E.isRight(c,t)||E.isLeft(c,t))) tableTalk(2,"partnerNice");
}
function handTalk(g){
  const opp=()=>Math.random()<.5?1:3, flip=()=>Math.random()<.5;
  if(g.phase==="over"){ if(flip()) tableTalk(2,"partnerGame",true); else tableTalk(opp(),g.winner===0?"gameLose":"gameWin",true); return; }
  const L=g.last; if(!L||L.maker==null) return; const mt=E.team(L.maker);
  if(L.euchred){
    if(mt===0){ if(flip()) tableTalk(2,L.maker===0?"euchredConsole":"euchredSelf",true); else tableTalk(opp(),"euchredOpp",true); }
    else { if(flip()) tableTalk(2,"euchredCheer",true); else tableTalk(L.maker,"euchredSelf",true); }
  } else if(L.march){
    if(mt===0){ if(flip()) tableTalk(2,"marchWe",true); else tableTalk(opp(),"marchLost",true); }
    else { if(flip()) tableTalk(2,"marchThey",true); else tableTalk(opp(),"march",true); }
  }
}
// After every draw: let a bot move, or sweep a finished trick, on a short timer. A token cancels stale timers.
function schedule(){
  clearTimeout(state.timer); const g=state.g, tok=state.token; if(state.screen!=="table"||!g) return;
  // Online: the server runs bots and collects tricks; this phone only shows the seat view.
  if(state.server) return;
  if(g.phase==="play"&&g.trick.length>=E.trickSize(g)){
    state.timer=setTimeout(()=>{ if(tok!==state.token) return; const w=E.winnerOf(g.trick,g.trump);
      state.lastTrick={cards:g.trick.map(x=>({seat:x.seat,card:x.card})),winner:w};
      trickTalk(g,w); state.g=E.collect(state.g); fx("slide"); if(E.team(w)===0) fx("trickWin");
      if((state.g.phase==="deal"||state.g.phase==="over")&&state.daily) return dailyFinish();
      if(state.g.phase==="deal"||state.g.phase==="over"){ handTalk(state.g); statsHand(state.g.last); state.undo=[]; state.lastTrick=null; if(state.g.phase==="over"){ statsGame(state.g); const won=state.g.winner===0; fx(won?"gameWin":"gameLose"); if(won){ fx("fete"); setTimeout(()=>fete(true),200); ktMaybeAskReview(); } } }
      render(); }, FAST?80:reduceMotion()?420:640);
    return; }
  const s=actor(g); if(s<0||s===0) return;
  state.timer=setTimeout(()=>{ if(tok!==state.token) return; const m=E.botMove(state.g,s,level(s),rnd); if(m){ if(m.type==="pass") bubble(s,"Pass"); act(m,false); } }, botDelay()+(g.phase==="play"?0:250));
}
function undo(){ if(!state.undo.length) return; clearTimeout(state.timer); state.token++; const u=state.undo.pop(); state.g=u.g; state.alone=!!u.alone; state.lastTrick=u.lastTrick||null; state.selected=[]; announce("Undone. Your move again."); render(); }
function euchreShareText(){
  const g=state.g; if(!g) return "";
  const me=Number.isInteger(state.mySeat)?state.mySeat:0, rel=s=>(s-me+4)%4, myT=me%2;
  const won=g.winner==null?"":g.winner===myT?" You won.":" East & West won.";
  const lines=["Euchre · to "+((g.opts&&g.opts.target)||10), teamName(0)+" "+g.scores[myT]+", "+teamName(1)+" "+g.scores[1-myT]+"."+won];
  (g.history||[]).forEach((h,i)=>{
    const swap=myT===1;
    const view=Object.assign({},h,{
      maker:rel(h.maker),
      defender:h.defender==null?null:rel(h.defender),
      tricks:h.tricks&&swap?[h.tricks[1],h.tricks[0]]:h.tricks,
      pts:h.pts&&swap?[h.pts[1],h.pts[0]]:h.pts
    });
    const d=E.describe(view,NAMES); if(d) lines.push("Hand "+(i+1)+". "+d);
  });
  return lines.join("\n");
}
async function euchreCopy(t){
  try{ await navigator.clipboard.writeText(t); return true; }catch(e){}
  try{ const a=document.createElement("textarea"); a.value=t; a.setAttribute("readonly",""); a.style.cssText="position:fixed;opacity:0"; document.body.appendChild(a); a.select(); const ok=document.execCommand("copy"); a.remove(); return ok; }catch(e){ return false; }
}
// Share picture: a 1200x630 PNG drawn in code (system fonts, no images). Every word on it comes from the spec, which is built from the same strings as the text share.
// spec: {top,head,sub,bot,cap,cards:[{r,s}],marks:[{kind,g,day}]}. Names are only ever drawn with fillText, never read as markup. Resolves to a File, or null.
function ktSharePic(spec){
  return new Promise(res=>{try{
    const W=1200,H=630,c=document.createElement("canvas");c.width=W;c.height=H;const x=c.getContext("2d");
    const SANS='"Avenir Next","Segoe UI",sans-serif',SERIF='"Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif',INK="#1b1714";
    const four=suitsFour(),COL=four?{S:"#1e4d9c",C:"#1a6b3c",H:"#b4232c",D:"#c45c14"}:{S:INK,C:INK,H:"#b4232c",D:"#b4232c"},G={S:"♠",C:"♣",D:"♦",H:"♥",JK:"★"};
    const rr=(a,b,w,h,r)=>{x.beginPath();x.moveTo(a+r,b);x.arcTo(a+w,b,a+w,b+h,r);x.arcTo(a+w,b+h,a,b+h,r);x.arcTo(a,b+h,a,b,r);x.arcTo(a,b,a+w,b,r);x.closePath()};
    const txt=(t,a,b,px,wt,fam,col,al,max)=>{let u=Array.from(String(t==null?"":t).replace(/\s+/g," "));x.font=wt+" "+px+"px "+fam;x.fillStyle=col;x.textAlign=al;x.textBaseline="alphabetic";
      let s=u.join("");while(max&&u.length>1&&x.measureText(s).width>max){u.pop();s=u.join("").trimEnd()+"…"}x.fillText(s,a,b)};
    const bg=x.createRadialGradient(420,150,40,600,315,760);bg.addColorStop(0,"#14607f");bg.addColorStop(1,"#0e4d6c");x.fillStyle=bg;x.fillRect(0,0,W,H);
    txt("Kitchen Table",60,66,40,600,SERIF,"#e7d7bc","left",600);
    txt("Kitchen Table: 500 & Euchre",1140,590,28,400,SANS,"#e7d7bc","right",700);
    rr(60,96,1080,438,26);x.fillStyle="#f6efe0";x.fill();x.lineWidth=3;x.strokeStyle="#e7d7bc";x.stroke();
    const daily=!!spec.marks;
    if(spec.top) txt(spec.top,600,170,40,600,SANS,"#6b5d4a","center",960);
    txt(spec.head,600,daily?262:222,daily?84:92,700,SERIF,INK,"center",980);
    if(spec.sub) txt(spec.sub,600,daily?326:286,40,400,SANS,"#3a332c","center",980);
    if(spec.bot) txt(spec.bot,600,382,36,400,SANS,"#3a332c","center",980);
    if(spec.marks){
      const K={made:"#1f6b4a",set:"#9c2f2f",nobid:"#8a8174",none:null};
      spec.marks.forEach((m,i)=>{const cx=600+(i-3)*110,cy=452;x.beginPath();x.arc(cx,cy,30,0,Math.PI*2);
        if(K[m.kind]){x.fillStyle=K[m.kind];x.fill()}else{x.lineWidth=3;x.strokeStyle="#b9ad98";x.stroke()}
        txt(m.g,cx,cy+11,32,700,SANS,K[m.kind]?"#fff":"#8a8174","center");txt(m.day,cx,cy+62,24,400,SANS,"#6b5d4a","center")});
    }else if(spec.cards&&spec.cards.length){
      const cs=spec.cards.slice(0,10),w=96,h=134,gap=10,x0=(W-(cs.length*w+(cs.length-1)*gap))/2,y0=326;
      cs.forEach((cd,i)=>{const a=x0+i*(w+gap),col=COL[cd.s]||INK,g=G[cd.s]||"";rr(a,y0,w,h,10);x.fillStyle="#fffdf8";x.fill();x.lineWidth=2;x.strokeStyle="rgba(27,23,20,.3)";x.stroke();
        txt(cd.s==="JK"?"Jk":cd.r,a+10,y0+34,30,700,SERIF,col,"left",w-14);txt(g,a+10,y0+62,26,400,SANS,col,"left");txt(g,a+w/2,y0+h-24,56,400,SANS,col,"center")});
    }else{
      ["S","H","C","D"].forEach((s,i)=>txt(G[s],600+(i-1.5)*140,452,100,400,SANS,COL[s],"center"));
    }
    if(spec.cap) txt(spec.cap,600,510,28,400,SANS,"#6b5d4a","center",980);
    c.toBlob(b=>res(b?new File([b],"kitchen-table-result.png",{type:"image/png"}):null),"image/png");
  }catch(e){res(null)}});
}
// A picture only when this device can share files; drawing must never hold the button up (over half a second: text only).
async function sharePicFile(spec){
  try{
    if(!spec||!navigator.share||!navigator.canShare) return null;
    const f=await Promise.race([ktSharePic(spec),new Promise(r=>setTimeout(()=>r(null),500))]);
    return f&&navigator.canShare({files:[f]})?f:null;
  }catch(e){ return null; }
}
async function euchreSystemShare(text,url,pic){
  const S=nativePlugin("Share"), f=await sharePicFile(pic);
  if(f){ try{ await navigator.share({files:[f],text,url}); return true; }catch(e){ if(e&&e.name==="AbortError") return true; } }
  try{
    if(S){ await S.share({title:"Kitchen Table",text,url,dialogTitle:"Kitchen Table"}); return true; }
    if(navigator.share){ await navigator.share({title:"Kitchen Table",text,url}); return true; }
  }catch(e){ return true; }
  return false;
}
// Same picture as Five Hundred's game result. Euchre keeps no hand after a game, so it draws the four suits, never anyone's cards.
function euchrePicSpec(){
  const g=state.g, me=Number.isInteger(state.mySeat)?state.mySeat:0, myT=me%2, w=g.winner;
  return {head:(w==null?"Game over: ":(w===myT?"We":"They")+" won ")+g.scores[w==null?myT:w]+" to "+g.scores[w==null?1-myT:1-w],
    sub:"Euchre"+((g.history||[]).length?" \u00b7 Hand "+g.history.length:""),cap:teamName(0)+" \u00b7 "+teamName(1)};
}
function shareEuchreResult(){
  const text=euchreShareText(), url=APP_STORE_URL+"?ct=share";
  appSheet("Share the result",[{html:`<p style="white-space:pre-wrap">${esc(text)}</p><p class="sub">${esc(url)}</p>`}],[
    {label:"Send in Messages",primary:true,run:()=>openOut("sms:&body="+encodeURIComponent(text+"\n"+url))},
    {label:"Share…",run:async()=>{ if(!(await euchreSystemShare(text,url,euchrePicSpec()))) appAlert((await euchreCopy(text+"\n"+url))?"Result copied.":"Couldn't copy."); }},
    {label:"Copy",run:async()=>appAlert((await euchreCopy(text+"\n"+url))?"Result copied.":"Couldn't copy.")},
    {label:"Done"}]);
}
function goHome(){ clearTimeout(state.timer); state.token++; if(!state.server&&!state.daily) clearSave(); state.screen="home"; state.homeMode=state.server?"live":null; state.trial=false; if(!state.server){ state.g=null; } render(); }

// ---- Today's hand: one deal a day, the same cards for everyone, one hand against Standard bots (client only) ----
// Same idea as Five Hundred's. The deal comes from the player's local date and a Euchre-only stream name. While the hand is
// on screen the bots draw from a generator seeded by the date (RNG) instead of Math.random; leaving puts it back. The
// Strong bot's look at the same cards runs on its own generator with the engine's fixed sample counts (no time budget), so
// every device gets the same answer. Nothing here counts in stats, the review prompt, Game Center or the saved game.
// Leaving mid-hand saves nothing: the same deal comes back next time. Always the standard house rules (E.DEFAULT_OPTS).
let RNG=null;
function rnd(){ return RNG?RNG():Math.random(); }
const DAILY_KEY="kt_euchre_daily", DAILY_KEEP=60, DN=NAMES;
const MONTHS=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
function dayKey(d){ try{ d=d||new Date(Date.now()); }catch(e){ return ""; } return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
function dayName(k){ const a=k.split("-").map(Number); return MONTHS[a[1]-1]+" "+a[2]; }
function hashStr(s){ let h=2166136261; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619); } return h>>>0; }
function dailySeed(date){ return hashStr("daily-euchre|"+date); }
function dailyDealer(date){ return hashStr("dealer-euchre|"+date)%4; }
function dailyDeal(date){ return E.deal(E.newGame(E.DEFAULT_OPTS,dailyDealer(date)),dailySeed(date)); }
function dailyLoad(){ try{ const o=JSON.parse(localStorage.getItem(DAILY_KEY)); return o&&typeof o==="object"&&!Array.isArray(o)?o:{}; }catch(e){ return {}; } }
function dailySave(o){ const r={}; Object.keys(o).sort().slice(-DAILY_KEEP).forEach(k=>r[k]=o[k]); try{ localStorage.setItem(DAILY_KEY,JSON.stringify(r)); }catch(e){} }
const fmtSwing=n=>n>0?"+"+n:n<0?"−"+(-n):"0";
function dailyBegin(){
  const date=dayKey();
  state.daily={date,prevLevel:state.aiLevel,cmp:null};
  state.aiLevel="standard"; state.trial=false; state.strongNudge=false; state.practice=false;
  RNG=E.rng(hashStr("bots-euchre|"+date));
  return state.daily;
}
function dailyStop(){ const d=state.daily; if(!d) return; state.daily=null; RNG=null; d.cmpToken=null; state.aiLevel=d.prevLevel; }
function startDaily(){
  if(state.server) return;
  clearTimeout(state.timer); state.token++;
  const d=dailyBegin();
  state.screen="table"; state.homeMode=null; state.undo=[]; state.selected=[]; state.alone=false; state.statsDone=null; state.lastTrick=null; state.bubble=null;
  state.g=dailyDeal(d.date); talkOnce={}; anim.deal=-1; fx("deal"); render();
}
// What a finished hand came to: your team's points minus theirs, who called trump and what.
function dailyOutcome(g){ const L=g.last; return {swing:L.pts[0]-L.pts[1],trump:L.trump,bidder:L.maker,alone:!!L.alone,made:!!L.made,tricks:L.tricks[0]}; }
function dailyFinish(){
  const d=state.daily,all=dailyLoad(),res=dailyOutcome(state.g);
  d.res=res; d.kept=!all[d.date];
  if(d.kept){ all[d.date]=res; dailySave(all); }
  state.screen="daily"; d.cmp="working";
  announce("Today's hand. "+dailyHeadline(res)+" Working out what the Strong bot did.");
  render(); dailyCompare();
}
function dailySee(){
  const date=dayKey(),rec=dailyLoad()[date]; if(!rec||state.server) return;
  clearTimeout(state.timer); state.token++;
  const d=dailyBegin(); d.res=rec; d.kept=true; state.screen="daily"; state.homeMode=null;
  if(rec.botSwing!=null){ d.cmp="done"; d.bot={swing:rec.botSwing,trump:rec.botTrump,bidder:rec.botBidder,alone:rec.botAlone,made:rec.botMade}; render(); }
  else{ d.cmp="working"; render(); dailyCompare(); }
}
function dailyHolder(b,bot){ return b===0?(bot?"The Strong bot":"You"):DN[b]; }
function dailyCall(r,bot,long){ return dailyHolder(r.bidder,bot)+" called "+suitWord(r.trump)+(r.alone?" alone":"")+(r.made?(long?" and made it":""):" and got euchred"); }
function dailyHeadline(r){ return dailyCall(r,false,true)+". "+fmtSwing(r.swing)+" for your team."; }
// ---- The Strong bot on the same deal: a Strong bot in your seat, Standard bots elsewhere, on the engine alone (no screen,
// no timers). The generator is seeded from the date; strongPick (48 worlds) and strongBidChoice (20) use fixed sample counts.
function* dailyStrongHand(date){
  const rng=E.rng(hashStr("strong-euchre|"+date));
  let g=dailyDeal(date);
  for(let n=0;n<120&&g.phase!=="deal"&&g.phase!=="over";n++){
    if(g.phase==="play"&&g.trick.length>=E.trickSize(g)){ g=E.collect(g); continue; }
    const s=g.phase==="discard"?g.dealer:g.turn, m=E.botMove(g,s,s===0?"strong":"standard",rng);
    if(!m) throw new Error("no move");
    g=E.apply(g,m); yield;
  }
  if(!g.last||g.last.thrownIn) throw new Error("hand did not finish");
  return dailyOutcome(g);
}
function dailyCompare(){
  const d=state.daily,token=d.cmpToken={},date=d.date; d.cmp="working";
  const fail=()=>{ if(state.daily===d&&d.cmpToken===token){ d.cmp="failed"; if(state.screen==="daily") render(); } };
  let gen; try{ gen=dailyStrongHand(date); }catch(e){ return fail(); }
  const step=()=>{
    if(state.daily!==d||d.cmpToken!==token) return;
    const t0=performance.now(); let r;
    try{ do{ r=gen.next(); }while(!r.done&&performance.now()-t0<12); }catch(e){ return fail(); }
    if(!r.done) return void setTimeout(step,0);
    const b=r.value; d.bot=b; d.cmp="done";
    if(d.kept){ const all=dailyLoad(),rec=all[date]; if(rec){ Object.assign(rec,{botSwing:b.swing,botTrump:b.trump,botBidder:b.bidder,botAlone:b.alone,botMade:b.made}); dailySave(all); } }
    if(state.screen==="daily"){ announce(dailyBotLine(d)); render(); }
  };
  setTimeout(step,0);
}
function dailyCompareLine(d){ const diff=d.res.swing-d.bot.swing; return diff>0?"You did "+diff+" better than the Strong bot.":diff<0?"The Strong bot did "+(-diff)+" better.":"Same result."; }
function dailyBotLine(d,noCompare){
  const b=d.bot; if(!b) return "";
  const who=dailyCall(b,true,true)+". "+fmtSwing(b.swing)+" for your team.";
  return noCompare?who:who+" "+dailyCompareLine(d);
}
function dailyBar(){ return `<div class="netbar daily-bar" role="note"><strong>Today's hand</strong> · Standard rules</div>`; }
function dailyShareText(date,r){
  const l=["Kitchen Table · Today's Euchre hand, "+dayName(date),
    (r.bidder%2===0?"We":"They")+" called "+suitWord(r.trump)+(r.alone?" alone":"")+(r.made?"":" and got euchred")+": "+fmtSwing(r.swing)+"."];
  if(r.botSwing!=null) l.push("The Strong bot: "+fmtSwing(r.botSwing)+".");
  return l.join("\n")+"\n";
}
// The picture has no cards (no spoilers): date, "Euchre", the number, the call, the bot and the seven-day marks.
function dailyPicSpec(date,r){
  return {top:"Today's Euchre hand · "+dayName(date),head:fmtSwing(r.swing)+" for our team",
    sub:(r.bidder%2===0?"We":"They")+" called "+suitWord(r.trump)+(r.alone?" alone":"")+(r.made?"":" and got euchred"),
    bot:r.botSwing!=null?"The Strong bot: "+fmtSwing(r.botSwing):"",marks:dailyMarkData()};
}
function shareDaily(){
  const d=state.daily; if(!d) return; const r=dailyLoad()[d.date]||d.res, text=dailyShareText(d.date,r), url=APP_STORE_URL+"?ct=daily-euchre";
  appSheet("Share today's hand",[{html:`<p class="share-result" style="white-space:pre-wrap">${esc(text)}</p><p class="sub">${esc(url)}</p>`}],[
    {label:"Send in Messages",primary:true,run:()=>openOut("sms:&body="+encodeURIComponent(text+url))},
    {label:"Share…",run:async()=>{ if(!(await euchreSystemShare(text,url,dailyPicSpec(d.date,r)))) appAlert((await euchreCopy(text+url))?"Result copied.":"Couldn't copy."); }},
    {label:"Copy",run:async()=>appAlert((await euchreCopy(text+url))?"Result copied.":"Couldn't copy.")},
    {label:"Done"}]);
}
function dailyMarkData(){
  const t=new Date(Date.now()),all=dailyLoad(),out=[];
  for(let i=6;i>=0;i--){
    const dt=new Date(t.getFullYear(),t.getMonth(),t.getDate()-i),k=dayKey(dt),r=all[k],nm=dayName(k);
    const kind=!r?"none":r.swing>0?"made":r.swing<0?"set":"nobid"; // the mark is about YOUR team: ahead, behind, or even
    const g={made:"✓",set:"✕",nobid:"–",none:"·"}[kind],txt=!r?"not played":r.swing>0?"your team came out ahead":r.swing<0?"your team came out behind":"even";
    out.push({kind,g,txt,nm,day:dt.getDate()});
  }
  return out;
}
function dailyMarks(){
  const out=dailyMarkData().map(m=>`<span class="dmark ${m.kind}" role="img" aria-label="${m.nm}: ${m.txt}"><b aria-hidden="true">${m.g}</b><i aria-hidden="true">${m.day}</i></span>`);
  return `<div class="daily-row" role="group" aria-label="Last 7 days">${out.join("")}</div>`;
}
function dailyCardHtml(){
  if(!dayKey()||state.server) return "";
  const rec=dailyLoad()[dayKey()];
  const line=rec?esc(dailyCall(rec,false,true)+" · "+fmtSwing(rec.swing)+" for your team"):"One hand, the same cards for everyone. About 2 minutes. Standard rules.";
  return `<div class="home-card daily-card" id="daily-card"><div class="icon" aria-hidden="true">★</div><div class="daily-body"><h2>Today's hand</h2><p>${line}</p>${dailyMarks()}<button class="mode-btn primary" id="${rec?"daily-see":"daily-play"}">${rec?"See result":"Play"}</button></div></div>`;
}
function renderDaily(app){
  const d=state.daily,r=d.res,rec=dailyLoad()[d.date]||r;
  let cmp="";
  if(d.cmp==="working") cmp=`<p class="sub" role="status">Working it out…</p>`;
  else if(d.cmp==="done"&&d.bot) cmp=`<p>${esc(dailyBotLine(d,1))}</p><p><b>${esc(dailyCompareLine(d))}</b></p>`;
  app.innerHTML=`<div class="home-wrap daily-wrap">
    <div class="page-head"><button class="back-btn glass" id="daily-back" aria-label="Back to Home"><span aria-hidden="true">‹</span> Home</button></div><h1 class="page-title" style="margin-top:4px">Today's hand</h1>
    <div class="sub-panel daily-res"><small>${esc(dayName(d.date))} · Standard rules</small>
      <div class="daily-big" role="status" aria-label="${esc(dailyHeadline(r))}">${esc(fmtSwing(r.swing))}</div>
      <p class="sub">Points for your team minus points for theirs, this hand.</p>
      <p>${esc(dailyCall(r,false,true)+".")} Your team took ${r.tricks} trick${r.tricks===1?"":"s"}.</p>
      ${d.kept?"":`<p class="sub">This was a replay. Your first result today, ${esc(fmtSwing(rec.swing))}, is the one that counts.</p>`}</div>
    <div class="sub-panel daily-res"><h3>What the Strong bot did with your cards</h3>${cmp}</div>
    <div class="daily-btns"><button class="mode-btn primary" id="daily-share">Share</button><button class="mode-btn" id="daily-again">Play again</button><button class="mode-btn" id="daily-home">Home</button></div></div>`;
  document.getElementById("daily-back").onclick=goHome; document.getElementById("daily-home").onclick=goHome;
  document.getElementById("daily-share").onclick=shareDaily; document.getElementById("daily-again").onclick=startDaily;
  try{ scrollTo(0,0); }catch(e){}
}

// ---- Sheets ----------------------------------------------------------------------------------------------------
function focusSel(){ try{ const a=document.activeElement; if(!a||!a.closest||!a.closest("#app")) return null; if(a.id) return "#"+a.id; const d=a.dataset||{}; if(d.id) return `.fan .card[data-id="${d.id}"]`; for(const k of ["suit","ai"]) if(d[k]!=null) return `[data-${k}="${d[k]}"]`; }catch(e){} return null; }
function refocus(sel){ if(!sel) return; try{ const el=document.getElementById("app").querySelector(sel); if(el&&el!==document.activeElement) el.focus({preventScroll:true}); }catch(e){} }
// The three-card fan from Home (both red jacks and the ace of spades). Also tops the first-run welcome.
function heroFan(){ return `<div class="hero" aria-hidden="true">${[{s:"H",r:"J"},{s:"D",r:"J"},{s:"S",r:"A"}].map((c,i)=>{ const card={...c,id:c.r+c.s}; return `<div class="card ${RED.has(c.s)?"red":""} suit-${c.s} h${i+1}">${c.r}<div>${GLYPH[c.s]}</div><span class="pip">${GLYPH[c.s]}</span>${faceHtml(card,GLYPH[c.s])}<span class="idx2">${c.r}<br>${GLYPH[c.s]}</span></div>`; }).join("")}</div>`; }
function appSheet(title, paras, buttons, opt){
  opt=opt||{};
  const ov=document.createElement("div"); ov.setAttribute("role","dialog"); ov.setAttribute("aria-modal","true"); ov.setAttribute("aria-label",title||"Message");
  ov.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:200;display:flex;align-items:center;justify-content:center;padding:16px";
  const box=document.createElement("div"); box.className="sheet"+(opt.cls?" "+opt.cls:"")+(opt.top?" with-top":"");
  if(opt.top){ const tp=document.createElement("div"); tp.className="sheet-top"; tp.setAttribute("aria-hidden","true"); tp.innerHTML=opt.top; box.appendChild(tp); }
  if(title){ const h=document.createElement("h3"); h.textContent=title; box.appendChild(h); }
  const steps=[], rest=[];
  for(const t of paras){ if(typeof t==="string" && /^\d+ of \d+$/.test(t)) steps.push(t); else rest.push(t); }
  const addPara=(t,step)=>{ if(t&&t.html){ const d=document.createElement("div"); d.innerHTML=t.html; box.appendChild(d); return; } const p=document.createElement("p"); p.textContent=t; if(step) p.className="sheet-step"; box.appendChild(p); };
  steps.forEach(t=>addPara(t,true)); rest.forEach(t=>addPara(t,false));
  const row=document.createElement("div"); row.className="sheet-row"; row.style.cssText="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"+(buttons.length>2?";flex-direction:column":"");
  const prev=document.activeElement; const close=()=>{ ov.remove(); try{ if(prev&&document.contains(prev)) prev.focus(); }catch(e){} nb.sync(); };
  for(const b of buttons){ const el=document.createElement("button"); el.className="mode-btn"+(b.primary?" primary":""); el.textContent=b.label; if(b.id) el.id=b.id;
    el.onclick=()=>{ close(); if(b.run) b.run(); }; row.appendChild(el); }
  box.appendChild(row); ov.appendChild(box); ov.onclick=e=>{ if(e.target===ov) close(); };
  ov.onkeydown=e=>{ if(e.key==="Escape"){ e.preventDefault(); close(); } };
  document.body.appendChild(ov); nb.sync(); if(row.lastChild) row.lastChild.focus({preventScroll:true}); box.scrollTop=0;
}
function appConfirm(msg,onYes,yes){ appSheet("",[msg],[{label:"Cancel"},{label:yes||"OK",primary:true,run:onYes}]); }
function rulesHtml(){ const o=houseRules();
  return `<div class="rules-body">
  <p><b>Four players, two teams.</b> You and North are partners against East and West. Partners sit across from each other.</p>
  <p><b>The deck.</b> ${o.deck===32?"32 cards: 7, 8, 9, 10, J, Q, K and A of each suit":"24 cards: 9, 10, J, Q, K and A of each suit"}. Everyone gets five cards. The next card is turned face up; the rest stay face down.</p>
  <p><b>Picking trump, round one.</b> Starting left of the dealer, each player can <b>order it up</b> (make the turned card's suit trump) or pass. If someone orders it up, the dealer adds the turned card to their hand and discards one card face down. The dealer says <b>pick it up</b> instead.</p>
  <p><b>Round two.</b> If all four pass, the card is turned down. Going around again, each player may name any other suit as trump, or pass.${o.stickDealer?" If it comes back to the dealer, the dealer is <b>stuck</b> and must name a suit.":" If all four pass again, the hand is thrown in and the deal moves left."}</p>
  <p><b>The bowers.</b> The jack of trump is the <b>right bower</b>, the highest card. The other jack of the same colour in a normal deck (hearts with diamonds, spades with clubs) is the <b>left bower</b>, the second-highest. The left bower counts as a trump card, not as its printed suit: with hearts trump, the jack of diamonds plays as a heart. The card still shows a diamond and a Left tag, and it sits with your trump. Then come A, K, Q, 10, 9 of trump.</p>
  <p><b>Playing.</b> The player left of the dealer leads. Follow the suit led if you can; if you can't, play any card, including trump. The highest trump wins the trick, or the highest card of the suit led if no trump was played. The winner leads next. The last trick stays on the table until the next card is led, so you can see who won it.</p>
  ${o.alone?`<p><b>Going alone.</b> The player who makes trump can go alone: their partner puts their cards down and sits out the hand. Taking all five tricks alone is worth 4 points.</p>`:""}
  ${o.alone&&o.canadianLoner?`<p><b>Canadian loner.</b> If the dealer's partner orders the dealer up, they must go alone, and the dealer sits out without picking up.</p>`:""}
  ${o.alone&&o.defendAlone?`<p><b>Defending alone.</b> When someone goes alone, each defender in turn (left of the maker first) may defend alone; their partner sits out too. Euchring a lone hand alone is worth 4 points.</p>`:""}
  <p><b>Scoring.</b> The team that made trump needs three tricks. 3 or 4 tricks: 1 point. All five (a <b>march</b>): 2 points${o.alone?", or 4 alone":""}. Fewer than three: they're <b>euchred</b> and the other team scores 2${o.alone&&o.defendAlone?" (4 if a defender went alone)":""}. First to ${o.target} wins.</p>
  <p><b>House rules here.</b> ${o.deck===32?"32-card deck.":"24-card deck."} ${o.stickDealer?"Stick the dealer is on.":"Stick the dealer is off."} ${o.alone?"Going alone is allowed"+(o.canadianLoner?", with the Canadian loner":"")+(o.defendAlone?", and defenders may go alone too":"")+".":"No going alone."} Game to ${o.target}. You can change these in Settings. Like at the kitchen table, there's no looking back at the last trick.</p>
  <p><b>Today's hand.</b> One hand a day, with the same cards for everyone. You sit South against Standard bots, always with the standard rules (stick the dealer, going alone, 24 cards, no Canadian loner, no defending alone), whatever you picked in Settings. Afterwards you see how the Strong bot played your cards. It never counts in your stats.</p></div>`; }
function showRules(){ appSheet("How to play Euchre",[{html:rulesHtml()}],[{label:"Close",primary:true}]); }
// Learn to Play: picture slides, then a coached practice game. Every word is in LEARN_COPY;
// every number comes from the house rules and the engine (E.opts, E.makeDeck, E.deal, E.handPoints, E.winnerOf, E.legal).
const PRACTICE_TARGET=5; // the practice game stops here (startGame)
const LEARN_COPY={
  table:{title:"The table",
    text:c=>`You and North are partners, playing against East and West. The first team to ${c.o.target} points wins. The practice game goes to ${PRACTICE_TARGET}.`,
    alt:c=>`Four seats around a table. You at the bottom and North at the top are highlighted as your team. West sits on the left and East on the right. The goal is ${c.o.target} points.`},
  deck:{title:"The cards",
    text:c=>`A ${c.D.length}-card deck: ${c.ranks} of each suit. Everyone gets ${c.hand} cards. The next card is turned face up, and the rest stay face down.`,
    alt:c=>`A fan of ${c.hand} face-up cards, one card turned face up, and a face-down pile.`},
  order:{title:"Choosing trump",
    text:c=>`Trump is the suit that beats the others. Starting left of the dealer, each player can order up the turned card, which makes its suit trump, or pass. If all pass, players may name a different suit.`,
    alt:c=>`The ${c.nm(c.up)} turned face up. Two choices: order it up, which makes hearts trump, or pass.`},
  bowers:{title:"The bowers",
    text:c=>`Best first in trump: the right bower (jack of trump), then the left bower: the other jack of the same colour in a normal deck (hearts with diamonds, spades with clubs). Then A, K, Q, 10 and down.`,
    alt:c=>`Cards from best to worst when hearts are trump: the jack of hearts marked Right, the jack of diamonds marked Left, then the ace, king and queen of hearts. The left bower keeps its own suit, diamonds, on the card but counts as a heart.`},
  trick:{title:"Playing a trick",
    text:c=>`Each player plays one card. You must follow the suit that was led if you can. The highest card of that suit wins, unless someone plays trump. Then the highest trump wins.`,
    alt:c=>`Hearts are trump. ${c.trick.map(([n,x])=>`${n==="You"?"You play":n+" plays"} the ${c.nm(x)}`).join(", ")}. The ${c.nm(c.trickWin)} wins, because it is the highest card of the suit led.`},
  tryWin:{title:"You try: who wins?",
    text:c=>`Hearts are trump. West led the ${c.nm(c.win[0][1])}. Tap the card that wins the trick.`,
    alt:c=>`Four cards in a trick. Hearts are trump. ${c.win.map(([n,x])=>`${n} played the ${c.nm(x)}`).join(", ")}. Tap the card you think wins.`},
  scoring:{title:"Scoring",
    text:c=>`The team that picks trump needs ${c.need} of the ${c.hand} tricks. ${c.need} or 4 tricks: ${c.pMade} point. All ${c.hand}: ${c.pMarch} points. Fewer than ${c.need} is called euchred, and the other team scores ${c.pEuchre}.`,
    alt:c=>`Three examples. ${c.need} or 4 tricks: the picking team scores ${c.pMade}. All ${c.hand} tricks: they score ${c.pMarch}. Euchred, fewer than ${c.need}: the other team scores ${c.pEuchre}.`},
  alone:{title:"Going alone",
    text:c=>`The player who picks trump may go alone. Their partner sits out. Taking all ${c.hand} tricks alone scores ${c.pAlone} points.`,
    alt:c=>`You, going alone. North, your partner, is dimmed and sits out. Taking all ${c.hand} tricks alone scores ${c.pAlone}.`},
  ready:{title:"Ready to play?",
    text:c=>`Play a practice game. The coach will help.`,
    alt:c=>`A hand of cards with a coach bubble suggesting your next move.`}
};
const LEARN_TRY={ok:n=>`Yes. The ${n}: any trump beats the suit led.`,no:n=>`Not the ${n}. Look for a trump: any heart beats the suit led.`};
function withLearnTrump(t,fn){const g=state.g;state.g={trump:t};try{return fn()}finally{state.g=g}}
function learnCtx(){
  const o=houseRules(),D=E.makeDeck(o),dl=E.deal(E.newGame(o,1),1),hand=dl.hands[0].length,up=D.find(c=>c.r==="Q"&&c.s==="H"),f=(r,s)=>D.find(c=>c.r===r&&c.s===s);
  const nm=c=>E.cardName(c,null).split(" (")[0].toLowerCase(),ranks=(D[0].r==="7"?"7":"9")+" through Ace";
  const pts=(m,a,ma,d)=>E.handPoints(m,a,ma,d);
  const trick=[["West",f("10","C")],["North",f("K","C")],["East",f("9","C")],["You",f("Q","C")]],seats={West:1,North:2,East:3,You:0};
  const win=[["West",f("K","S")],["North",f("A","S")],["East",f("9","H")],["You",f("10","S")]];
  const wsOf=l=>{const w=E.winnerOf(l.map(([n,x])=>({seat:seats[n],card:x})),"H");return l.find(([n])=>seats[n]===w)[1]};
  return {o,D,hand,up,f,nm,ranks,trick,win,trickWin:wsOf(trick),winCard:wsOf(win),need:3,pMade:pts(true,false,false,false).maker,pMarch:pts(true,false,true,false).maker,pAlone:pts(true,true,true,false).maker,pEuchre:pts(false,false,false,false).def};
}
function learnAvatar(seat){return seat===0?`<span class="avatar">Y</span>`:`<span class="avatar bot">${BOT_FACE[seat]}</span>`}
function lcard(c,trump,extra,role){return withLearnTrump(trump,()=>cardEl(c,extra,role||'aria-hidden="true"'))}
function lback(n,cls){return `<div class="card back ${cls||""}" aria-hidden="true"></div>`.repeat(n)}
const LEARN_PIC={
  table:c=>`<div class="lt"><div class="lt-s2 us"><span class="lt-av">${learnAvatar(2)}</span><b>North</b></div>
    <div class="lt-s1"><span class="lt-av">${learnAvatar(1)}</span><b>West</b></div><div class="lt-mid">First to ${c.o.target}</div><div class="lt-s3"><span class="lt-av">${learnAvatar(3)}</span><b>East</b></div>
    <div class="lt-s0 us"><span class="lt-av">${learnAvatar(0)}</span><b>You</b></div></div><div class="lt-legend"><span class="chip bid">Your team</span><span class="chip">Their team</span></div>`,
  deck:c=>{const h=Array.from({length:c.hand},(_,i)=>c.D[(i*5+2)%c.D.length]);
    return `<div class="lt-fan big" style="--lcw:50px">${h.map(x=>lcard(x,null)).join("")}</div><div class="lt-row"><span class="lt-lab">${c.hand} cards each</span></div>
    <div class="lt-trick" style="--lcw:44px"><div class="lt-play">${lcard(c.up,null)}<small>Turned up</small></div><div class="lt-play">${lback(1)}<small>The rest</small></div></div>`},
  order:c=>`<div class="lt-trick" style="--lcw:56px"><div class="lt-play">${lcard(c.up,null)}<small>Turned up</small></div></div>
    <div class="lt-chips"><span class="chip bid">Order it up: ♥ is trump</span><span class="chip">Pass</span></div>`,
  bowers:c=>{const H=(r,s)=>lcard(c.f(r,s),"H");
    return `<div class="lt-fan gap" style="--lcw:54px">${H("J","H")}${H("J","D")}</div><div class="lt-fan gap" style="--lcw:32px">${H("A","H")}${H("K","H")}${H("Q","H")}</div>
    <div class="lt-row"><span class="lt-lab">best</span><span class="lt-arrow">→</span><span class="lt-lab">then 10 and down</span></div>
    <p class="lt-cap">Hearts are trump here. The left bower shows its own suit, but plays as a heart.</p>`},
  trick:c=>`<div class="lt-chips"><span class="chip bid">Trump ♥</span></div><div class="lt-trick" style="--lcw:52px">${c.trick.map(([n,x],i)=>`<div class="lt-play${x===c.trickWin?" win":""}">${lcard(x,"H")}<small>${n}${i?"":" led"}</small></div>`).join("")}</div><p class="lt-cap">The ${c.nm(c.trickWin)} is the highest card of the suit led, so ${c.trick.find(t=>t[1]===c.trickWin)[0]} wins.</p>`,
  tryWin:c=>`<div class="lt-chips"><span class="chip bid">Trump ♥</span></div><div class="lt-trick" style="--lcw:52px">${c.win.map(([n,x],i)=>`<div class="lt-play">${lcard(x,"H","",`tabindex="0" role="button"`)}<small>${n}${i?"":" led"}</small></div>`).join("")}</div>`,
  scoring:c=>`<div class="lt-two" style="grid-template-columns:1fr"><div><b>${c.need} or 4 tricks</b> <span class="lt-n pos">+${c.pMade}</span> for the picking team</div><div><b>All ${c.hand} tricks</b> <span class="lt-n pos">+${c.pMarch}</span> for the picking team</div><div><b>Euchred</b> <span class="lt-n pos">+${c.pEuchre}</span> for the other team</div></div>`,
  alone:c=>`<div class="lt-chips"><span class="lt-av">${learnAvatar(0)}</span><span class="chip bid">Alone</span><span class="lt-av dim">${learnAvatar(2)}</span><span class="chip">Sitting out</span></div><p class="lt-cap">All ${c.hand} tricks alone: +${c.pAlone} points.</p>`,
  ready:c=>`<div class="lt-fan" style="--lcw:58px">${[["A","H"],["K","H"],["Q","S"],["9","C"],["10","D"]].map(([r,s])=>lcard(c.f(r,s),null)).join("")}</div><div class="coach lt-coach" aria-hidden="true">Coach: a good move is the one that suits your hand.</div>`
};
function learnSlides(){const c=learnCtx(),ids=["table","deck","order","bowers","trick","tryWin","scoring"];
  if(c.o.alone) ids.push("alone"); ids.push("ready");
  return {c,slides:ids.map(id=>{const k=LEARN_COPY[id];return {id,title:k.title,text:k.text(c),alt:k.alt(c),pic:LEARN_PIC[id](c),tryKind:id==="tryWin"?"win":null}})};}
function learnCheck(c,id){
  const card=c.D.find(x=>x.id===id); if(!card) return null; const ok=card===c.winCard;
  return {ok,msg:ok?LEARN_TRY.ok(c.nm(card)):LEARN_TRY.no(c.nm(card))};
}
function showTutorial(i,start){
  const {c,slides}=learnSlides(), N=slides.length; let at=Math.max(0,Math.min(i||0,N-1));
  const ov=document.createElement("div"); ov.setAttribute("role","dialog"); ov.setAttribute("aria-modal","true"); ov.setAttribute("aria-label","Learn to Play");
  ov.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:200;display:flex;align-items:center;justify-content:center;padding:16px";
  ov.innerHTML=`<div class="sheet learn"><h3 id="learn-title"></h3><p class="sheet-step" id="learn-step"></p><div class="learn-dots" aria-hidden="true">${slides.map(()=>"<i></i>").join("")}</div>
    <div class="learn-body"><div class="learn-slide"></div></div><span class="sr-only" role="status" aria-live="polite" id="learn-say"></span>
    <div class="learn-nav"><button class="mode-btn" id="learn-back">Back</button><button class="mode-btn primary" id="learn-next">Next</button><button class="mode-btn" id="learn-close">Close</button><button class="mode-btn" id="learn-skip">Skip to practice</button></div></div>`;
  const $=s=>ov.querySelector(s), prev=document.activeElement;
  const close=()=>{ ov.remove(); try{ if(prev&&document.contains(prev)) prev.focus(); }catch(e){} nb.sync(); };
  const go=(n,dir)=>{ if(n<0||n>=N) return; at=n; const s=slides[n], box=$(".learn-body"), old=$(".learn-slide"), el=document.createElement("div");
    el.className="learn-slide"+(dir?" "+dir:"");
    el.innerHTML=`<div class="learn-pic" ${s.tryKind?'role="group"':'role="img"'} aria-label="${esc(s.alt)}">${s.pic}</div><p class="learn-text">${esc(s.text)}</p>${s.tryKind?'<p class="learn-fb" role="status" aria-live="polite"></p>':""}`;
    old.replaceWith(el); box.scrollTop=0;
    $("#learn-title").textContent=s.title; $("#learn-step").textContent=`${n+1} of ${N}`; ov.setAttribute("aria-label","Learn to Play, "+s.title);
    ov.querySelectorAll(".learn-dots i").forEach((d,k)=>d.classList.toggle("on",k===n));
    $("#learn-back").disabled=n===0; $("#learn-next").textContent=n===N-1?"Start a practice game":"Next";
    $("#learn-say").textContent=`${n+1} of ${N}. ${s.title}.`;
    if(s.tryKind) el.querySelectorAll(".learn-pic .card[data-id]").forEach(cd=>{ if(cd.getAttribute("role")!=="button") return; cd.onclick=()=>{
      const r=learnCheck(c,cd.dataset.id); if(!r) return;
      el.querySelectorAll(".card").forEach(x=>x.classList.remove("ok","no")); cd.classList.add(r.ok?"ok":"no");
      const fb=el.querySelector(".learn-fb"); fb.textContent=r.msg; fb.className="learn-fb "+(r.ok?"ok":"no"); }; });
  };
  const next=()=>{ if(at===N-1){ close(); start(); } else go(at+1,"fwd"); };
  $("#learn-next").onclick=next; $("#learn-back").onclick=()=>go(at-1,"back"); $("#learn-close").onclick=close; $("#learn-skip").onclick=()=>{close();start()};
  ov.onclick=e=>{ if(e.target===ov) close(); };
  ov.onkeydown=e=>{
    if(e.key==="Escape"){ e.preventDefault(); close(); }
    else if(e.key==="Tab"){ const fs=[...ov.querySelectorAll('button:not([disabled]),.learn-pic [tabindex="0"]')], f=fs[0], l=fs[fs.length-1];
      if(e.shiftKey&&(document.activeElement===f||!ov.contains(document.activeElement))){ e.preventDefault(); l.focus(); }
      else if(!e.shiftKey&&document.activeElement===l){ e.preventDefault(); f.focus(); } } };
  let sx=null,sy=0; const lb=$(".learn-body");
  lb.addEventListener("pointerdown",e=>{ sx=e.clientX; sy=e.clientY; });
  lb.addEventListener("pointerup",e=>{ if(sx==null) return; const dx=e.clientX-sx, dy=e.clientY-sy; sx=null; if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.5){ if(dx<0&&at<N-1) go(at+1,"fwd"); else if(dx>0) go(at-1,"back"); } });
  lb.addEventListener("pointercancel",()=>{ sx=null; });
  document.body.appendChild(ov); nb.sync(); go(at,""); $("#learn-next").focus({preventScroll:true});
}
function showPrivacy(){ appSheet("Privacy",[ktAdsLive()?"The free game shows one ad between some games against the bots. Full Table removes the ads. The ads come from Google AdMob, which receives some device information in order to show them. We add no analytics or tracking of our own, and never sell your data.":"Kitchen Table: 500 & Euchre has no ads, no analytics and no tracking, and never sells or shares your data.","Games against the bots stay on this device, and so do your statistics and settings.","Online tables use the same account as Five Hundred: your name, table moves and scores are stored so friends can play together. Friends always join free. At an online table, tap Players to report or block someone; a report opens an email to reports@clarkestudios.com and also blocks them. Deleting the app removes what is only on this phone; you can also delete your online data from Five Hundred Settings."],[...ktAdChoiceButtons(),{label:"Close",primary:true}]); }
function openMenu(){
  const g=state.g, lines=[state.daily?"Today's hand · Standard rules · Standard bots"+(coachShown()?" · coach on":""):state.server?"Online Euchre · game to "+(g.opts&&g.opts.target||10):(state.practice?"Practice game":LEVEL_NAME[state.aiLevel]+" bots")+" · game to "+g.opts.target+(coachShown()?" · coach on":"")];
  const bs=[{label:"How to play",run:showRules}];
  if(!state.server&&g.phase!=="over") bs.push({label:"End game",id:"end",run:()=>appConfirm("End this game?",goHome,"End game")});
  if(state.server) bs.push({label:"Leave table",run:()=>window.EuchreNet&&window.EuchreNet.NET&&window.EuchreNet.api("leave",{table_id:state.server}).then(()=>{ window.EuchreNet.netClose(); state.server=null; state.g=null; state.screen="home"; state.homeMode="live"; render(); }).catch(e=>appAlert(window.EuchreNet.netMsg(e)))});
  bs.push({label:"Close",primary:true}); appSheet("Menu",lines,bs);
}

// ---- Render ----------------------------------------------------------------------------------------------------
const anim={hand:new Set(),deal:-1,played:"",won:""};
const BOT_FACE={
  1:'<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="13" r="8" fill="#e9b98f"/><path d="M8 11c0-6 16-6 16 0v2H8z" fill="#5a3a22"/><path d="M4 32c0-7 5-10 12-10s12 3 12 10z" fill="#b5462e"/><circle cx="13" cy="14" r="1.2"/><circle cx="19" cy="14" r="1.2"/><path d="M12 18q4 3 8 0" fill="none" stroke="#5a3a22" stroke-width="1.3" stroke-linecap="round"/></svg>',
  2:'<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="13" r="8" fill="#f0c9a8"/><path d="M8 12c0-7 16-7 16 0 0 1-2 1-3-1-3 2-7 2-10 0-1 2-3 2-3 1z" fill="#c9c2b4"/><path d="M4 32c0-7 5-10 12-10s12 3 12 10z" fill="#3c6e8f"/><circle cx="13" cy="14" r="1.2"/><circle cx="19" cy="14" r="1.2"/><path d="M12.5 18.5h7" fill="none" stroke="#5a3a22" stroke-width="1.3" stroke-linecap="round"/><ellipse cx="13" cy="14" rx="3" ry="2.4" fill="none" stroke="#5a3a22" stroke-width=".9"/><ellipse cx="19" cy="14" rx="3" ry="2.4" fill="none" stroke="#5a3a22" stroke-width=".9"/></svg>',
  3:'<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="13" r="8" fill="#d9a06f"/><path d="M8 13c-1-9 17-9 16 0-3-4-6-5-8-5s-5 1-8 5z" fill="#2b1a10"/><path d="M4 32c0-7 5-10 12-10s12 3 12 10z" fill="#6b8f4e"/><circle cx="13" cy="14" r="1.2"/><circle cx="19" cy="14" r="1.2"/><path d="M12.5 18.5q3.5 1.5 7 0" fill="none" stroke="#5a3a22" stroke-width="1.3" stroke-linecap="round"/></svg>'};
const FELTS={classic:"Classic",midnight:"Midnight",burgundy:"Burgundy",slate:"Slate"};
function feltChoice(){ const f=store.get(K.felt,"classic"); return Object.hasOwn(FELTS,f)?f:"classic"; }
let lastTurnKey="";

function render(){
  if(state.daily&&state.screen!=="table"&&state.screen!=="daily") dailyStop();
  document.body.dataset.theme="michigan";
  // Extra felts are Full Table in both games — same rule as Five Hundred.
  document.body.dataset.felt=isUnlocked()?feltChoice():"classic";
  document.body.dataset.suits=suitsFour()?"four":"two";
  if(state.screen==="home"&&state.aiLevel==="strong"&&!isUnlocked()&&!state.trial){ state.aiLevel="standard"; state.trial=false; }
  const app=document.getElementById("app"), fsel=focusSel();
  if(state.screen==="lobby"&&state.server&&window.EuchreNet){ app.innerHTML=window.EuchreNet.lobbyHtml(); window.EuchreNet.wireLobby(); refocus(fsel); nb.sync(); return; }
  if(state.screen==="daily"&&state.daily){ renderDaily(app); refocus(fsel); nb.sync(); return; }
  if(state.screen==="home"){ renderHome(app); refocus(fsel); nb.sync(); return; }
  renderTable(app); refocus(fsel); nb.sync(); schedule();
}

function renderHome(app){
  const mode=state.homeMode; let sub="";
  if(mode==="bots"){
    const dBtn=(k,t,d,lock)=>`<button class="diff-btn ${state.aiLevel===k&&!lock?"selected":""}" data-ai="${k}" aria-pressed="${state.aiLevel===k&&!lock}"${lock?` aria-label="${t} — Full Table"`:""}><span class="radio" aria-hidden="true"></span><span>${t}${lock?` <span aria-hidden="true">🔒</span>`:""}<small>${d}</small></span></button>`;
    sub=`<div class="sub-panel"><h3>Difficulty</h3>
      ${dBtn("easy","Easy","Forgiving bots. Undo is on. Good for learning.")}
      ${dBtn("standard","Standard","Solid kitchen-table play.")}
      ${dBtn("strong","Strong",isUnlocked()?"Bots that think the hand through.":strongTrialLeft()?"Part of Full Table. Try one game free.":"Part of Full Table.",!isUnlocked())}
      <p class="sub bot-style" style="margin:8px 2px 0">${state.aiLevel==="strong"?"The bots chat at the table, like in Five Hundred.":"Each bot has its own style: West calls boldly, North is steady and East plays it safe. They chat at the table too, like in Five Hundred."} Sound, haptics, coach and felt match Five Hundred.</p>
      <button class="mode-btn primary" id="start-bots">Deal me in</button></div>`;
  } else if(mode==="settings"){
    const o=houseRules(), felt=feltChoice();
    sub=`<div class="settings-panel">
      <h3>Game</h3>
      <label><input type="checkbox" role="switch" id="coach-tips" ${coachOn()?"checked":""}><span>Coach tips in bot games <small class="sub">(short hints about what to call and play)</small></span></label>
      <label><input type="checkbox" role="switch" id="fx-sound" ${fxOn(K.sound)?"checked":""}> Sound</label>
      <label><input type="checkbox" role="switch" id="fx-haptics" ${fxOn(K.haptics)?"checked":""}><span>Haptics <small class="sub">(small taps you feel on iPhone and iPad when you play a card, it's your turn, or a trick is won)</small></span></label>
      <label><input type="checkbox" role="switch" id="four-suits" ${suitsFour()?"checked":""}><span>Four-colour suits <small class="sub">(spades blue, clubs green, hearts red, diamonds orange, so suits are easier to tell apart)</small></span></label>
      <div class="row textsize" role="group" aria-label="Text size"><span>Text size</span>${[["normal","Normal"],["larger","Larger"],["largest","Largest"]].map(([k,l])=>`<button type="button" data-text="${k}" aria-pressed="${textPref()===k}">${l}</button>`).join("")}</div>
      <label for="felt">Table felt</label>
      <select id="felt" aria-label="Table felt">${Object.entries(FELTS).map(([k,v])=>`<option value="${k}" ${k===felt?"selected":""}>${v}${k!=="classic"&&!isUnlocked()?" 🔒 Full Table":""}</option>`).join("")}</select>
      <h3 style="margin-top:14px">House rules</h3>
      <label><input type="checkbox" role="switch" id="r-stick" ${o.stickDealer?"checked":""}> Stick the dealer</label>
      <label><input type="checkbox" role="switch" id="r-alone" ${o.alone?"checked":""}> Going alone</label>
      <label><input type="checkbox" role="switch" id="r-canuck" ${o.canadianLoner?"checked":""} ${o.alone?"":"disabled"}><span>Canadian loner <small class="sub">(the dealer's partner who orders up goes alone)</small></span></label>
      <label><input type="checkbox" role="switch" id="r-defend" ${o.defendAlone?"checked":""} ${o.alone?"":"disabled"}><span>Defending alone <small class="sub">(a defender may go alone against a loner)</small></span></label>
      <label for="r-deck">Deck</label>
      <select id="r-deck" aria-label="Deck"><option value="24" ${o.deck===24?"selected":""}>24 cards (9 to ace)</option><option value="32" ${o.deck===32?"selected":""}>32 cards (7 to ace)</option></select>
      <label for="r-target">Play to</label>
      <select id="r-target" aria-label="Points to win">${[5,7,10,11].map(n=>`<option value="${n}" ${n===o.target?"selected":""}>${n} points</option>`).join("")}</select>
      <p class="sub" style="margin:6px 2px 0">Changes apply from your next game.</p>
      <h3 style="margin-top:14px">Your stats</h3>
      <div id="stats">${statsLines().map(l=>`<p class="sub" style="margin:2px 0">${esc(l)}</p>`).join("")}</div>
      <button class="mode-btn" id="reset-stats" style="margin-top:8px">Reset stats</button>
      <button class="mode-btn" id="open-rules" style="margin-top:12px">How to play</button>
      ${window.EuchreNet?window.EuchreNet.accountHtml():""}
      ${isClip()?`<button class="mode-btn primary" id="clip-get" style="margin-top:8px">Get the full app</button>`:""}
      ${isClip()?"":`<h3 style="margin-top:14px">More games</h3>
      <p class="sub">Periapsis and our other games on the App Store.</p>
      <button class="mode-btn" id="more-games">See our games</button>`}
      <button class="mode-btn" id="open-privacy" style="margin-top:8px">Privacy</button>
      <p class="sub" style="margin-top:12px">Kitchen Table: 500 &amp; Euchre · version ${APP_VERSION}</p></div>`;
  }
  app.innerHTML=`<div class="home-wrap">
    ${mode==="settings"?`<div class="page-head"><button class="back-btn glass" id="nav-home" aria-label="Back to Home"><span aria-hidden="true">‹</span> Home</button><h1 class="page-title">Settings</h1></div>`
    :`<div class="page-head" style="margin-bottom:4px"><button class="back-btn glass" id="nav-games" aria-label="Back to games"><span aria-hidden="true">‹</span> Games</button></div>
    ${heroFan()}
    <div class="home-kicker" aria-hidden="true">KITCHEN TABLE</div><div class="home-title" role="heading" aria-level="1" aria-label="Kitchen Table: Euchre">EUCHRE</div>
    <div class="home-sub">Kitchen-table euchre: ${houseLine()}</div>
    ${isClip()?`<div class="home-card" id="clip-card" role="button" tabindex="0"><div class="icon" aria-hidden="true">★</div><div><h2>Get the Full App</h2><p>Keep your games, host tables and earn Game Center achievements.</p></div></div>`:""}
    <div class="home-card" id="tutorial" role="button" tabindex="0"><div class="icon" aria-hidden="true">♠</div><div><h2>Learn to Play</h2><p>Short picture slides, then a practice game with a coach.</p></div></div>
    <div class="home-card" id="bots-card" role="button" tabindex="0" aria-expanded="${mode==="bots"}"><div class="icon red" aria-hidden="true">♦</div><div><h2>Play the Bots</h2><p>You and a bot partner against two bots.</p></div></div>
    ${mode==="bots"?sub:""}
    <div class="home-card" id="live-card" role="button" tabindex="0" aria-expanded="${mode==="live"}"><div class="icon red" aria-hidden="true">♥</div><div><h2>Play with Friends</h2><p>Online tables, live or at your own pace.</p></div></div>
    ${mode==="live"?(window.EuchreNet?window.EuchreNet.livePanelHtml():`<div class="sub-panel"><p class="sub">Online play needs a connection.</p></div>`):""}
    ${isClip()?"":dailyCardHtml()}
    ${gnBannerHtml()}
    <div class="home-card" id="nav-settings" role="button" tabindex="0"><div class="icon" aria-hidden="true">♣</div><div><h2>Settings</h2><p>Coach, sound, table felt and house rules.</p></div></div>`}
    ${mode==="settings"?sub:""}</div>`;
  const on=(id,f)=>{ const el=document.getElementById(id); if(el) el.onclick=f; };
  on("clip-card",()=>clipFullApp("home"));
  on("tutorial",()=>showTutorial(0,()=>startGame(true)));
  on("bots-card",()=>{ state.homeMode=state.homeMode==="bots"?null:"bots"; render(); });
  on("live-card",()=>{ state.homeMode=state.homeMode==="live"?null:"live"; render(); if(state.homeMode==="live"&&window.EuchreNet) window.EuchreNet.netStart().then(()=>render()); });
  on("nav-settings",()=>{ state.homeMode="settings"; render(); try{ scrollTo(0,0); }catch(e){} });
  on("nav-home",()=>{ state.homeMode=null; render(); try{ scrollTo(0,0); }catch(e){} });
  on("daily-play",startDaily); on("daily-see",dailySee);
  on("nav-games",()=>{ location.href="../index.html?pick=1"; });
  on("start-bots",()=>{ if(state.aiLevel==="strong"&&!isUnlocked()){ if(strongTrialLeft()) strongTrialSheet(); else showPaywall(()=>{ state.aiLevel="strong"; store.set(K.level,"strong"); startGame(false); },"euchre"); return; } startGame(false); });
  app.querySelectorAll("[data-ai]").forEach(b=>b.onclick=()=>{ const l=b.dataset.ai; if(l==="strong"&&!isUnlocked()){ if(strongTrialLeft()) strongTrialSheet(); else showPaywall(()=>{ state.aiLevel="strong"; store.set(K.level,"strong"); render(); },"euchre"); return; } state.aiLevel=l; store.set(K.level,state.aiLevel); render(); });
  if(mode==="live"&&window.EuchreNet) window.EuchreNet.wireLivePanel();
  gnWire(); gnEnsureReminders(); gnFetch();
  if(mode==="settings"){
    for(const [id,k] of [["fx-sound",K.sound],["fx-haptics",K.haptics],["coach-tips",K.coach]]){ const cb=document.getElementById(id); if(cb) cb.onchange=e=>store.set(k,e.target.checked?"1":"0"); }
    const four=document.getElementById("four-suits"); if(four) four.onchange=e=>{ store.set(K.suits,e.target.checked?"four":"two"); render(); };
    app.querySelectorAll("[data-text]").forEach(b=>b.onclick=()=>{ store.set(K.text,b.dataset.text); applyTextSize(textSizeRatio()); render(); });
    document.getElementById("felt").onchange=e=>{
      const k=e.target.value;
      if(k!=="classic"&&!isUnlocked()){ render(); showPaywall(()=>{ store.set(K.felt,k); render(); },"felt"); return; }
      store.set(K.felt,k); render();
    };
    const upd=f=>{ const o=houseRules(); f(o); saveRules(o); };
    document.getElementById("r-stick").onchange=e=>upd(o=>o.stickDealer=e.target.checked);
    document.getElementById("r-alone").onchange=e=>{ upd(o=>o.alone=e.target.checked); render(); };
    document.getElementById("r-canuck").onchange=e=>upd(o=>o.canadianLoner=e.target.checked);
    document.getElementById("r-defend").onchange=e=>upd(o=>o.defendAlone=e.target.checked);
    document.getElementById("r-deck").onchange=e=>upd(o=>o.deck=+e.target.value===32?32:24);
    document.getElementById("r-target").onchange=e=>upd(o=>o.target=+e.target.value);
    on("reset-stats",()=>appConfirm("Reset your stats?",()=>{ saveStats(statsDefault()); render(); },"Reset"));
    on("open-rules",showRules); on("open-privacy",showPrivacy); on("more-games",()=>openOut(DEVELOPER_URL));
    on("clip-get",()=>clipOverlay(true));
    if(window.EuchreNet) window.EuchreNet.wireAccount();
  }
}

function coachTip(g){
  if(!coachShown()||actor(g)!==0) return "";
  // One time ever: point out the left bower the first time you hold it.
  if(g.trump&&g.phase==="play"&&store.get(K.leftTip)!=="1"){ const lb=g.hands[0].find(c=>E.isLeft(c,g.trump));
    if(lb){ store.set(K.leftTip,"1"); return `<b>Your jack of ${suitWord(lb.s)} is the left bower.</b> It keeps its own suit on the card. With ${suitWord(g.trump)} trump it counts as a ${E.SUIT_ONE[g.trump].toLowerCase()}, second only to the right bower (the jack of ${suitWord(g.trump)}).`; } }
  const c=E.coach(g,0); return c?c.text:"";
}

function renderTable(app){
  const g=state.g, t=g.trump, me=actor(g)===0;
  // Motion: cards new to your hand fan in once; on a fresh deal the other hands arrive too.
  newCards=new Map(); { const ids=g.hands[0].map(c=>c.id), fresh=ids.filter(id=>!anim.hand.has(id)); if(fresh.length&&["order","call","discard","play"].includes(g.phase)) fresh.forEach((id,i)=>newCards.set(id,i)); anim.hand=new Set(ids); }
  const dealAnim=g.phase==="order"&&g.handNo!==anim.deal&&!g.said.some(Boolean); if(dealAnim) anim.deal=g.handNo;
  const inHand=["order","call","discard","play"].includes(g.phase);
  const seatHtml=(seat,pos)=>{
    const out=(g.sitter===seat||g.sitter2===seat)&&inHand, cards=g.hands?g.hands[seat]:[];
    const hand=seat===0?`<div class="hrow" style="--n:${cards.length};--g:0">${handHtml(0)}</div>`:out?"":cards.map((_,i)=>`<div class="card back${dealAnim?" in":""}"${dealAnim?` style="--i:${i}"`:""} aria-hidden="true"></div>`).join("");
    const chips=[];
    if(g.dealer===seat&&g.phase!=="over") chips.push(`<span class="chip dealer">Dealer</span>`);
    if(g.maker===seat&&inHand) chips.push(`<span class="chip bid">${GLYPH[t]} ${g.alone?"Alone":"Maker"}</span>`);
    else if(g.defender===seat&&inHand) chips.push(`<span class="chip bid">Defending alone</span>`);
    else if((g.phase==="order"||g.phase==="call")&&g.said[seat]) chips.push(`<span class="chip">${esc(g.said[seat])}</span>`);
    if(out) chips.push(`<span class="chip">Sitting out</span>`); else if(g.phase==="play"&&g.tricks[seat]) chips.push(`<span class="chip">${g.tricks[seat]} trick${g.tricks[seat]===1?"":"s"}</span>`);
    const turn=actor(g)===seat, nm=NAMES[seat], rel=seat===2?"partner":"opponent";
    const label=(seat===0?"You":nm+", "+rel)+(g.dealer===seat?", dealer":"")+(out?", sitting out":"")+(g.phase==="play"?", "+g.tricks[seat]+" trick"+(g.tricks[seat]===1?"":"s"):"")+(turn?", to act":"");
    const head=seat===0?`<div class="who" aria-hidden="true"><span class="nm">Your hand</span>${chips.join("")}</div>`
      :`<div class="who" aria-hidden="true"><span class="avatar bot">${BOT_FACE[seat]}</span><span><span class="nm">${nm}</span>${seat===2?`<br><span class="role">Partner</span>`:""}</span>${chips.join("")}</div>`;
    const bub=state.bubble&&state.bubble.seat===seat&&seat!==0?`<span class="bubble" aria-hidden="true">${esc(state.bubble.text)}</span>`:"";
    return `<div class="seat pos-${pos}${out?" out":""}${seat===0?" me":""}${seat===0&&!cards.length?" empty-hand":""}${turn?" turn":""}" role="group" aria-label="${esc(label)}">${bub}${head}<div class="fan" data-seat="${seat}">${hand}</div></div>`;
  };
  // Centre of the felt
  let centre="", side="";
  const deck=`<div class="deck" aria-hidden="true"><div class="card back"></div><div class="card back"></div><div class="card back"></div></div>`;
  if(g.phase==="order"){
    centre=`<div class="upcard" role="group" aria-label="Turned up: ${esc(cardText(g.up))}. ${esc(NAMES[g.dealer])} dealt.">${deck}<div class="played up">${cardEl(g.up,"",'aria-hidden="true"')}</div></div><div class="trick-note">${me?(g.dealer===0?"Pick it up, or pass?":"Order it up, or pass?"):esc(NAMES[g.turn])+" is deciding…"}</div>`;
  } else if(g.phase==="call"){
    centre=`${deck}<div class="trick-note">${GLYPH[g.turnedDown]} ${esc(SUIT_NAME[g.turnedDown])} turned down. ${me?"Name a suit, or pass?":esc(NAMES[g.turn])+" is deciding…"}</div>`;
  } else if(g.phase==="defend"){
    centre=`${deck}<div class="trick-note">${esc(NAMES[g.maker])} went alone. ${me?"Defend alone, or play with your partner?":esc(NAMES[g.turn])+" is deciding…"}</div>`;
  } else if(g.phase==="discard"){
    centre=`${deck}<div class="trick-note">${me?"Pick a card to discard":esc(NAMES[g.dealer])+" is discarding…"}</div>`;
  } else if(g.phase==="play"){
    const full=g.trick.length>=E.trickSize(g), win=full?E.winnerOf(g.trick,t):null;
    const echo=!full&&!g.trick.length&&state.lastTrick&&state.lastTrick.cards&&state.lastTrick.cards.length?state.lastTrick:null;
    const shown=echo?echo.cards:g.trick, winShown=echo?echo.winner:win;
    const lastId=g.trick.length?g.trick[g.trick.length-1].card.id:"", freshPlay=lastId&&lastId!==anim.played; anim.played=lastId;
    const wonKey=full?g.handNo+":"+g.played.length:"", wonNew=wonKey&&wonKey!==anim.won; if(wonKey) anim.won=wonKey;
    const cards=shown.map(x=>`<div class="played p${x.seat}${x.seat===winShown?" win":""}${!echo&&freshPlay&&x.card.id===lastId&&!full?" in":""}" role="group" aria-label="${esc(who(x.seat,"played","played")+" the "+E.cardName(x.card,t))}">${cardEl(x.card,"",'aria-hidden="true"')}</div>`).join("");
    const sitOut=g.sitter===0?`You\'re sitting out — ${esc(NAMES[g.maker])} went alone.`:g.sitter2===0?`You\'re sitting out — ${esc(NAMES[g.defender])} is defending alone.`:"";
    const leadLine=sitOut||esc(who(g.turn,"lead","leads")), wonLine=winShown!=null?`${esc(who(winShown,"won","won"))} the trick`:"";
    // The last trick stays on show until the next lead; say who won it and, still, whose lead it is.
    const note=full?wonLine:echo?(wonLine?`${wonLine} · ${leadLine}`:leadLine):!g.trick.length?leadLine:sitOut;
    centre=`<div class="trick${echo?" echo":""}${winShown!=null?" w"+winShown:""}${wonKey?" won"+(wonNew?"":" gone"):""}" role="group" aria-label="${echo?"Last trick":"Current trick"}">${cards}</div>${note?`<div class="trick-note">${note}</div>`:""}`;
  } else {
    centre=deck;
    const L=g.last;
    if(g.phase==="over"){
      const won=g.winner===0;
      side=`<div class="panel summary" role="status"><div class="result">${won?"You win!":"East & West win."}</div>${L?`<small>${esc(E.describe(L,NAMES))}</small>`:""}<div class="res" aria-label="Final score"><span>${teamName(0)}</span><span></span><b>${g.scores[0]}</b><span>${teamName(1)}</span><span></span><b>${g.scores[1]}</b></div><button id="share-result">Share result</button>${state.server?"":(state.strongNudge&&!isUnlocked()?`<small>You keep beating Standard. Ready for the Strong bots?</small><button id="try-strong">${strongTrialLeft()?"Try Strong free":"Strong bots — Full Table"}</button>`:"")}${state.server?"":`<button id="newgame" class="primary">New game</button><button id="go-home">Home</button>`}</div>`;
    } else {
      const head=L?(L.thrownIn?`<h3>Everyone passed</h3><small>The deal moves on.</small>`:`<h3>${esc(E.describe(L,NAMES))}</h3><div class="res">${[0,1].map(k=>`<span>${teamName(k)}</span><span>${L.tricks[k]} trick${L.tricks[k]===1?"":"s"}</span><b>${L.pts[k]?"+"+L.pts[k]:"0"}</b>`).join("")}<span class="tot">Score</span><span class="tot"></span><b class="tot">${g.scores[0]} · ${g.scores[1]}</b></div>`):"";
      // Online: only the dealer taps Deal; bots deal on the server when it's their seat.
      const canDeal=!state.server||g.dealer===0;
      side=`<div class="panel summary" role="status">${head}${canDeal?`<button id="dealnext" class="primary">${L?"Next hand":"Deal the cards"}</button>`:""}<small>${esc(g.dealer===0?"You deal":NAMES[g.dealer]+" deals")} next</small></div>`;
    }
  }
  // Your controls
  let pad="";
  if(me&&g.phase==="order"){
    const dealerSide=E.team(g.dealer)===0, you=g.dealer===0;
    const canuck=g.opts.alone&&g.opts.canadianLoner&&E.partner(g.dealer)===0;
    const goingAlone=canuck||(state.alone&&g.opts.alone);
    const aloneNote=canuck?" <b>Canadian loner:</b> ordering your partner up means you go alone.":goingAlone&&!dealerSide?" Your partner will sit out.":"";
    pad=`<div class="pad" role="group" aria-label="Order up or pass"><div class="pad-head">${you?`You dealt. <b>Pick it up</b> to make ${suitWord(g.up.s)} trump; you'll take the card and discard one.`:`<b>Order it up</b> to make ${suitWord(g.up.s)} trump. ${dealerSide&&goingAlone?`Your partner sits out and does not pick up the ${esc(cardText(g.up).toLowerCase())}.`:`${dealerSide?"Your partner":esc(NAMES[g.dealer])} picks up the ${esc(cardText(g.up).toLowerCase())}.`}`}${aloneNote}</div>
      <div class="row"><button id="order" class="primary">${you?"Pick it up":"Order it up"}</button><button id="pass">Pass</button></div>
      ${g.opts.alone&&!canuck?`<div class="row"><button id="alone" aria-pressed="${state.alone}" aria-label="Go alone">${state.alone?"Going alone ✓":"Go alone"}</button></div>`:""}</div>`;
  } else if(me&&g.phase==="defend"){
    pad=`<div class="pad" role="group" aria-label="Defend alone?"><div class="pad-head">${esc(NAMES[g.maker])} is going alone. <b>Defend alone</b> and your partner sits out too: euchre them alone for 4 points.</div>
      <div class="row"><button id="defend-alone" class="primary">Defend alone</button><button id="defend-help">Play with partner</button></div></div>`;
  } else if(me&&g.phase==="call"){
    const stuck=g.dealer===0&&g.opts.stickDealer;
    const aloneNote=state.alone&&g.opts.alone?" Your partner will sit out.":"";
    pad=`<div class="pad" role="group" aria-label="Name trump"><div class="pad-head">${stuck?"You're the dealer and everyone passed, so you're <b>stuck</b>: name a suit.":`Name trump (not ${suitWord(g.turnedDown)}), or pass.`}${aloneNote}</div>
      <div class="row" role="group" aria-label="Suit">${E.SUITS.filter(s=>s!==g.turnedDown).map(s=>`<button class="${RED.has(s)?"red":""}" data-suit="${s}" aria-label="${SUIT_NAME[s]}">${GLYPH[s]} ${SUIT_NAME[s]}</button>`).join("")}</div>
      <div class="row">${stuck?"":`<button id="pass">Pass</button>`}${g.opts.alone?`<button id="alone" aria-pressed="${state.alone}" aria-label="Go alone">${state.alone?"Going alone ✓":"Go alone"}</button>`:""}</div></div>`;
  } else if(me&&g.phase==="discard"){
    pad=`<div class="actionbar"><button id="discard" class="primary" ${state.selected.length!==1?"disabled":""}>Discard${state.selected.length?" the "+esc(cardText(g.hands[0].find(c=>c.id===state.selected[0])).toLowerCase()):" (pick a card)"}</button></div>`;
  }
  // Heads-up display: trump and who made it, score to the target
  const mk=g.maker, tk=k=>E.teamTricks(g,k);
  const hudMid=inHand&&t?`<div class="big">${GLYPH[t]} ${esc(SUIT_NAME[t])} ${t?"trump":""}</div><div class="small">${mk===0?"You":esc(NAMES[mk])} ${g.alone?"went alone":"called it"}${g.phase==="play"?` · tricks ${tk(0)}–${tk(1)}`:""}</div>`
    :g.phase==="order"?`<div class="big">Turned up ${esc(g.up.r)}${GLYPH[g.up.s]}</div><div class="small">Round one</div>`
    :g.phase==="call"?`<div class="big">Name trump</div><div class="small">Round two</div>`:"";
  const hud=`<div class="hud"><button id="menu" class="icon-btn" aria-label="Game menu">☰</button><div class="contract" aria-live="off">${hudMid}</div><div class="score" role="group" aria-label="${state.daily?`Today's hand, tricks: you and North ${tk(0)}, East and West ${tk(1)}`:`Score: you and North ${g.scores[0]}, East and West ${g.scores[1]}, playing to ${g.opts.target}`}"><span>Us</span><b>${state.daily?tk(0):g.scores[0]}</b><span>Them</span><b>${state.daily?tk(1):g.scores[1]}</b><small>${state.daily?"tricks":"to "+g.opts.target}</small></div></div>`;
  const trickPanel=g.phase==="play"&&t?(()=>{ const left=Math.max(...[0,1,2,3].filter(s=>E.active(g,s)).map(s=>g.hands[s].length)), mt=E.team(mk), need=3-tk(mt);
    const note=need<=0?(tk(mt)===5?"All five taken.":`${mt===0?"Your team":"East & West"} made it.`):tk(1-mt)>=3?`${mt===0?"Your team is":"East & West are"} euchred.`:`${mt===0?"You":"They"} need ${need} more trick${need===1?"":"s"}`;
    const pip=(n,c)=>Array.from({length:n},()=>`<i class="${c}"></i>`).join("");
    return `<div class="panel tricks" role="group" aria-label="Tricks: us ${tk(0)}, them ${tk(1)}. ${esc(note)}"><div class="tlabel">Tricks</div><div class="trow"><span>Us</span><b>${tk(0)}</b></div><div class="trow"><span>Them</span><b>${tk(1)}</b></div><div class="pips" aria-hidden="true">${pip(tk(0),"us")}${pip(tk(1),"them")}${pip(5-tk(0)-tk(1),"")}</div><div class="tnote">${esc(note)}</div></div>`; })():"";
  const tip=coachTip(g);
  const netBar=state.daily?dailyBar():state.server&&window.EuchreNet?window.EuchreNet.netBarHtml():"";
  const netFoot=state.server&&window.EuchreNet?window.EuchreNet.netFooterHtml():"";
  app.innerHTML=`<div class="tbl${pad?" acting":""}${pad&&g.phase!=="discard"?" compact":""}">${netBar}${hud}<div class="arena">${seatHtml(2,"top")}${seatHtml(1,"left")}<div class="center">${centre}</div>${seatHtml(3,"right")}</div><div class="side">${side}${trickPanel}${tip&&!side?`<div class="coach" role="note">${tip}</div>`:""}${pad}</div>${seatHtml(0,"bottom")}<div class="footer">${undoAllowed()&&state.undo.length&&g.phase!=="over"?`<button id="undo" aria-label="Undo your last move">Undo</button>`:""}${netFoot}</div></div>`;
  // Wire up. A quick second tap on the same control is ignored.
  const taps={}; const tap=(fn,key)=>(...a)=>{ const n=Date.now(); if(n-(taps[key]||0)<300) return; taps[key]=n; fn(...a); };
  const on=(id,f)=>{ const el=document.getElementById(id); if(el) el.onclick=tap(f,id); };
  on("menu",openMenu); on("undo",undo); on("go-home",goHome); on("share-result",shareEuchreResult);
  on("newgame",()=>{ if(state.trial&&!isUnlocked()){ state.trial=false; goHome(); appAlert("That was your free Strong game. Strong is part of Full Table."); return; } startGame(state.practice); });
  on("try-strong",()=>{ if(strongTrialLeft()) strongTrialSheet(); else showPaywall(()=>{ state.aiLevel="strong"; store.set(K.level,"strong"); startGame(false); },"euchre"); });
  on("dealnext",()=>{ dealNext(); if(!state.server) saveGame(); });
  on("order",()=>act({type:"order",alone:state.alone},true)); on("pass",()=>{ state.alone=false; act({type:"pass"},true); });
  on("alone",()=>{ state.alone=!state.alone; render(); });
  on("defend-alone",()=>act({type:"defend",alone:true},true)); on("defend-help",()=>act({type:"defend",alone:false},true));
  on("discard",()=>{ if(state.selected.length===1) act({type:"discard",id:state.selected[0]},true); });
  app.querySelectorAll("[data-suit]").forEach(b=>b.onclick=tap(()=>act({type:"call",suit:b.dataset.suit,alone:state.alone},true),"suit"));
  app.querySelectorAll(".seat.me .card").forEach(el=>el.onclick=tap(()=>{
    const g=state.g, c=g.hands[0].find(x=>x.id===el.dataset.id); if(!c||actor(g)!==0) return;
    if(g.phase==="discard"){ state.selected=state.selected[0]===c.id?[]:[c.id]; render(); return; }
    if(g.phase==="play"){ if(el.classList.contains("bad")){ fx("illegal"); announce("You must follow suit."); return; } act({type:"play",id:c.id},true); }
  },"card"));
  if(state.server&&window.EuchreNet) window.EuchreNet.wireTable();
  layoutHand();
  // Announce turns for VoiceOver, and give a light tap when it's your move.
  let key="",msg="";
  if(g.phase==="over"){ key="over"+g.handNo; msg=g.winner===0?"You win.":"East and West win."; }
  else if(me){ key=g.handNo+g.phase+g.trick.length+g.played.length; msg=g.phase==="order"?"Your turn: order it up or pass.":g.phase==="call"?"Your turn: name trump or pass.":g.phase==="discard"?"Pick a card to discard.":"Your turn to play."; }
  if(key&&key!==lastTurnKey){ announce(msg); if(g.phase!=="over") fx("turn"); }
  lastTurnKey=key;
}

// ---- Shell -----------------------------------------------------------------------------------------------------
const GLYPH_RE=/[\u2660\u2663\u2665\u2666](?!\uFE0E)/g; // keep suit symbols as text, never colour emoji, on iOS
const SUIT_OF={"\u2660":"S","\u2663":"C","\u2665":"H","\u2666":"D"};
// Four-colour suits: wrap each suit symbol outside a card in a span the stylesheet can colour.
function suitWrap(n){ const p=n.parentNode; if(!p||!p.closest||document.body.dataset.suits!=="four"||p.closest(".card,.sg,script,style,textarea,option,title,select")||!/[\u2660\u2663\u2665\u2666]/.test(n.data)) return; const f=document.createDocumentFragment(); for(const s of n.data.split(/([\u2660\u2663\u2665\u2666]\uFE0E?)/)){ if(!s) continue; const k=SUIT_OF[s[0]]; if(k){ const e=document.createElement("span"); e.className="sg sg-"+k; e.textContent=s; f.appendChild(e); } else f.appendChild(document.createTextNode(s)); } p.replaceChild(f,n); }
function textGlyphNode(n){ if(n.nodeType===3){ if(GLYPH_RE.test(n.data)){ GLYPH_RE.lastIndex=0; n.data=n.data.replace(GLYPH_RE,m=>m+"\uFE0E"); } GLYPH_RE.lastIndex=0; suitWrap(n); return; } if(n.nodeType===1){ const w=document.createTreeWalker(n,NodeFilter.SHOW_TEXT), L=[]; let t; while((t=w.nextNode())) L.push(t); L.forEach(textGlyphNode); } }
textGlyphNode(document.body); new MutationObserver(ms=>{ for(const m of ms){ if(m.type==="characterData") textGlyphNode(m.target); else m.addedNodes.forEach(textGlyphNode); } }).observe(document.body,{subtree:true,childList:true,characterData:true});
for(const ev of ["touchend","click","keydown"]) document.addEventListener(ev,unlockAudio,true);
document.addEventListener("keydown",e=>{ const t=e.target; if((e.key==="Enter"||e.key===" ")&&t&&t.matches&&t.matches('.card[role=button][tabindex],.home-card[role=button]')){ e.preventDefault(); t.click(); } });
window.addEventListener("resize",()=>{ if(state.screen==="table") layoutHand(); nb.sync(); });
function textSizeRatio(){ try{ if(!CSS.supports("font","-apple-system-body")) return 1; const el=document.createElement("div"); el.style.cssText="position:absolute;visibility:hidden;font:-apple-system-body"; document.body.appendChild(el); const px=parseFloat(getComputedStyle(el).fontSize); el.remove(); return px>0?px/17:1; }catch(e){ return 1; } }
function applyTextSize(sysRatio){
  // Same base as Five Hundred (17 px) with Normal / Larger / Largest.
  const pref=TEXT_SIZES[textPref()]||1;
  const r=Math.max(.85,Math.min(2,(Number(sysRatio)||1)*pref));
  const root=document.documentElement;
  root.style.fontSize=(17*r).toFixed(2)+"px";
  root.classList.toggle("bigtext",pref>=1.5||r>=1.4);
  if(state.screen==="table") layoutHand();
}
applyTextSize(textSizeRatio()); document.addEventListener("visibilitychange",()=>{ if(document.visibilityState==="visible") applyTextSize(textSizeRatio()); });
// GAME-NIGHTS-BEGIN (identical in index.html and euchre/app.js; tests/web/sim/game-nights.mjs checks both copies and core.ts GAME_NIGHTS)
const KT_GAME_NIGHTS={tz:"America/New_York",lengthMin:120,weekly:[{weekday:1,time:"20:30",game:"euchre"},{weekday:4,time:"20:30",game:"fivehundred"}],nightly:[{from:"2026-12-21",to:"2027-01-03",time:"20:30",game:"both",name:"Holiday Card Night"}]};
function ktGnValid(s){
  try{
    if(!s||typeof s!=="object"||typeof s.tz!=="string"||!(s.lengthMin>0)||!Array.isArray(s.weekly)||!Array.isArray(s.nightly)) return false;
    new Intl.DateTimeFormat("en-US",{timeZone:s.tz});
    const g=x=>x==="euchre"||x==="fivehundred"||x==="both", t=x=>/^([01]\d|2[0-3]):[0-5]\d$/.test(x), d=x=>/^\d{4}-\d\d-\d\d$/.test(x);
    return s.weekly.every(w=>w&&Number.isInteger(w.weekday)&&w.weekday>=0&&w.weekday<=6&&t(w.time)&&g(w.game))&&s.nightly.every(n=>n&&d(n.from)&&d(n.to)&&t(n.time)&&g(n.game));
  }catch(e){ return false; }
}
// Minutes the zone is ahead of UTC at that instant (handles daylight time).
function ktGnZoneOffset(ms,tz){
  const p={}; for(const x of new Intl.DateTimeFormat("en-US",{timeZone:tz,hourCycle:"h23",year:"numeric",month:"numeric",day:"numeric",hour:"numeric",minute:"numeric",second:"numeric"}).formatToParts(new Date(ms))) p[x.type]=+x.value;
  return Date.UTC(p.year,p.month-1,p.day,p.hour%24,p.minute,p.second)-Math.floor(ms/1000)*1000;
}
// The UTC instant when the clocks in `tz` read y-m-d hh:mm (run twice so a daylight change settles).
function ktGnInstant(y,m,d,hh,mm,tz){
  const guess=Date.UTC(y,m-1,d,hh,mm); let t=guess-ktGnZoneOffset(guess,tz); t=guess-ktGnZoneOffset(t,tz); return t;
}
function ktGnDay(ms,tz){
  const p={}; for(const x of new Intl.DateTimeFormat("en-US",{timeZone:tz,year:"numeric",month:"numeric",day:"numeric"}).formatToParts(new Date(ms))) p[x.type]=+x.value;
  return [p.year,p.month,p.day];
}
function ktGnYmd(y,m,d){ return y+"-"+String(m).padStart(2,"0")+"-"+String(d).padStart(2,"0"); }
// The night that is on now (start <= now < end) or the soonest one in the next 14 days; null when none.
function nextGameNight(s,nowMs){
  if(!ktGnValid(s)) return null;
  const [y,m,d]=ktGnDay(nowMs,s.tz); let best=null;
  for(let k=-1;k<=15;k++){
    const c=new Date(Date.UTC(y,m-1,d+k)), cy=c.getUTCFullYear(), cm=c.getUTCMonth()+1, cd=c.getUTCDate(), ymd=ktGnYmd(cy,cm,cd);
    const hol=s.nightly.filter(n=>n.from<=ymd&&ymd<=n.to);
    for(const e of (hol.length?hol:s.weekly.filter(w=>w.weekday===c.getUTCDay()))){
      const start=ktGnInstant(cy,cm,cd,+e.time.slice(0,2),+e.time.slice(3),s.tz), end=start+s.lengthMin*60000;
      if(end<=nowMs||start>nowMs+14*864e5) continue;
      if(!best||start<best.start) best={start,end,game:e.game,name:e.name||"",live:start<=nowMs};
    }
  }
  return best;
}
function ktGnLabel(g,short){ return g==="euchre"?"Euchre":g==="fivehundred"?(short?"500":"Five Hundred"):"500 & Euchre"; }
function ktGnClock(h,m){ return ((h+11)%12+1)+":"+String(m).padStart(2,"0")+" "+(h<12?"AM":"PM"); }
function ktGnWhen(start,nowMs){
  const f=(ms,o)=>new Date(ms).toLocaleString("en-US",o).replace(/[  ]/g," "), key=ms=>f(ms,{year:"numeric",month:"numeric",day:"numeric"});
  const day=key(start)===key(nowMs)?"Tonight":key(start)===key(nowMs+864e5)?"Tomorrow":f(start,{weekday:"short",month:"short",day:"numeric"});
  return day+" · "+f(start,{hour:"numeric",minute:"2-digit"});
}
function ktGnBannerText(n,nowMs){ return n.live?"Game night is on now: "+ktGnLabel(n.game):"Game night: "+ktGnLabel(n.game)+" · "+ktGnWhen(n.start,nowMs); }
function ktGnList(a){ return a.length<3?a.join(" and "):a.slice(0,-1).join(", ")+", and "+a[a.length-1]; }
const KT_GN_DAYS=["Sundays","Mondays","Tuesdays","Wednesdays","Thursdays","Fridays","Saturdays"];
function ktGnZoneName(tz){ return tz==="America/New_York"?"Eastern":tz==="America/Chicago"?"Central":tz==="America/Denver"?"Mountain":tz==="America/Los_Angeles"?"Pacific":tz; }
// One short line for the Find a table panel, from the weekly nights.
function ktGnScheduleLine(s){
  if(!ktGnValid(s)||!s.weekly.length) return "";
  const w=s.weekly.slice().sort((a,b)=>a.weekday-b.weekday), t=w[0].time, same=w.every(x=>x.time===t);
  const days=ktGnList(w.map(x=>KT_GN_DAYS[x.weekday]+" ("+ktGnLabel(x.game,true)+")"));
  return "Game nights: "+days+(same?" at "+ktGnClock(+t.slice(0,2),+t.slice(3))+" "+ktGnZoneName(s.tz):"")+" — more people play then.";
}
// Reminders for KTNative.scheduleReminders: 15 minutes before each night, in the schedule's time zone (iOS weekdays 1=Sunday).
function ktGnReminders(s,nowMs){
  const out=[], body=e=>ktGnLabel(e.game)+" tables open at "+ktGnClock(+e.time.slice(0,2),+e.time.slice(3))+" "+ktGnZoneName(s.tz)+". Find a table in Kitchen Table.";
  const early=e=>{ let m=+e.time.slice(0,2)*60+ +e.time.slice(3)-15, back=0; if(m<0){ m+=1440; back=1; } return {hour:Math.floor(m/60),minute:m%60,back}; };
  const ymdIn=(n,ymd)=>n.from<=ymd&&ymd<=n.to;
  // A repeating weekday reminder would keep naming one game on a holiday date that falls on that weekday.
  const clashes=w=>{
    for(const n of s.nightly){
      if(n.game===w.game&&n.time===w.time) continue;
      for(let c=Date.UTC(+n.from.slice(0,4),+n.from.slice(5,7)-1,+n.from.slice(8)), end=Date.UTC(+n.to.slice(0,4),+n.to.slice(5,7)-1,+n.to.slice(8)); c<=end; c+=864e5){
        if(new Date(c).getUTCDay()===w.weekday) return true;
      }
    }
    return false;
  };
  const seen=new Set();
  const pushOne=(id,e,y,m,d)=>{
    const t=early(e); let ry=y,rm=m,rd=d;
    if(t.back){ const p=new Date(Date.UTC(y,m-1,d)-864e5); ry=p.getUTCFullYear(); rm=p.getUTCMonth()+1; rd=p.getUTCDate(); }
    if(ktGnInstant(ry,rm,rd,t.hour,t.minute,s.tz)<=nowMs||seen.has(id)) return false;
    seen.add(id);
    out.push({id,title:"Card night starts soon",body:body(e),year:ry,month:rm,day:rd,hour:t.hour,minute:t.minute,timeZone:s.tz,repeats:false});
    return true;
  };
  const repeating=new Set();
  for(const w of s.weekly){
    const t=early(w);
    if(!clashes(w)){
      repeating.add(w.weekday);
      out.push({id:"w"+w.weekday,title:"Card night starts soon",body:body(w),weekday:(w.weekday-t.back+7)%7+1,hour:t.hour,minute:t.minute,timeZone:s.tz,repeats:true});
      continue;
    }
    const [y,m,d]=ktGnDay(nowMs,s.tz); let got=0;
    for(let k=0;k<160&&got<8;k++){
      const c=new Date(Date.UTC(y,m-1,d+k)), cy=c.getUTCFullYear(), cm=c.getUTCMonth()+1, cd=c.getUTCDate();
      if(c.getUTCDay()!==w.weekday) continue;
      const ymd=ktGnYmd(cy,cm,cd);
      if(s.nightly.some(n=>ymdIn(n,ymd)&&(n.game!==w.game||n.time!==w.time))) continue;
      if(pushOne("w"+ymd.replace(/-/g,""),w,cy,cm,cd)) got++;
    }
  }
  for(const n of s.nightly){
    for(let c=Date.UTC(+n.from.slice(0,4),+n.from.slice(5,7)-1,+n.from.slice(8)), end=Date.UTC(+n.to.slice(0,4),+n.to.slice(5,7)-1,+n.to.slice(8)); c<=end; c+=864e5){
      const dt=new Date(c), y=dt.getUTCFullYear(), m=dt.getUTCMonth()+1, d=dt.getUTCDate(), wd=dt.getUTCDay();
      if(repeating.has(wd)){ const w=s.weekly.find(x=>x.weekday===wd); if(w&&w.game===n.game&&w.time===n.time) continue; }
      pushOne("n"+ktGnYmd(y,m,d).replace(/-/g,""),n,y,m,d);
    }
  }
  return out;
}
// GAME-NIGHTS-END
// ---- Game nights (schedule, banner, reminders). The schedule block above is the app's default; the server can send a newer one (op game_nights). ----
const GN={s:null,tried:0,done:false,busy:false,ensured:false};
function gnCached(){ try{ const s=JSON.parse(localStorage.getItem("kt_game_nights")); return ktGnValid(s)?s:null; }catch(e){ return null; } }
function gnSchedule(){ return GN.s||(GN.s=gnCached()||KT_GAME_NIGHTS); }
function gnOn(){ try{ return localStorage.getItem("kt_gamenight_reminders")==="on"; }catch(e){ return false; } }
function gnSetOn(v){ try{ localStorage.setItem("kt_gamenight_reminders",v?"on":"off"); }catch(e){} }
// Reminders need the native KTNative plugin; web, the website and older builds have none, so the button hides.
function gnPlugin(){ if(isClip()||isSite()) return null; const P=nativePlugin("KTNative"); return P&&typeof P.scheduleReminders==="function"?P:null; }
function gnReschedule(){ const P=gnPlugin(); if(!P||!gnOn()) return; try{ const q=P.scheduleReminders({reminders:ktGnReminders(gnSchedule(),Date.now())}); if(q&&q.catch) q.catch(()=>{}); }catch(e){} }
// One-shots (holiday nights) only cover the next stretch, so refresh them once each time Home opens.
function gnEnsureReminders(){ if(GN.ensured) return; GN.ensured=true; gnReschedule(); }
async function gnFetch(){
  if(isClip()||GN.done||GN.busy||Date.now()-GN.tried<30000) return;
  GN.tried=Date.now(); GN.busy=true;
  try{
    const r=window.EuchreNet&&await window.EuchreNet.fetchGameNights(); if(!r) return; // no account yet, or slow: try again later
    GN.done=true; // an old server answers unknown_op: keep the built-in schedule for this session
    const n=r&&r.data&&r.data.schedule;
    if(!ktGnValid(n)) return;
    const changed=JSON.stringify(n)!==JSON.stringify(gnSchedule());
    GN.s=n; try{ localStorage.setItem("kt_game_nights",JSON.stringify(n)); }catch(e){}
    if(changed){ gnReschedule(); gnRefresh(); }
  }catch(e){} finally{ GN.busy=false; }
}
function gnBannerHtml(){ try{ return gnBannerHtml_(); }catch(e){ return ""; } } // a missing Date or Intl must never break Home
function gnBannerHtml_(){
  if(isClip()) return "";
  const now=Date.now(), n=nextGameNight(gnSchedule(),now); if(!n) return "";
  return `<div id="gn-banner" class="sub-panel" style="margin:8px 0;padding:10px 12px"><p class="sub" id="gn-text" style="margin:0 0 6px">${esc(ktGnBannerText(n,now)).replace(/(\d{1,2}:\d{2}) ([AP]M)/,'<span class="gn-time">$1 $2</span>')}</p>${n.live?`<button class="mode-btn primary" id="gn-find">Find a table</button>`:""}${gnPlugin()?`<button id="gn-remind" style="background:none;border:0;color:inherit;font:inherit;text-decoration:underline;padding:6px 0">${gnOn()?"Reminders on":"Remind me"}</button>`:""}</div>`;
}
function gnPanelHtml(){ try{ return gnPanelHtml_(); }catch(e){ return ""; } }
function gnPanelHtml_(){
  if(isClip()) return "";
  const s=gnSchedule(), line=ktGnScheduleLine(s); if(!line) return "";
  const now=Date.now(), n=nextGameNight(s,now);
  return `<p class="sub" style="margin:0 2px 8px">${esc(line)}</p>${n?`<p class="sub" style="margin:0 2px 8px">${esc(ktGnBannerText(n,now))}</p>`:""}`;
}
function gnWaitingHtml(mq){ const c=mq&&mq.status==="waiting"?mq.waiting_count:0; return c>0?`<p class="sub" id="net-waiting" style="margin:0 2px 8px">${c} other player${c===1?"":"s"} looking now</p>`:""; }
function gnWire(){
  const f=document.getElementById("gn-find"), r=document.getElementById("gn-remind");
  if(f) f.onclick=()=>{ const n=nextGameNight(gnSchedule(),Date.now()); if(n&&n.live) openFind(n.game==="both"?"euchre":n.game); };
  if(r) r.onclick=gnRemindTap;
}
function gnRefresh(){
  const el=document.getElementById("gn-banner"); if(!el) return;
  const t=document.createElement("div"); t.innerHTML=gnBannerHtml(); const nw=t.firstElementChild;
  if(!nw) el.remove(); else { el.replaceWith(nw); gnWire(); }
}
async function gnRemindTap(){
  const P=gnPlugin(); if(!P) return;
  if(gnOn()){
    appConfirm("Turn off game night reminders?",()=>{ try{ const q=P.cancelReminders&&P.cancelReminders(); if(q&&q.catch) q.catch(()=>{}); }catch(e){} gnSetOn(false); gnRefresh(); },"Turn off");
    return;
  }
  try{
    const res=await P.scheduleReminders({reminders:ktGnReminders(gnSchedule(),Date.now())});
    if(res&&res.granted===false){ gnSetOn(false); appAlert("Notifications are off for Kitchen Table. You can turn them on in iPhone Settings."); }
    else gnSetOn(true);
  }catch(e){ appAlert("Couldn't set reminders just now. Please try again."); }
  gnRefresh();
}
setInterval(()=>{ const el=document.getElementById("gn-banner"); if(el&&!el.contains(document.activeElement)) gnRefresh(); },30000);
// ---- Links from App Store In-App Events: kitchentable500://find/euchre or find/500 (page form ?find=euchre) ----
function linkFind(url){ const m=String(url||"").match(/(?:find\/|[?&]find=)(500|fivehundred|euchre)(?![A-Za-z0-9])/i); return m?(m[1].toLowerCase()==="euchre"?"euchre":"fivehundred"):""; }
// Opens Euchre's Find a table panel (or Five Hundred's). It never joins the queue by itself, and never pulls you out of an online table.
function openFind(game){
  if(isClip()||state.server) return;
  const playing=state.screen==="table"&&!!state.g;
  const go=()=>{
    if(playing){ clearTimeout(state.timer); state.token++; if(!state.daily) clearSave(); state.g=null; }  // like Home: leaving a bot game ends it
    if(game==="fivehundred"){ location.href="../index.html?game=500&find=500"; return; }
    state.screen="home"; state.homeMode="live"; render();
    const focus=()=>{ const b=document.getElementById("net-match"); if(b&&b.scrollIntoView) try{ b.scrollIntoView({block:"center"}); }catch(e){} };
    if(window.EuchreNet) window.EuchreNet.netStart().then(()=>{ render(); focus(); }).catch(()=>render()); else focus();
  };
  if(playing){ appConfirm("Leave this game to find a table?",go,"Find a table"); return; }
  go();
}
// Native links. The launch link comes back on every page load of a session, so act on it once (shared with Five Hundred).
try{
  const AppL=nativePlugin("App");
  if(AppL){
    AppL.addListener("appUrlOpen",e=>{ const g=linkFind(e&&e.url); if(g) openFind(g); });
    if(AppL.getLaunchUrl) AppL.getLaunchUrl().then(r=>{ const u=r&&r.url, g=linkFind(u); if(!g) return; try{ if(sessionStorage.getItem("kt_launch_url")===u) return; sessionStorage.setItem("kt_launch_url",u); }catch(e){} openFind(g); }).catch(()=>{});
  }
}catch(e){}
// Resume an unfinished bot game before the welcome sheet. Invite links open Play with Friends. ?find=euchre opens Find a table.
(function boot(){
  // The game picker's Today's hand button leaves a one-time note. Taken at once, so a reload never repeats it.
  let today=null; try{ today=sessionStorage.getItem("kt_euchre_today"); sessionStorage.removeItem("kt_euchre_today"); }catch(e){}
  if(linkFind(location.search)==="euchre"){ render(); openFind("euchre"); return; }
  const code=(()=>{ try{ const q=new URLSearchParams(location.search); return (q.get("code")||q.get("join")||"").toUpperCase().replace(/[^A-Z0-9]/g,""); }catch(e){ return ""; } })();
  if(code&&/^[A-Z0-9]{6}$/.test(code)&&window.EuchreNet){
    state.homeMode="live"; render();
    window.EuchreNet.netStart().then(()=>window.EuchreNet.openJoinLink(location.href)).catch(()=>render());
    return;
  }
  // Today's hand never writes or clears the saved game, so it can go ahead of resuming it.
  if(today&&!isClip()){ if(dailyLoad()[dayKey()]) dailySee(); else startDaily(); return; }
  if(loadSavedGame()){ render(); }
  else { render(); setTimeout(maybeWelcome,300); }
})();
function maybeWelcome(){
  if(state.screen!=="home"||store.get(K.welcomed)) return; if(navigator.webdriver&&!String(location.hash).includes("welcome")) return; store.set(K.welcomed,"1");
  appSheet("Welcome to Euchre",["Have you played Euchre before?"],[
    {label:"I'm new",run:()=>appSheet("Let's learn",["Short picture slides, then a practice game where a coach suggests every move."],[{label:"Not now"},{label:"Start",primary:true,run:()=>showTutorial(0,()=>startGame(true))}],{cls:"welcome"})},
    {label:"I've played",primary:true,run:()=>appSheet("Welcome back",["Want a quick look at the house rules? This table plays "+houseLine()+"."],[{label:"No thanks"},{label:"Show the rules",primary:true,run:showRules}],{cls:"welcome"})}],{cls:"welcome",top:heroFan()+'<div class="welcome-kicker">KITCHEN TABLE</div>'});
}
window.__euchre={state,E,BOT_LINES,TALK_OPP,TALK_PARTNER,tableTalk,handTalk,talkOnce:()=>talkOnce,render,act,startGame,startDaily,rulesHtml,saveGame,loadSavedGame,clearSave,feltChoice,strongTrialLeft,undo,EuchreNet:window.EuchreNet}; // test hook
