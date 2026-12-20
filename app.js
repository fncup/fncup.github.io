"use strict";
const MODES={solo:{label:"Solo",max:100},duo:{label:"Duo",max:50},trio:{label:"Trio",max:34},squads:{label:"Squads",max:25}};
const STORE="ranked-cup-v1";
const PRESET_STORE="ranked-cup-presets-v1";
const DURATION=3*60*60*1000;
const $=id=>document.getElementById(id);
const DEFAULT_PRESET=[65,54,48,44,40,36,33,30,27,24,21,18,15,12,9,6,3];
function defaultPoints(place){return DEFAULT_PRESET[place-1]??0;}
function oldDefaultPoints(place){if(place===1)return 25;if(place===2)return 20;if(place===3)return 18;if(place<=5)return 15;if(place<=10)return 10;if(place<=15)return 5;if(place<=25)return 2;return 0;}
function isOldDefault(session){return session.placements.every((pts,i)=>pts===oldDefaultPoints(i+1));}
function isDefault(session){return session.placements.every((pts,i)=>pts===defaultPoints(i+1));}
function migrateIdleDefaults(data){for(const [mode,session] of Object.entries(data.sessions)){if(session.deadline===null&&session.matches.every(g=>g.place===""&&g.kills==="")&&isOldDefault(session))session.placements=fresh(mode).placements;}}
function fresh(mode){return {kill:2,goal:250,placements:Array.from({length:MODES[mode].max},(_,i)=>defaultPoints(i+1)),matches:Array.from({length:12},()=>({place:"",kills:""})),deadline:null};}
const initial=()=>({mode:"duo",sessions:Object.fromEntries(Object.keys(MODES).map(mode=>[mode,fresh(mode)]))});
let state=initial();
try{const data=JSON.parse(localStorage.getItem(STORE));if(data&&MODES[data.mode]&&Object.keys(MODES).every(m=>data.sessions?.[m]?.matches?.length===12&&data.sessions[m].placements?.length===MODES[m].max)){state=data;migrateIdleDefaults(state);}}catch{}
let presets=[];
try{const data=JSON.parse(localStorage.getItem(PRESET_STORE));if(Array.isArray(data))presets=data.filter(p=>typeof p.name==="string"&&p.name.trim()&&p.name.length<=40&&Array.isArray(p.points)&&p.points.length===100&&p.points.every(n=>Number.isInteger(n)&&n>=0&&n<=999));}catch{}
function storePresets(next){try{localStorage.setItem(PRESET_STORE,JSON.stringify(next));presets=next;return true;}catch{$("presetMessage").textContent="Could not save presets on this device.";return false;}}
function normalizedPoints(points){return Array.from({length:100},(_,i)=>points[i]??0);}
function matchingPreset(){return presets.find(p=>current().placements.every((n,i)=>p.points[i]===n));}
function renderPresets(selected=$("savedPresets").value){const select=$("savedPresets");select.replaceChildren();const empty=document.createElement("option");empty.value="";empty.textContent=presets.length?"Choose a preset":"No saved presets";select.append(empty);presets.forEach(p=>{const option=document.createElement("option");option.value=p.name;option.textContent=p.name;select.append(option);});select.value=presets.some(p=>p.name===selected)?selected:"";updatePresetControls();}
function updatePresetControls(){const unavailable=locked()||!$("savedPresets").value;$("applyPreset").disabled=unavailable;$("deletePreset").disabled=unavailable;}
function save(){try{localStorage.setItem(STORE,JSON.stringify(state));}catch{}}
function current(){return state.sessions[state.mode];}
function locked(){return current().deadline!==null&&Date.now()>=current().deadline;}
function integer(v,min,max){return v!==""&&Number.isInteger(Number(v))&&Number(v)>=min&&Number(v)<=max;}
function valid(g){return integer(g.place,1,MODES[state.mode].max)&&integer(g.kills,0,999);}
function calculate(g){if(!valid(g))return null;const session=current(),place=session.placements[Number(g.place)-1],elims=Number(g.kills)*session.kill;return {place,elims,total:place+elims};}
function statistics(){const games=current().matches.filter(valid);const total=games.reduce((sum,g)=>sum+calculate(g).total,0);return {games:games.length,total,kills:games.reduce((sum,g)=>sum+Number(g.kills),0),wins:games.filter(g=>Number(g.place)===1).length};}
const cells=[];
function renderMatches(){const tbody=$("matchRows");tbody.replaceChildren();cells.length=0;current().matches.forEach((game,index)=>{
 const row=document.createElement("tr");const number=document.createElement("td");number.textContent=index+1;row.append(number);
 const inputs={};for(const key of ["place","kills"]){const td=document.createElement("td"),input=document.createElement("input");input.type="number";input.inputMode="numeric";input.min=key==="place"?1:0;input.max=key==="place"?MODES[state.mode].max:999;input.step=1;input.placeholder="—";input.value=game[key];input.setAttribute("aria-label","Game "+(index+1)+" "+key);input.addEventListener("input",()=>{if(locked()){input.value=game[key];updateClock();return;}game[key]=input.value;input.setAttribute("aria-invalid",String(input.value!==""&&!integer(input.value,Number(input.min),Number(input.max))));save();renderStats();});td.append(input);row.append(td);inputs[key]=input;}
 const derived={};for(const key of ["place","elims","total"]){const td=document.createElement("td");td.className=key==="total"?"total":"derived";row.append(td);derived[key]=td;}cells.push({inputs,derived});tbody.append(row);
 });renderStats();}
