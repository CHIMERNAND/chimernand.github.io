// Kitchen Table: Euchre — rules engine and bots.
// Pure functions over plain objects: no DOM, no timers. The app (index.html) and the Node tests both load this file.
// Seats 0–3 go clockwise: 0 South (you), 1 West, 2 North (partner), 3 East. Teams: seats 0 & 2 are team 0, 1 & 3 team 1.
(function(root){
"use strict";

const SUITS = ["S","C","D","H"];
const RANKS24 = ["9","10","J","Q","K","A"];
const RANKS32 = ["7","8","9","10","J","Q","K","A"];
const SUIT_NAME = {S:"Spades",C:"Clubs",D:"Diamonds",H:"Hearts"};
const SUIT_ONE = {S:"Spade",C:"Club",D:"Diamond",H:"Heart"};
const RANK_NAME = {"7":"Seven","8":"Eight","9":"Nine","10":"Ten",J:"Jack",Q:"Queen",K:"King",A:"Ace"};
const PARTNER_SUIT = {S:"C",C:"S",D:"H",H:"D"}; // same colour: home of the left bower

// House rules. Defaults are a common Michigan kitchen table.
const DEFAULT_OPTS = {
  target: 10,          // points to win
  stickDealer: true,   // round two: the dealer can't pass and must name a suit
  alone: true,         // the maker may go alone
  deck: 24,            // 24 cards (9–A); 32 adds the 7s and 8s
  canadianLoner: false,// the dealer's partner who orders the dealer up must go alone
  defendAlone: false,  // against a lone maker, one defender may also go alone; euchring them then scores 4
};
function opts(o){ return Object.assign({}, DEFAULT_OPTS, o||{}); }

const team = s => s % 2;
const partner = s => (s + 2) % 4;
const left = s => (s + 1) % 4;

// ---- Cards -------------------------------------------------------------------------------------------------
function makeDeck(o){ o=opts(o); const R=o.deck===32?RANKS32:RANKS24; const d=[]; for(const s of SUITS) for(const r of R) d.push({r,s,id:r+s}); return d; }
// Small seeded PRNG so a hand can be replayed exactly (tests, undo, bug reports).
function rng(seed){ let a=(seed>>>0)||0x9e3779b9; return ()=>{ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
function shuffle(a, rand){ rand=rand||Math.random; const b=a.slice(); for(let i=b.length-1;i>0;i--){ const j=Math.floor(rand()*(i+1)); [b[i],b[j]]=[b[j],b[i]]; } return b; }

const isRight = (c,t) => !!t && c.r==="J" && c.s===t;
const isLeft  = (c,t) => !!t && c.r==="J" && c.s===PARTNER_SUIT[t];
// The suit a card belongs to once trump is known: the left bower is a trump card, not a card of its printed suit.
function suitOf(c,t){ return isLeft(c,t) ? t : c.s; }
function bower(c,t){ return isRight(c,t) ? "Right" : isLeft(c,t) ? "Left" : ""; }
function rankIdx(c){ return RANKS32.indexOf(c.r); }
// Trick power: right bower 100, left bower 99, other trump 50+, the led suit 10+, anything else can't win.
function power(c,t,lead){
  if(isRight(c,t)) return 100; if(isLeft(c,t)) return 99;
  const s=suitOf(c,t); if(s===t) return 50+rankIdx(c); if(s===lead) return 10+rankIdx(c); return 0;
}
function cardName(c,t){
  const b=bower(c,t);
  return RANK_NAME[c.r]+" of "+SUIT_NAME[c.s]+(b?" ("+(b==="Right"?"right bower, highest trump":"left bower, second-highest trump")+")":"");
}
function legal(hand,lead,t){ if(!lead) return hand.slice(); const f=hand.filter(c=>suitOf(c,t)===lead); return f.length?f:hand.slice(); }
function winnerOf(trick,t){ if(!trick.length) return -1; const lead=suitOf(trick[0].card,t); let b=trick[0]; for(const x of trick) if(power(x.card,t,lead)>power(b.card,t,lead)) b=x; return b.seat; }
function sortHand(h,t){
  // Trump first (bowers on top), then alternate colours so suits never sit beside their twin.
  const order=t?(RED_SET.has(t)?[t,"S",PARTNER_SUIT[t],"C"]:[t,"H",PARTNER_SUIT[t],"D"]):["S","H","C","D"];
  const g=c=>order.indexOf(suitOf(c,t)); return h.sort((a,b)=>g(a)-g(b)||power(b,t,suitOf(b,t))-power(a,t,suitOf(a,t)));
}
const RED_SET=new Set(["H","D"]);

// ---- Game state ------------------------------------------------------------------------------------------------
// phase: "deal" (waiting for the dealer) → "order" (round one: order up the turned card or pass) → "call" (round two:
// name another suit or pass) → "discard" (dealer picked up; drops one) → "play" → "deal" again, or "over".
function newGame(o, dealer){ o=opts(o); return {opts:o, dealer:dealer==null?1:dealer, scores:[0,0], phase:"deal", handNo:0, history:[], winner:null}; }

function deal(g, seed){
  const o=g.opts, rand=seed==null?Math.random:rng(seed); const d=shuffle(makeDeck(o),rand);
  const hands=[[],[],[],[]]; // dealt in the usual 3-2 / 2-3 rhythm; it doesn't change anything but the order cards arrive
  let k=0; for(const pass of [[3,2,3,2],[2,3,2,3]]) for(let i=0;i<4;i++){ const s=(g.dealer+1+i)%4; for(let n=0;n<pass[i];n++) hands[s].push(d[k++]); }
  const up=d[k++], kitty=d.slice(k);
  hands.forEach(h=>sortHand(h,null));
  return Object.assign({}, g, {phase:"order", handNo:g.handNo+1, seed, hands, up, kitty, turnedDown:null, turn:left(g.dealer), passes:0,
    trump:null, maker:null, alone:false, sitter:null, sitter2:null, defender:null, defendAsked:0, pickup:false, trick:[], tricks:[0,0,0,0], leader:null, played:[], said:[null,null,null,null], last:null});
}

// sitter: the lone maker's partner; sitter2: the partner of a defender who went alone too.
function active(g,s){ return s!==g.sitter&&s!==g.sitter2; }
function nextActive(g,s){ let n=left(s); for(let i=0;i<3&&!active(g,n);i++) n=left(n); return n; }
// After trump is made: a lone maker may be answered by a lone defender (defendAlone), then the dealer discards
// (unless sitting out) and play starts.
function afterMaking(base){
  if(base.alone&&base.opts.defendAlone) return Object.assign(base, {phase:"defend", turn:left(base.maker), defendAsked:0});
  return toDiscard(base);
}
function toDiscard(g){
  if(g.pickup&&active(g,g.dealer)) return Object.assign(g, {phase:"discard", turn:g.dealer});
  if(g.pickup){ const hands=g.hands.map(h=>h.slice()); hands[g.dealer]=hands[g.dealer].filter(c=>c.id!==g.up.id); return startPlay(Object.assign(g, {hands, kitty:g.kitty.concat([g.up])})); }
  return startPlay(g);
}

// One move. Returns a new state; throws on an illegal move so the UI and tests catch mistakes.
// {type:"pass"} · {type:"order", alone} (round one; "pick it up" when the dealer says it) · {type:"call", suit, alone}
// {type:"discard", id} · {type:"play", id}
function apply(g, a){
  if(g.phase==="order"){
    if(a.type==="pass"){
      const said=g.said.slice(); said[g.turn]="Pass";
      if(g.turn===g.dealer){ // everyone passed the turned card: it goes face down, round two starts left of the dealer
        return Object.assign({}, g, {phase:"call", turnedDown:g.up.s, turn:left(g.dealer), said:[null,null,null,null], passes:0});
      }
      return Object.assign({}, g, {turn:left(g.turn), said, passes:g.passes+1});
    }
    if(a.type==="order"){
      // Canadian loner: ordering your own partner (the dealer) up means you go alone.
      const forced=!!(g.opts.alone&&g.opts.canadianLoner&&g.turn===partner(g.dealer));
      const maker=g.turn, alone=!!(a.alone&&g.opts.alone)||forced, t=g.up.s;
      const said=g.said.slice(); said[maker]=maker===g.dealer?"Picked up":"Ordered up";
      const sitter=alone?partner(maker):null;
      const base=Object.assign({}, g, {trump:t, maker, alone, sitter, said});
      base.hands=g.hands.map(h=>h.slice());
      // The dealer takes the turned card and discards one, unless the dealer is the partner sitting out.
      if(sitter===g.dealer){ base.hands.forEach(h=>sortHand(h,t)); return afterMaking(base); }
      base.hands[g.dealer].push(g.up); base.hands.forEach(h=>sortHand(h,t)); base.pickup=true;
      return afterMaking(base);
    }
  }
  if(g.phase==="call"){
    if(a.type==="pass"){
      if(g.turn===g.dealer){
        if(g.opts.stickDealer) throw new Error("The dealer is stuck and must name a suit.");
        // Nobody named trump: throw the hand in; the deal passes left.
        return Object.assign({}, g, {phase:"deal", dealer:left(g.dealer), last:{thrownIn:true}});
      }
      const said=g.said.slice(); said[g.turn]="Pass";
      return Object.assign({}, g, {turn:left(g.turn), said, passes:g.passes+1});
    }
    if(a.type==="call"){
      if(!SUITS.includes(a.suit)||a.suit===g.turnedDown) throw new Error("Pick a suit other than the one turned down.");
      const maker=g.turn, alone=!!(a.alone&&g.opts.alone), t=a.suit;
      const said=g.said.slice(); said[maker]="Called "+SUIT_NAME[t];
      const base=Object.assign({}, g, {trump:t, maker, alone, sitter:alone?partner(maker):null, said});
      base.hands=g.hands.map(h=>sortHand(h.slice(),t));
      return afterMaking(base);
    }
  }
  if(g.phase==="defend"&&a.type==="defend"){
    // The defenders, left of the maker first, may each go alone against the lone maker.
    if(a.alone){ const said=g.said.slice(); said[g.turn]="Defending alone";
      return toDiscard(Object.assign({}, g, {defender:g.turn, sitter2:partner(g.turn), said, hands:g.hands.map(h=>h.slice())})); }
    if(g.defendAsked>=1) return toDiscard(Object.assign({}, g, {hands:g.hands.map(h=>h.slice())}));
    return Object.assign({}, g, {defendAsked:1, turn:partner(g.turn)});
  }
  if(g.phase==="discard"&&a.type==="discard"){
    const h=g.hands[g.dealer], i=h.findIndex(c=>c.id===a.id); if(i<0) throw new Error("That card isn't in the dealer's hand.");
    const hands=g.hands.map(x=>x.slice()); const [c]=hands[g.dealer].splice(i,1);
    return startPlay(Object.assign({}, g, {hands, kitty:g.kitty.concat([c]), discard:c}));
  }
  if(g.phase==="play"&&a.type==="play"){
    if(g.trick.length>=trickSize(g)) throw new Error("The trick is full.");
    const s=g.turn, h=g.hands[s], c=h.find(x=>x.id===a.id); if(!c) throw new Error("That card isn't in the hand.");
    const lead=g.trick.length?suitOf(g.trick[0].card,g.trump):null;
    if(!legal(h,lead,g.trump).some(x=>x.id===c.id)) throw new Error("You must follow suit.");
    const hands=g.hands.map(x=>x.slice()); hands[s]=hands[s].filter(x=>x.id!==c.id);
    const trick=g.trick.concat([{seat:s,card:c}]);
    const n=Object.assign({}, g, {hands, trick, played:g.played.concat([{seat:s,card:c,lead}])});
    if(trick.length<trickSize(g)) n.turn=nextActive(g,s); else n.turn=-1; // the trick stays on the table until collect()
    return n;
  }
  throw new Error("Not allowed now: "+a.type+" during "+g.phase);
}
function trickSize(g){ return 4-(g.sitter==null?0:1)-(g.sitter2==null?0:1); }
function startPlay(g){ const l=nextActive(g,g.dealer); return Object.assign(g, {phase:"play", leader:l, turn:l, trick:[]}); }

// Sweep a full trick to its winner. Ends the hand after five tricks and scores it.
function collect(g){
  if(g.phase!=="play"||g.trick.length<trickSize(g)) return g;
  const w=winnerOf(g.trick,g.trump), tricks=g.tricks.slice(); tricks[w]++;
  const n=Object.assign({}, g, {tricks, trick:[], lastWinner:w, leader:w, turn:w});
  if(n.hands.every((h,s)=>!active(n,s)||!h.length)) return scoreHand(n);
  return n;
}
function teamTricks(g,k){ return g.tricks[k]+g.tricks[k+2]; }
function handPoints(made, alone, march, loneDefender){
  if(!made) return {maker:0, def:loneDefender?4:2};
  if(march) return {maker:alone?4:2, def:0};
  return {maker:1, def:0};
}
function scoreHand(g){
  const mk=team(g.maker), tk=teamTricks(g,mk), made=tk>=3, march=tk===5;
  const p=handPoints(made,g.alone,march,g.defender!=null), pts=[0,0]; pts[mk]=p.maker; pts[1-mk]=p.def;
  const scores=[g.scores[0]+pts[0], g.scores[1]+pts[1]];
  const last={maker:g.maker, alone:g.alone, defender:g.defender, trump:g.trump, tricks:[teamTricks(g,0),teamTricks(g,1)], made, march, euchred:!made, pts};
  const history=g.history.concat([last]);
  const t=g.opts.target; let winner=null;
  if(scores[0]>=t||scores[1]>=t) winner=scores[0]===scores[1]?mk:(scores[0]>scores[1]?0:1);
  return Object.assign({}, g, {scores, last, history, phase:winner==null?"deal":"over", winner, dealer:winner==null?left(g.dealer):g.dealer, turn:-1});
}
function describe(last, names){
  names=names||["You","West","North","East"];
  if(!last) return ""; if(last.thrownIn) return "Everyone passed. The deal moves on.";
  const mk=team(last.maker), who=names[last.maker], tk=last.tricks[mk];
  if(last.euchred) return last.defender!=null?`${names[last.defender]} defended alone and euchred ${who}. +4.`:`${who} got euchred: ${tk} trick${tk===1?"":"s"}. +2 to the other side.`;
  if(last.march) return `${who} ${last.alone?"went alone and ":""}took all five. +${last.pts[mk]}.`;
  return `${who} made it with ${tk} tricks${last.alone?" alone":""}. +1.`;
}

// ---- Bots ------------------------------------------------------------------------------------------------------
// Hand value with t as trump. About 7 points is a fair make with a partner's help; 11+ is a lone hand.
const TRUMP_VAL = {"7":0.8,"8":0.85,"9":0.9,"10":1.0,Q:1.2,K:1.5,A:2.0};
function handValue(hand,t){
  let v=0, nt=0; const offs={};
  for(const c of hand){
    if(isRight(c,t)){ v+=3.2; nt++; continue; } if(isLeft(c,t)){ v+=2.6; nt++; continue; }
    if(c.s===t){ v+=TRUMP_VAL[c.r]||1; nt++; continue; }
    (offs[c.s]=offs[c.s]||[]).push(c);
  }
  for(const s in offs){ const cs=offs[s]; if(cs.some(c=>c.r==="A")) v+=cs.length<=2?1.1:0.7; if(cs.some(c=>c.r==="K")&&cs.length<=2&&cs.some(c=>c.r==="A")) v+=0.5; }
  const offSuits=Object.keys(offs).length; if(nt>=2) v+=(3-offSuits)*0.6; // voids let trump ruff
  if(nt<=1) v-=1.5;
  return v;
}
// Best hand the dealer would hold after picking up `up` and dropping the weakest card.
function withPickup(hand,up){ const h=hand.concat([up]); const t=up.s; const drop=discardPick(h,t); return h.filter(c=>c.id!==drop.id); }
function discardPick(hand,t){
  // Drop a lone low off-suit card first (makes a void), else the lowest off card, never a trump unless all trump.
  const off=hand.filter(c=>suitOf(c,t)!==t); if(!off.length) return hand.slice().sort((a,b)=>power(a,t,t)-power(b,t,t))[0];
  const cnt={}; off.forEach(c=>cnt[c.s]=(cnt[c.s]||0)+1);
  const score=c=>(c.r==="A"?20:0)+rankIdx(c)+(cnt[c.s]===1?-3:0)+(cnt[c.s]===2&&off.some(x=>x.s===c.s&&x.r==="A")?2:0);
  return off.slice().sort((a,b)=>score(a)-score(b))[0];
}
// alone: the bar for going alone. Kept high on purpose: lower bars (tried in round 4) made bots go alone on most hands
// and lose more games on the same deals. defend: the bar for defending alone against a loner.
const LEVELS = {
  easy:     {make:6.6, alone:11.0, defend:5.8, noise:1.6, play:"easy"},
  standard: {make:5.3, alone:9.2,  defend:5.1, noise:0.4, play:"standard"},
  strong:   {make:5.1, alone:9.0,  defend:4.7, noise:0,   play:"strong"},
};
// 32-card decks put two more trump in play, so the same cards are a touch weaker: raise the bars.
function levelFor(level, g){
  const L=Object.assign({}, LEVELS[level]||LEVELS.standard);
  if(g&&g.opts&&g.opts.deck===32){ L.make+=0.4; L.alone+=0.2; L.defend+=0.25; }
  return L;
}
// Style shifts each bot a little: West bids boldly, North is steady, East plays it safe.
const STYLE = {1:-0.4, 2:0, 3:0.35};
function orderValue(g, seat){
  const t=g.up.s, hand=g.hands[seat];
  if(seat===g.dealer) return handValue(withPickup(hand,g.up),t);
  let v=handValue(hand,t); const w=(TRUMP_VAL[g.up.r]||1)+(g.up.r==="J"?2:0);
  v+= team(seat)===team(g.dealer) ? w*0.55 : -w*0.6;
  return v;
}
function bidChoice(g, seat, level, rand){
  rand=rand||Math.random; const L=levelFor(level,g); const hand=g.hands[seat];
  const jitter=()=>(rand()*2-1)*L.noise; const bar=L.make+(STYLE[seat]||0);
  if(g.phase==="defend"){
    // Defend alone with a real trump hand — bowers and length, not a near-lone maker's hand.
    // Strong may go with three trump even a touch under the old bar; Easy stays picky.
    const v=handValue(hand,g.trump)+jitter();
    const nt=hand.filter(c=>suitOf(c,g.trump)===g.trump).length;
    const tops=hand.filter(c=>{const r=c.r; return suitOf(c,g.trump)===g.trump&&(r==="J"||r==="A"||r==="K")}).length;
    const bar=L.defend+(STYLE[seat]||0);
    const go=nt>=3&&tops>=1&&v>=bar-0.4 || nt>=2&&v>=bar;
    return {type:"defend", alone:go};
  }
  if(g.phase==="order"){
    let v=orderValue(g,seat)+jitter();
    // Canadian loner: ordering your partner up means playing alone, so it needs a lone hand.
    if(g.opts.alone&&g.opts.canadianLoner&&seat===partner(g.dealer)) return v>=L.alone+(STYLE[seat]||0)?{type:"order", alone:true}:{type:"pass"};
    if(v>=bar) return {type:"order", alone: !!g.opts.alone && v>=L.alone+(STYLE[seat]||0)};
    return {type:"pass"};
  }
  if(g.phase==="call"){
    let best=null,bv=-99; for(const s of SUITS){ if(s===g.turnedDown) continue; const v=handValue(hand,s)+jitter(); if(v>bv){bv=v;best=s;} }
    const stuck=seat===g.dealer&&g.opts.stickDealer;
    if(stuck||bv>=bar-0.2) return {type:"call", suit:best, alone:g.opts.alone&&bv>=L.alone+(STYLE[seat]||0)};
    return {type:"pass"};
  }
  return null;
}
// Strong bidding: near the make/alone bar, sample the hidden hands (using who has already passed) and
// keep the choice with the better expected points. Far from the bar, fall back to the heuristic.
function sampleBidWorld(g, seat, rand){
  // Wipe the other seats so we never peek, then deal the unseen cards out at random.
  // The up card stays public (unseenFor already drops it); kitty leftovers are ignored for the rollout.
  const pool=shuffle(unseenFor(g,seat),rand);
  const w=Object.assign({}, g, {hands:g.hands.map((h,s)=>s===seat?h.slice():[]), said:g.said.slice()});
  for(const s of [0,1,2,3]){ if(s===seat) continue; while(w.hands[s].length<5&&pool.length) w.hands[s].push(pool.pop()); }
  return w;
}
function finishFromBid(w, levels){
  // Play out from the current bid phase with standard play (heuristic), so Strong's bid look-ahead
  // doesn't nest Monte-Carlo inside Monte-Carlo.
  let g=w; let guard=0;
  while(g.phase!=="deal"&&g.phase!=="over"&&guard++<200){
    if(g.phase==="play"&&g.trick.length>=trickSize(g)){ g=collect(g); continue; }
    const s=g.phase==="discard"?g.dealer:g.turn;
    const lv=levels[s]||"standard";
    // Force heuristic play during rollouts even for strong seats.
    let m;
    if(g.phase==="order"||g.phase==="call"||g.phase==="defend") m=bidChoice(g,s,"standard",()=>0.5);
    else if(g.phase==="discard") m={type:"discard", id:discardPick(g.hands[g.dealer],g.trump).id};
    else if(g.phase==="play") m={type:"play", id:heuristicPick(g,s).id};
    else break;
    g=apply(g,m);
  }
  return g;
}
function strongBidChoice(g, seat, rand){
  rand=rand||Math.random;
  const base=bidChoice(g,seat,"strong",rand);
  if(!base) return base;
  const L=levelFor("strong",g);
  // Only spend samples when the heuristic is near a decision (make bar or alone bar).
  let v=0;
  if(g.phase==="order") v=orderValue(g,seat);
  else if(g.phase==="call"){ let bv=-99; for(const s of SUITS){ if(s===g.turnedDown) continue; bv=Math.max(bv,handValue(g.hands[seat],s)); } v=bv; }
  else if(g.phase==="defend") v=handValue(g.hands[seat],g.trump);
  else return base;
  const nearMake=Math.abs(v-L.make)<1.1;
  const nearAlone=g.opts.alone&&Math.abs(v-L.alone)<1.1;
  const nearDefend=g.phase==="defend"&&Math.abs(v-L.defend)<1.2;
  if(!(nearMake||nearAlone||nearDefend)) return base;
  const candidates=[];
  if(g.phase==="defend"){
    candidates.push({type:"defend", alone:false}, {type:"defend", alone:true});
  } else if(g.phase==="order"){
    candidates.push({type:"pass"});
    if(!(g.opts.alone&&g.opts.canadianLoner&&seat===partner(g.dealer))){
      candidates.push({type:"order", alone:false});
      if(g.opts.alone) candidates.push({type:"order", alone:true});
    } else {
      candidates.push({type:"order", alone:true});
    }
  } else if(g.phase==="call"){
    candidates.push({type:"pass"});
    let best=null,bv=-99; for(const s of SUITS){ if(s===g.turnedDown) continue; const hv=handValue(g.hands[seat],s); if(hv>bv){bv=hv;best=s;} }
    if(best){ candidates.push({type:"call", suit:best, alone:false}); if(g.opts.alone) candidates.push({type:"call", suit:best, alone:true}); }
    if(seat===g.dealer&&g.opts.stickDealer) candidates.shift(); // stuck dealer can't pass
  }
  if(candidates.length<=1) return base;
  const my=team(seat), samples=20, score={};
  const levels=["standard","standard","standard","standard"];
  for(let i=0;i<samples;i++){
    const world=sampleBidWorld(g,seat,rand);
    for(const a of candidates){
      let key=a.type+(a.alone?"A":"")+(a.suit||"");
      try{
        const after=apply(world,a);
        const end=finishFromBid(after,levels);
        const last=end.last; if(!last||last.thrownIn){ score[key]=(score[key]||0)+0; continue; }
        const val=last.pts[my]-last.pts[1-my];
        score[key]=(score[key]||0)+val;
      }catch(e){ score[key]=(score[key]||0)-5; }
    }
  }
  let best=candidates[0], bestS=-1e9;
  for(const a of candidates){ const key=a.type+(a.alone?"A":"")+(a.suit||""); const s=score[key]||0; if(s>bestS){ bestS=s; best=a; } }
  return best;
}
// What each seat has shown: suits it has failed to follow. Built from the public play record, so bots never peek.
function voidsFrom(g){ const v=[{},{},{},{}]; for(const p of g.played){ if(p.lead&&suitOf(p.card,g.trump)!==p.lead) v[p.seat][p.lead]=true; } return v; }
function unseenFor(g,seat){
  const seen=new Set(g.played.map(p=>p.card.id)); g.hands[seat].forEach(c=>seen.add(c.id));
  if(seat===g.dealer&&g.discard) seen.add(g.discard.id);
  if(g.turnedDown||g.dealer!=null){ /* the turned card is known to all */ seen.add(g.up.id); }
  return makeDeck(g.opts).filter(c=>!seen.has(c.id));
}
function isBoss(g,c,seat){ const t=g.trump, s=suitOf(c,t); const p=power(c,t,s); return !unseenFor(g,seat).some(u=>suitOf(u,t)===s&&power(u,t,s)>p); }

function heuristicPick(g, seat){
  const t=g.trump, hand=g.hands[seat], lead=g.trick.length?suitOf(g.trick[0].card,t):null, ok=legal(hand,lead,t);
  const pw=c=>power(c,t,lead||suitOf(c,t));
  const low=cs=>cs.slice().sort((a,b)=>{ const ta=suitOf(a,t)===t, tb=suitOf(b,t)===t; return (ta-tb)||(rankIdx(a)-rankIdx(b)); })[0];
  const makers=team(seat)===team(g.maker);
  if(!lead){
    const trumps=ok.filter(c=>suitOf(c,t)===t);
    if(makers&&trumps.length){ const top=trumps.slice().sort((a,b)=>pw(b)-pw(a))[0]; if(isBoss(g,top,seat)) return top;
      if(seat===g.maker&&trumps.length>=2) return top; }
    const aces=ok.filter(c=>c.r==="A"&&suitOf(c,t)!==t); if(aces.length) return aces[0];
    const bossOff=ok.filter(c=>suitOf(c,t)!==t&&isBoss(g,c,seat)); if(bossOff.length) return bossOff[0];
    if(!makers&&ok.some(c=>suitOf(c,t)!==t)){ // defenders: lead a short off-suit low
      const off=ok.filter(c=>suitOf(c,t)!==t); const cnt={}; off.forEach(c=>cnt[c.s]=(cnt[c.s]||0)+1); return off.sort((a,b)=>cnt[a.s]-cnt[b.s]||rankIdx(a)-rankIdx(b))[0]; }
    return low(ok);
  }
  const cur=winnerOf(g.trick,t), curCard=g.trick.find(x=>x.seat===cur).card, curP=power(curCard,t,lead);
  const last=g.trick.length===trickSize(g)-1;
  const partnerWinning=cur===partner(seat);
  const winners=ok.filter(c=>pw(c)>curP).sort((a,b)=>pw(a)-pw(b));
  if(partnerWinning&&(last||isBoss(g,curCard,seat)||power(curCard,t,lead)>=50&&!g.trick.some(x=>x.seat!==cur&&x.seat!==partner(cur)))) return low(ok);
  if(winners.length){
    if(last) return winners[0];
    // Not last: win as cheaply as is safe. A boss card wins for sure; otherwise the cheapest winner.
    const boss=winners.find(c=>isBoss(g,c,seat)); if(partnerWinning&&!boss) return low(ok);
    return boss&&suitOf(boss,t)!==t?boss:winners[0];
  }
  return low(ok);
}
function easyPick(g, seat, rand){
  rand=rand||Math.random; const t=g.trump, lead=g.trick.length?suitOf(g.trick[0].card,t):null, ok=legal(g.hands[seat],lead,t);
  if(rand()<0.45) return ok[Math.floor(rand()*ok.length)];
  return heuristicPick(g,seat);
}
// Strong: deal the unseen cards out many ways that fit what each seat has shown, play each choice out with the
// standard bot, and keep the card that scores best for its side on average.
function sampleWorld(g, seat, rand){
  const v=voidsFrom(g), pool=shuffle(unseenFor(g,seat),rand), w=Object.assign({}, g, {hands:g.hands.map(h=>h.slice())});
  const need=[0,1,2,3].map(s=>s===seat||!active(g,s)?0:g.hands[s].length);
  const out=[[],[],[],[]];
  // The dealer who picked up holds the turned card (unless it was played already).
  if(g.dealer!==seat&&g.maker!=null&&g.turnedDown==null&&g.sitter!==g.dealer&&!g.played.some(p=>p.card.id===g.up.id)&&need[g.dealer]>0){ out[g.dealer].push(g.up); }
  const order=[0,1,2,3].filter(s=>need[s]>0).sort((a,b)=>Object.keys(v[b]).length-Object.keys(v[a]).length);
  const rest=pool.slice();
  for(const s of order){ while(out[s].length<need[s]){ const i=rest.findIndex(c=>!v[s][suitOf(c,g.trump)]); const k=i<0?0:i; if(!rest.length) break; out[s].push(rest.splice(k,1)[0]); } }
  for(const s of [0,1,2,3]) if(s!==seat&&active(g,s)) w.hands[s]=out[s];
  return w;
}
function playOut(w){ let g=w; let guard=0; while(g.phase==="play"&&guard++<40){ if(g.trick.length>=trickSize(g)){ g=collectQuiet(g); continue; } const c=heuristicPick(g,g.turn); g=apply(g,{type:"play",id:c.id}); } return g; }
function collectQuiet(g){ const w=winnerOf(g.trick,g.trump), tricks=g.tricks.slice(); tricks[w]++; const n=Object.assign({}, g, {tricks, trick:[], leader:w, turn:w}); if(n.hands.every((h,s)=>!active(n,s)||!h.length)) n.phase="end"; return n; }
function strongPick(g, seat, rand, samples){
  rand=rand||Math.random; samples=samples||48;
  const t=g.trump, lead=g.trick.length?suitOf(g.trick[0].card,t):null, ok=legal(g.hands[seat],lead,t);
  if(ok.length===1) return ok[0];
  const mk=team(g.maker), my=team(seat), score={};
  for(let i=0;i<samples;i++){
    const w=sampleWorld(g,seat,rand);
    for(const c of ok){ const e=playOut(apply(w,{type:"play",id:c.id})); const tk=teamTricks(e,mk);
      const p=handPoints(tk>=3,g.alone,tk===5,g.defender!=null); const val=(my===mk?p.maker-p.def:p.def-p.maker)*10+(my===mk?tk:5-tk);
      score[c.id]=(score[c.id]||0)+val; }
  }
  return ok.slice().sort((a,b)=>score[b.id]-score[a.id])[0];
}
function playChoice(g, seat, level, rand){
  const L=levelFor(level,g);
  const c=L.play==="easy"?easyPick(g,seat,rand):L.play==="strong"?strongPick(g,seat,rand):heuristicPick(g,seat);
  return {type:"play", id:c.id};
}
function botMove(g, seat, level, rand){
  if(g.phase==="order"||g.phase==="call"||g.phase==="defend"){
    if(level==="strong") return strongBidChoice(g,seat,rand);
    return bidChoice(g,seat,level,rand);
  }
  if(g.phase==="discard") return {type:"discard", id:discardPick(g.hands[g.dealer],g.trump).id};
  if(g.phase==="play") return playChoice(g,seat,level,rand);
  return null;
}

// ---- Coach -----------------------------------------------------------------------------------------------------
// A suggestion and a one-line reason for the human seat, from the standard bot's view.
function coach(g, seat){
  const L=levelFor("standard",g);
  if(g.phase==="defend"){
    const v=handValue(g.hands[seat],g.trump), nt=g.hands[seat].filter(c=>suitOf(c,g.trump)===g.trump).length;
    const go=v>=L.defend&&nt>=2;
    return go?{move:"defend", alone:true, text:`<b>Defend alone.</b> ${nt} trump${nt===1?"":"s"}: a good chance of taking three tricks, and a euchre alone is worth 4.`}
      :{move:"defend", alone:false, text:`<b>Play with your partner.</b> Two of you have the best chance of stopping a lone hand.`};
  }
  if(g.phase==="order"){
    const t=g.up.s, dealer=seat===g.dealer, v=dealer?handValue(withPickup(g.hands[seat],g.up),t):handValue(g.hands[seat],t);
    const nt=g.hands[seat].filter(c=>suitOf(c,t)===t).length+(dealer?1:0);
    const mate=team(seat)===team(g.dealer)&&!dealer, opp=team(seat)!==team(g.dealer);
    const adj=dealer?0:mate?0.55*((TRUMP_VAL[g.up.r]||1)+(g.up.r==="J"?2:0)):-0.6*((TRUMP_VAL[g.up.r]||1)+(g.up.r==="J"?2:0));
    const canuck=!!(g.opts.alone&&g.opts.canadianLoner&&seat===partner(g.dealer));
    const score=v+adj, go=canuck?score>=L.alone:score>=L.make, alone=canuck||(!!g.opts.alone&&score>=L.alone);
    const verb=dealer?"Pick it up":"Order it up";
    if(go) return {move:"order", alone, text:`<b>${verb}${alone?" and go alone":""}.</b> ${SUIT_NAME[t]} would give you ${nt} trump${nt===1?"":"s"}${opp?" — even with the card going to the other side":mate?(alone?", and your partner sits out":", and your partner gets the turned card"):""}${alone?". The hand is strong enough to try without your partner":""}.`};
    return {move:"pass", text:`<b>Pass.</b> ${nt<=1?`${nt?"Only one":"No"} ${nt===1?SUIT_ONE[t].toLowerCase():SUIT_NAME[t].toLowerCase()} in your hand${dealer?" even with the pickup":""}`:`${nt} ${SUIT_NAME[t].toLowerCase()} isn't quite enough to take three tricks`}${opp?", and ordering up would hand the dealer a trump":""}.`};
  }
  if(g.phase==="call"){
    let best=null,bv=-99; for(const s of SUITS){ if(s===g.turnedDown) continue; const v=handValue(g.hands[seat],s); if(v>bv){bv=v;best=s;} }
    const stuck=seat===g.dealer&&g.opts.stickDealer, nt=g.hands[seat].filter(c=>suitOf(c,best)===best).length;
    const alone=!!g.opts.alone&&bv>=L.alone;
    if(stuck||bv>=L.make-0.2) return {move:"call", suit:best, alone, text:`<b>Call ${SUIT_NAME[best].toLowerCase()}${alone?" and go alone":""}.</b> ${stuck&&bv<L.make-0.2?"You're the dealer and stuck, so name your best suit: ":"Your best suit: "}${nt} trump${nt===1?"":"s"}${alone?". Strong enough to try without your partner":""}.`};
    return {move:"pass", text:`<b>Pass.</b> No suit gives you enough trump to make three tricks.`};
  }
  if(g.phase==="discard"){ const c=discardPick(g.hands[seat],g.trump); return {move:"discard", id:c.id, text:`<b>Discard the ${RANK_NAME[c.r].toLowerCase()} of ${SUIT_NAME[c.s].toLowerCase()}.</b> Your weakest card${g.hands[seat].filter(x=>x.s===c.s&&suitOf(x,g.trump)!==g.trump).length===1?", and it leaves you out of that suit so you can trump it":""}.`}; }
  if(g.phase==="play"&&g.turn===seat){
    const c=heuristicPick(g,seat), t=g.trump, lead=g.trick.length?suitOf(g.trick[0].card,t):null;
    const nm=`${RANK_NAME[c.r].toLowerCase()} of ${SUIT_NAME[c.s].toLowerCase()}`;
    let why="";
    if(!lead) why=suitOf(c,t)===t?(isRight(c,t)?"The right bower can't be beaten. Leading it pulls trump from the other side.":"Leading trump draws out the other side's trump."):c.r==="A"?"An ace usually wins when its suit is led.":isBoss(g,c,seat)?"No higher card of that suit is left, so this boss card should win.":team(seat)!==team(g.maker)?"Lead your shortest side suit: your partner may win it, and once you're out of it you can trump it.":"Lead low and let your partner's cards work.";
    else { const cur=winnerOf(g.trick,t); if(cur===partner(seat)&&power(c,t,lead)<power(g.trick.find(x=>x.seat===cur).card,t,lead)) why="Your partner is winning this trick. Save your good cards.";
      else if(power(c,t,lead)>power(g.trick.find(x=>x.seat===cur).card,t,lead)) why=suitOf(c,t)===t&&lead!==t?"You're out of the suit led, so trump it.":`This card ${g.trick.length===trickSize(g)-1?"wins":"is winning"} the trick.`;
      else why=legal(g.hands[seat],lead,t).length<g.hands[seat].length?"You must follow suit; play your lowest.":"You can't win this one; throw away your weakest card."; }
    return {move:"play", id:c.id, text:`<b>Play the ${nm}.</b> ${why}`};
  }
  return null;
}

const api = { SUITS, SUIT_NAME, SUIT_ONE, RANK_NAME, PARTNER_SUIT, DEFAULT_OPTS, opts, team, partner, left, makeDeck, rng, shuffle,
  isRight, isLeft, suitOf, bower, power, cardName, legal, winnerOf, sortHand, newGame, deal, apply, collect, trickSize, active,
  teamTricks, handPoints, scoreHand, describe, handValue, withPickup, discardPick, LEVELS, levelFor, bidChoice, strongBidChoice,
  heuristicPick, easyPick, strongPick, botMove, voidsFrom, unseenFor, coach };
if(typeof module!=="undefined"&&module.exports) module.exports=api;
root.Euchre=api;
})(typeof globalThis!=="undefined"?globalThis:this);