function renderStats(){const s=statistics(),session=current();$("total").textContent=s.total;$("goalDisplay").textContent=session.goal;$("gamesCount").innerHTML=s.games+"<span>/12</span>";$("average").textContent=s.games?(s.total/s.games).toFixed(2):"—";$("needed").textContent=s.games<12?(Math.ceil(Math.max(0,session.goal-s.total)/(12-s.games)*100)/100).toFixed(2):"—";$("elims").textContent=s.kills;$("projected").textContent=s.games?Math.round(s.total/s.games*12):"—";$("wins").textContent=s.wins;const pct=Math.min(100,s.total/session.goal*100);$("progressFill").style.width=pct+"%";$("progress").setAttribute("aria-valuenow",Math.round(pct));$("remaining").textContent=s.total>=session.goal?"Qualification achieved":session.goal-s.total+" points to qualify";$("qualBadge").textContent=s.total>=session.goal?"QUALIFIED":"QUAL "+session.goal;$("qualBadge").classList.toggle("qualified",s.total>=session.goal);cells.forEach(({derived},i)=>{const p=calculate(session.matches[i]);for(const key of ["place","elims","total"])derived[key].textContent=p?p[key]:"—";});}
function ranges(){const p=current().placements;const result=[];for(let i=0;i<p.length;){let j=i;while(j+1<p.length&&p[j+1]===p[i])j++;result.push({start:i+1,end:j+1,points:p[i]});i=j+1;}return result;}
function renderRules(){$("presetName").textContent=isDefault(current())?"Default preset · 65-point win":matchingPreset()?.name??"Custom placement scoring";const list=$("rules");list.replaceChildren();ranges().forEach(r=>{const row=document.createElement("div");row.className="rule";const label=document.createElement("span");label.textContent=r.start===r.end?"Place "+r.start:"Places "+r.start+"–"+r.end;const points=document.createElement("strong");points.textContent="+"+r.points+" pts";row.append(label,points);list.append(row);});}
function renderSettings(){document.querySelectorAll("[data-mode]").forEach(tab=>tab.setAttribute("aria-selected",String(tab.dataset.mode===state.mode)));document.querySelectorAll("[data-kill]").forEach(btn=>{btn.classList.toggle("active",Number(btn.dataset.kill)===current().kill);btn.setAttribute("aria-pressed",String(Number(btn.dataset.kill)===current().kill));});$("modeName").textContent=MODES[state.mode].label.toLowerCase();$("matchDescription").textContent=state.mode==="solo"?"Enter your placement and eliminations.":"Enter placement and combined team eliminations.";$("qualTarget").value=current().goal;$("fromPlace").max=MODES[state.mode].max;$("toPlace").max=MODES[state.mode].max;$("fromPlace").value=1;$("toPlace").value=1;$("placePoints").value=current().placements[0];$("ruleMessage").textContent="";renderRules();}
function updateClock(){const session=current(),expired=locked();const remaining=session.deadline===null?DURATION:Math.max(0,session.deadline-Date.now());const secs=Math.ceil(remaining/1000);$("clock").textContent=[Math.floor(secs/3600),Math.floor(secs/60)%60,secs%60].map(x=>String(x).padStart(2,"0")).join(":");$("clockState").textContent=expired?"ENDED":session.deadline?"LIVE":"READY";$("clockState").className="status"+(expired?" ended":session.deadline?" live":"");$("endTime").textContent=session.deadline?"Ends "+new Intl.DateTimeFormat(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit",timeZoneName:"short"}).format(session.deadline):"Start when you're ready";$("lockNotice").hidden=!expired;$("startSession").disabled=session.deadline!==null;$("startSession").textContent=expired?"Session ended":session.deadline?"Session live":"Start 3h session";for(const element of document.querySelectorAll(".settings input,.settings button,.settings select,.matches input"))element.disabled=expired;updatePresetControls();}
function render(){renderPresets();$("presetMessage").textContent="";renderSettings();renderMatches();updateClock();}
document.querySelectorAll("[data-mode]").forEach(tab=>tab.addEventListener("click",()=>{if(statsOpen){statsMode=tab.dataset.mode;renderCareer();return;}state.mode=tab.dataset.mode;save();render();}));
document.querySelectorAll("[data-kill]").forEach(btn=>btn.addEventListener("click",()=>{if(locked())return;current().kill=Number(btn.dataset.kill);save();renderSettings();renderStats();}));
$("qualTarget").addEventListener("change",e=>{if(!locked()&&integer(e.target.value,1,9999)){current().goal=Number(e.target.value);save();renderStats();}e.target.value=current().goal;});
$("placementForm").addEventListener("submit",e=>{e.preventDefault();if(locked())return;const from=$("fromPlace").value,to=$("toPlace").value,pts=$("placePoints").value;if(!integer(from,1,MODES[state.mode].max)||!integer(to,Number(from),MODES[state.mode].max)||!integer(pts,0,999)){$("ruleMessage").textContent="Enter a valid range and points.";return;}for(let i=Number(from)-1;i<Number(to);i++)current().placements[i]=Number(pts);save();renderRules();renderStats();$("ruleMessage").textContent="Placement points updated.";});
$("resetRules").addEventListener("click",()=>{if(locked())return;current().placements=fresh(state.mode).placements;save();renderSettings();renderStats();});
$("savePresetForm").addEventListener("submit",e=>{e.preventDefault();if(locked())return;const name=$("customPresetName").value.trim();if(!name){$("presetMessage").textContent="Enter a preset name.";return;}const existing=presets.find(p=>p.name.toLowerCase()===name.toLowerCase());if(existing&&!window.confirm("Replace preset "+existing.name+"?"))return;const next=presets.filter(p=>p!==existing);next.push({name,points:normalizedPoints(current().placements)});if(!storePresets(next))return;renderPresets(name);renderRules();$("customPresetName").value="";$("presetMessage").textContent="Saved "+name+".";});
$("savedPresets").addEventListener("change",updatePresetControls);
$("applyPreset").addEventListener("click",()=>{if(locked())return;const p=presets.find(p=>p.name===$("savedPresets").value);if(!p)return;current().placements=p.points.slice(0,MODES[state.mode].max);save();renderSettings();renderStats();$("presetMessage").textContent="Applied "+p.name+".";});
$("deletePreset").addEventListener("click",()=>{if(locked())return;const name=$("savedPresets").value;if(!name||!window.confirm("Delete preset "+name+"?"))return;if(!storePresets(presets.filter(p=>p.name!==name)))return;renderPresets("");renderRules();$("presetMessage").textContent="Deleted "+name+".";});
$("startSession").addEventListener("click",()=>{if(current().deadline!==null)return;current().deadline=Date.now()+DURATION;save();updateClock();});
function snapshot(mode,session){
 const games=[];
 session.matches.forEach((g,i)=>{
  if(!integer(g.place,1,MODES[mode].max)||!integer(g.kills,0,999))return;
  const placement=session.placements[Number(g.place)-1],elim=Number(g.kills)*session.kill;
  games.push([i+1,Number(g.place),Number(g.kills),placement,elim,placement+elim]);
 });
 if(!games.length)return null;
 return {mode,games,goal:session.goal,ended:Math.min(Date.now(),session.deadline??Date.now())};
}
function beginNew(){
 const old=current(),entry=snapshot(state.mode,old);
 const note=entry?"Completed games will be saved in Past sessions. Incomplete rows will be cleared.":"Incomplete rows will be cleared.";
 if(!window.confirm("Start a new "+MODES[state.mode].label+" session? "+note))return;
 const next={...state,history:entry?[entry,...(state.history||[])]:state.history||[],sessions:{...state.sessions,[state.mode]:{...fresh(state.mode),kill:old.kill,goal:old.goal,placements:[...old.placements]}}};
 try{localStorage.setItem(STORE,JSON.stringify(next));}catch{window.alert("Could not save this session. Your current games are still here. Check your browser storage.");return;}
 state=next;render();
}
function historyNode(parent,tag,content){
 const node=document.createElement(tag);if(content!==undefined)node.textContent=content;parent.append(node);return node;
}
function showPast(){
 const list=$("pastList");list.replaceChildren();
 const entries=[...(state.history||[])];
 for(const [mode,s] of Object.entries(state.sessions)){
  if(s.deadline!==null&&s.deadline<=Date.now()){const entry=snapshot(mode,s);if(entry)entries.push(entry);}
 }
 if(!entries.length)historyNode(list,"p","No past sessions yet. Finish a timed cup or start a new session after logging a game.");
 for(const entry of entries.sort((a,b)=>b.ended-a.ended)){
  const games=entry.games,total=games.reduce((s,g)=>s+g[5],0);
  const card=historyNode(list,"details"),summary=historyNode(card,"summary");
  historyNode(summary,"strong",MODES[entry.mode].label+" · "+total+" pts");
  historyNode(summary,"span",new Date(entry.ended).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"}));
  historyNode(card,"p",games.length+"/12 games · "+(total/games.length).toFixed(2)+" PPG · "+games.reduce((s,g)=>s+g[2],0)+" elims · "+games.filter(g=>g[1]===1).length+" wins");
  historyNode(card,"p",(total>=entry.goal?"Qualified":"Missed qualification")+" · Target "+entry.goal+" pts");
  const wrap=historyNode(card,"div");wrap.className="table-wrap";
  const table=historyNode(wrap,"table"),head=historyNode(table,"tr");
  for(const title of ["Game","Place","Elims","Place pts","Elim pts","Total"])historyNode(head,"th",title);
  for(const game of games){const row=historyNode(table,"tr");for(const n of game)historyNode(row,"td",n);}
 }
 $("pastDialog").showModal();
}
$("pastSessions").addEventListener("click",showPast);
$("newSession").addEventListener("click",beginNew);
$("copyResults").addEventListener("click",async()=>{const s=statistics(),session=current();const result=[MODES[state.mode].label+" Ranked Cup",s.total+" / "+session.goal+" points",s.games+"/12 games",...session.matches.map((g,i)=>valid(g)?"Game "+(i+1)+": #"+g.place+" · "+g.kills+" elims · "+calculate(g).total+" pts":null).filter(Boolean)].join("\n");try{await navigator.clipboard.writeText(result);$("copyMessage").textContent="Results copied.";}catch{$("copyMessage").textContent="Could not access clipboard.";}});render();setInterval(updateClock,250);

let statsOpen=false,statsMode="all";
function careerData(mode){
 const entries=[...(state.history||[]),...Object.entries(state.sessions).map(([m,s])=>snapshot(m,s)).filter(Boolean)]
 .filter(e=>mode==="all"||mode===e.mode).sort((a,b)=>a.ended-b.ended);
 const games=entries.flatMap(e=>e.games),count=games.length;
 const sum=(rows,k)=>rows.reduce((acc,g)=>acc+g[k],0);
 const total=sum(games,5),wins=games.filter(g=>g[1]===1).length;
 return {count,total,wins,elims:sum(games,2),rate:count?100*wins/count:0,avg:count?(total/count).toFixed(2):"—",place:count?"#"+(sum(games,1)/count).toFixed(1):"—",sessions:entries.length,
 best:entries.reduce((a,e)=>Math.max(a,sum(e.games,5)),0),high:games.reduce((a,g)=>Math.max(a,g[5]),0),kills:games.reduce((a,g)=>Math.max(a,g[2]),0),recent:games.slice(-10)};
}
function renderCareer(){
 const c=careerData(statsMode),fmt=n=>n.toLocaleString();
 document.querySelectorAll("[data-mode]").forEach(t=>t.setAttribute("aria-selected",String(t.dataset.mode===statsMode)));
 $("allModes").setAttribute("aria-selected",String(statsMode==="all"));
 $("scopeLabel").textContent=(MODES[statsMode]?.label||"All modes").toUpperCase()+" · TOTAL POINTS";
 $("careerScore").textContent=fmt(c.total);
 $("careerCaption").textContent=c.count?fmt(c.sessions)+" session"+(c.sessions===1?"":"s")+" · "+fmt(c.count)+" game"+(c.count===1?"":"s"):"Log a game in Tracker to start your stats.";
 $("winRate").textContent=c.count?Number(c.rate.toFixed(1))+"%":"—";
 $("winRate").parentElement.style.setProperty("--rate",c.rate+"%");
 $("careerTiles").replaceChildren();
 for(const [label,value] of [["Games played",fmt(c.count)],["Wins",fmt(c.wins)],["Eliminations",fmt(c.elims)],["Avg placement",c.place],["Points / game",c.avg],["Elims / game",c.count?(c.elims/c.count).toFixed(2):"—"]]){
  const tile=historyNode($("careerTiles"),"article");historyNode(tile,"span",label);historyNode(tile,"strong",value);
 }
 $("records").replaceChildren();
 for(const [label,value] of [["Best session",fmt(c.best)+" pts"],["Best game",fmt(c.high)+" pts"],["Most elims in a game",fmt(c.kills)]]){
  const row=historyNode($("records"),"div");row.className="rule";historyNode(row,"span",label);historyNode(row,"strong",c.count?value:"—");
 }
 const bars=$("gameBars");bars.replaceChildren();
 if(!c.count)historyNode(bars,"p","Your last 10 scores will appear here.");
 const peak=Math.max(1,...c.recent.map(g=>g[5]));
 for(const g of c.recent){
  const col=historyNode(bars,"div");col.title="#"+g[1]+" · "+g[2]+" elims · "+g[5]+" pts";
  historyNode(col,"span",g[5]);historyNode(col,"i").style.height=Math.max(2,105*g[5]/peak)+"px";
 }
}
function switchView(open){
 statsOpen=open;
 $("trackIntro").hidden=$("trackerView").hidden=open;
 $("statsIntro").hidden=$("statsView").hidden=$("allModes").hidden=!open;
 $("trackerTab").setAttribute("aria-pressed",String(!open));$("statsTab").setAttribute("aria-pressed",String(open));
 $("allModes").parentElement.classList.toggle("five",open);
 if(open)renderCareer();else document.querySelectorAll("[data-mode]").forEach(t=>t.setAttribute("aria-selected",String(t.dataset.mode===state.mode)));
}
$("allModes").onclick=()=>{statsMode="all";renderCareer();};
$("statsTab").onclick=()=>switchView(true);
$("trackerTab").onclick=()=>switchView(false);
$("statsPast").onclick=showPast;
