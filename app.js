// Czółko Online – wersja z kategoriami i gotową pulą haseł
// Zachowaj swoje dane Supabase z obecnego app.js:
const SUPABASE_URL = "https://fagnrnvypomzakykengs.supabase.co";
const SUPABASE_KEY = "sb_publishable_CFGE0BdDyHddqYwSw0HYzg_GT8csB2N";

const $ = id => document.getElementById(id);
let db, roomId, roomCode, playerId, authUserId, nick, channel, room, players=[], words=[], playerWords=[], decision=null, votes=[], history=[], selectedCategory="Wszystkie", customCategories=[], timerInterval=null, timerAdvanceBusy=false, voteBusy=false;
const inviteCode = new URLSearchParams(location.search).get("room")?.trim().toUpperCase() || "";
const ROOM_SESSION_KEY = "czolko_online_room_session";
function saveRoomSession(){try{localStorage.setItem(ROOM_SESSION_KEY,JSON.stringify({roomId,roomCode,playerId}));}catch(e){console.warn("Nie udało się zapisać sesji pokoju:",e)}}
function clearRoomSession(){try{localStorage.removeItem(ROOM_SESSION_KEY);}catch(e){console.warn("Nie udało się usunąć sesji pokoju:",e)}}
const CATEGORIES = ["Postacie z filmów i gier","Gry","Filmy i seriale","Zwierzęta","Jedzenie","Losowe","Osoby"];

const STARTER = {
"Postacie z filmów i gier": ["Harry Potter","Hermiona Granger","Spider-Man","Batman","Joker","Shrek","Elsa","Mario","Luigi","Sonic","Lara Croft","Geralt z Rivii","Ciri","Kratos","Arthur Morgan","Master Chief","Wednesday Addams","Jack Sparrow","Iron Man","Thor","Hulk","Deadpool","Wolverine","Gandalf","Frodo","Legolas","Dumbledore","Voldemort","Elsa","Barbie","Ken","Gru","Minionek","SpongeBob"],
"Gry": ["Minecraft","GTA V","Fortnite","Counter-Strike 2","Roblox","The Witcher 3","Red Dead Redemption 2","Cyberpunk 2077","FIFA","EA Sports FC","League of Legends","Valorant","Among Us","Fall Guys","Rocket League","The Sims 4","Forza Horizon 5","Elden Ring","God of War","Hollow Knight","Terraria","Stardew Valley","Clash Royale","Brawl Stars","Geometry Dash","Subnautica","Portal 2","Dying Light","Euro Truck Simulator 2","The Last of Us","Super Mario Odyssey","Five Nights at Freddy's"],
"Filmy i seriale": ["Avengers","Titanic","Shrek","Harry Potter","Władca Pierścieni","Wednesday","Stranger Things","Squid Game","Gra o tron","Breaking Bad","The Walking Dead","Dom z papieru","Peaky Blinders","The Boys","Rick i Morty","The Simpsons","Przyjaciele","Sherlock","Wiedźmin","Arcane","Avatar","Kraina lodu","Toy Story","Kung Fu Panda","Kevin sam w domu","Piraci z Karaibów","Szybcy i wściekli","Mission: Impossible","John Wick","Interstellar","Incepcja","Joker","Deadpool i Wolverine"],
"Zwierzęta": ["Pies","Kot","Lew","Tygrys","Słoń","Żyrafa","Pingwin","Delfin","Rekin","Wieloryb","Koń","Krowa","Świnia","Owca","Koza","Królik","Chomik","Papuga","Orzeł","Sowa","Nietoperz","Lis","Wilk","Niedźwiedź","Panda","Koala","Kangur","Żółw","Krokodyl","Wąż","Żaba","Jeż","Wiewiórka","Flaming","Paw","Ośmiornica","Meduza","Pszczoła","Motyl","Mrówka"],
"Jedzenie": ["Pizza","Burger","Sushi","Kebab","Pierogi","Schabowy","Rosół","Pomidorowa","Naleśniki","Spaghetti","Lasagne","Hot dog","Frytki","Zapiekanka","Tosty","Kluski śląskie","Gołąbki","Bigos","Żurek","Pączek","Donut","Lody","Sernik","Szarlotka","Wafelek","Czekolada","Popcorn","Chipsy","Taco","Burrito","Ramen","Kurczak","Sałatka","Arbuz","Truskawki","Banan","Ogórek","Ketchup","Majonez","Nutella"],
"Losowe": ["Kukiryn","LARP","Brainrot","Sigma","Pralka","Odkurzacz","Telefon","Laptop","Klawiatura","Myszka komputerowa","Telewizor","Pilot","Lodówka","Mikrofalówka","Poduszka","Koc","Szczoteczka do zębów","Parasol","Walizka","Rower","Hulajnoga","Autobus","Samolot","Pociąg","Winda","Basen","Szkoła","Biblioteka","Siłownia","Kino","Plaża","Wulkan","Tęcza","Kosmos","Dinozaur","Robot","Astronauta","Złodziej","Detektyw","Superbohater","Kaktus","Zegar","Okulary","Skarpetki"],
"Osoby": ["Friz","Rezi","Robert Lewandowski","Kuba Wojewódzki","Sanah","Bedoes 2115","Mata","Quebonafide","Taco Hemingway","Doda","Dawid Podsiadło","Roksana Węgiel","Sylwia Grzeszczak","Maryla Rodowicz","Cleo","Blanka","Mrozu","Kizo","Young Leosia","Szpaku","Gimper","来?","Książulo","Wersow","Wojan","Łatwogang","Nitro","Isamu","Wardęga","Tromba","Mini Majk","Maksymilian 'Maks'","Robert Makłowicz","Magda Gessler","Iga Świątek","Robert Kubica","Kamil Stoch","Adam Małysz","Zbigniew Boniek","Andrzej Sapkowski","Cezary Pazura","Tomasz Karolak","Małgorzata Kożuchowska","Piotr Adamczyk","Michał Szpak","Ewa Farna","Cristiano Ronaldo","Lionel Messi","Neymar","Kylian Mbappé","Tom Holland","LeBron James","Michael Jordan","Elon Musk","Donald Trump","Barack Obama","Queen Elizabeth II","Albert Einstein","Mr Bean",]
};
// Usuwamy ewentualne literówki/duplikaty z puli osób.
STARTER["Osoby"] = [...new Set(STARTER["Osoby"].filter(x => !x.includes("来?") && x !== "Maksymilian 'Maks'"))];

const randomCode=()=>Math.random().toString(36).slice(2,8).toUpperCase();
const escapeHtml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function msg(t){$("status").textContent=t}
function showGame(){$("setup").classList.add("hidden");$("game").classList.remove("hidden");$("codeView").textContent=roomCode;if(!timerInterval)timerInterval=setInterval(updateTurnTimer,1000)}
function updateTurnTimer(){if(!room||!room.current_player_id||!room.turn_started_at)return;const duration=Math.max(10,Math.min(300,Number(room.turn_duration_seconds)||60));const elapsed=Math.floor((Date.now()-new Date(room.turn_started_at).getTime())/1000);const left=Math.max(0,duration-elapsed);const el=$("turnTimer");if(el)el.textContent=left+" s";if(left===0&&room.current_player_id===playerId&&!decision&&!timerAdvanceBusy){timerAdvanceBusy=true;nextTurn().finally(()=>{timerAdvanceBusy=false})}}
async function refresh(){
 const [{data:r,error:re},{data:p,error:pe},{data:w,error:we},{data:pw,error:pwe},{data:d,error:de},{data:h,error:he}]=await Promise.all([
  db.from("rooms").select("*").eq("id",roomId).single(),
  db.from("players").select("*").eq("room_id",roomId).order("joined_at"),
  db.from("words").select("id,category,created_at").eq("room_id",roomId).order("created_at"),
  db.from("player_words").select("player_id,word").eq("room_id",roomId),
  db.from("round_decisions").select("*").eq("room_id",roomId).eq("status","pending").maybeSingle(),
  db.from("round_decisions").select("*").eq("room_id",roomId).order("created_at",{ascending:false}).limit(30)
 ]);
 if(re||pe||we||pwe||de||he){msg("Błąd odczytu. Sprawdź migrację SQL i uprawnienia Supabase.");return}
 room=r;players=p;words=w;playerWords=pw||[];decision=d;history=h||[];
 const {data:cats,error:ce}=await db.from("room_categories").select("*").eq("room_id",roomId).order("name");
 if(ce){msg("Błąd odczytu kategorii: "+ce.message);return} customCategories=cats||[];
 if(decision){const {data:v,error:ve}=await db.from("decision_votes").select("*").eq("room_id",roomId).eq("decision_id",decision.id);if(ve){msg("Nie udało się pobrać głosów.");return}votes=v||[]}else votes=[];
 render();
}
function render(){
 const isHost=room.host_auth_id===authUserId;
 const me=players.find(p=>p.id===playerId), canManage=isHost||me?.role==="admin";
 $("players").innerHTML=[...players].sort((a,b)=>(b.score||0)-(a.score||0)).map(p=>`<div class="person"><span>${escapeHtml(p.nick)} ${p.auth_user_id===room.host_auth_id?'<b class="role-tag">TWÓRCA</b>':p.role==="admin"?'<b class="role-tag">ADMIN</b>':""} · ${p.score} pkt</span>${isHost&&p.id!==playerId?`<span><button class="tiny secondary" onclick="setAdmin('${p.id}',${p.role!=="admin"})">${p.role==="admin"?"Odbierz admina":"Daj admina"}</button><button class="tiny danger" onclick="kickPlayer('${p.id}')">Wyrzuć</button></span>`:""}</div>`).join("");
 $("hostTools").classList.toggle("hidden",!canManage);
 $("hostToolsHint").textContent=isHost?"Jesteś twórcą lobby. Możesz zarządzać graczami, kategoriami i ustawieniami.":"Masz uprawnienia administratora.";
 $("roomSettings").classList.toggle("hidden",!isHost);
 $("turnDuration").value=String(room.turn_duration_seconds||60);
 $("winningScore").value=String(room.winning_score||10);
 const cats=[...CATEGORIES,...customCategories.map(c=>c.name)];
 $("categoryChoices").innerHTML=cats.map(c=>`<label class="check-category"><input type="checkbox" value="${escapeHtml(c)}" ${(room.enabled_categories||CATEGORIES).includes(c)?"checked":""}> ${escapeHtml(c)}</label>`).join("");
 $("categoryChoices").querySelectorAll("input").forEach(el=>el.disabled=!canManage); $("saveCategories").disabled=!canManage;
 $("wordCount").textContent=words.length;
 const active=players.find(p=>p.id===room.current_player_id);
 $("turnBadge").textContent=active?`Teraz: ${active.nick}`:"Gra nie rozpoczęta";
 $("score").textContent="Punkty: "+(players.find(p=>p.id===playerId)?.score||0);
 const isGuesser=room.current_player_id===playerId;
 const activeWord=playerWords.find(w=>w.player_id===room.current_player_id)?.word;
 $("roleText").textContent=isGuesser?"To Twoja kolej. Nie widzisz swojego hasła — zadawaj pytania!":"Hasło osoby zgadującej jest widoczne poniżej.";
 $("wordArea").textContent=isGuesser?"🤔 Zadaj pytanie!":(activeWord||"Czekamy na rozpoczęcie gry…");
 $("turnControls").classList.toggle("hidden",!isGuesser||!!decision);
 $("votePanel").classList.toggle("hidden",!decision);
 if(decision){
  const eligible=players.filter(p=>p.id!==decision.guesser_player_id&&p.auth_user_id).length;
  const required=Math.ceil(eligible/2);
  const yes=votes.filter(v=>v.vote_yes).length;
  const mine=votes.some(v=>v.voter_player_id===playerId);
  $("voteTitle").textContent=decision.kind==="correct"?"Czy hasło zostało poprawnie zgadnięte?":"Czy pominąć to hasło?";
  $("voteStatus").textContent=`Oczekiwanie na głosy: ${yes}/${required} · oddano ${votes.length}/${eligible}`;
  $("voteHint").textContent=isGuesser?"To Twoja propozycja — nie możesz głosować.":(mine?"Twój głos został zapisany.":"Możesz zagłosować tylko raz. Osoba zgadująca nie głosuje.");
  $("voteButtons").classList.toggle("hidden",isGuesser||mine);
 }
 $("nextTurn").classList.toggle("hidden",!isGuesser||!!decision);
 const allCats=[...CATEGORIES,...customCategories.map(c=>c.name)];
 $("categoryFilter").innerHTML=["Wszystkie",...allCats].map(c=>`<option ${c===selectedCategory?"selected":""}>${escapeHtml(c)}</option>`).join("");
 $("newCategory").innerHTML=allCats.map(c=>`<option>${escapeHtml(c)}</option>`).join("");
 const visible=selectedCategory==="Wszystkie"?words:words.filter(w=>w.category===selectedCategory);
 $("wordList").textContent=visible.length?visible.length+" haseł w wybranej puli. Treść haseł jest ukryta.":"Brak haseł w tej kategorii.";
 const winner=players.filter(p=>(p.score||0)>=(Number(room.winning_score)||10)).sort((a,b)=>(b.score||0)-(a.score||0))[0];
 $("winnerScreen").classList.toggle("hidden",!winner);
 if(winner){$("game").classList.add("hidden");$("winnerName").textContent=winner.nick;$("winnerScore").textContent=winner.score+" punktów";}
 const duration=Number(room.turn_duration_seconds)||60, target=Number(room.winning_score)||10;
 $("historyList").innerHTML=history.length?history.map(h=>{const who=players.find(p=>p.id===h.guesser_player_id)?.nick||"Gracz, który opuścił pokój";const kind=h.kind==="correct"?"Zgadłem":"Pominięcie";const status=h.status==="approved"?"zaakceptowano":h.status==="rejected"?"odrzucono":"w toku";return `<div class="history-item"><b>${escapeHtml(who)}</b> · ${kind} · ${escapeHtml(h.category||"Wszystkie")}<small>${status} · ${new Date(h.created_at).toLocaleString("pl-PL")}</small></div>`}).join(""):"Brak rozegranych rund.";
 msg(players.length+" graczy w pokoju · "+duration+" s na turę · zwycięstwo od "+target+" pkt");
}
async function broadcast(){if(channel)await channel.send({type:"broadcast",event:"refresh",payload:{}})}
async function seedWords(){
 const rows=CATEGORIES.flatMap(category=>STARTER[category].map(word=>({room_id:roomId,word,category,added_by:playerId})));
 const {error}=await db.from("words").insert(rows);
 if(error)throw error;
}
async function ensureAuth(){
 // getUser() zwraca "Auth session missing", gdy użytkownik nie ma jeszcze sesji.
 // getSession() pozwala bez błędu sprawdzić, czy trzeba utworzyć sesję anonimową.
 const {data:{session},error:sessionError}=await db.auth.getSession();
 if(sessionError)throw sessionError;
 if(session?.user){authUserId=session.user.id;return authUserId}
 const {data,error:signInError}=await db.auth.signInAnonymously();
 if(signInError)throw signInError;
 if(!data?.user)throw new Error("Supabase nie zwrócił użytkownika po logowaniu anonimowym.");
 authUserId=data.user.id;return authUserId;
}
async function copyInviteLink(){
 const url=new URL(location.href);
 url.searchParams.set("room",roomCode);
 try{await navigator.clipboard.writeText(url.toString());alert("Link zaproszenia skopiowany! Wyślij go znajomym.");}
 catch(e){window.prompt("Skopiuj link zaproszenia:",url.toString());}
}
async function restoreRoomSession(){
 let saved;
 try{saved=JSON.parse(localStorage.getItem(ROOM_SESSION_KEY)||"null")}catch(e){clearRoomSession();return false}
 if(!saved?.roomId||!saved?.playerId)return false;
 if(inviteCode&&saved.roomCode&&saved.roomCode!==inviteCode)return false;
 try{
  const {data:{session},error:sessionError}=await db.auth.getSession();
  if(sessionError||!session?.user){clearRoomSession();return false}
  const [{data:p,error:playerError},{data:r,error:roomError}]=await Promise.all([
   db.from("players").select("id,nick,room_id,auth_user_id").eq("id",saved.playerId).eq("room_id",saved.roomId).eq("auth_user_id",session.user.id).maybeSingle(),
   db.from("rooms").select("id,code").eq("id",saved.roomId).maybeSingle()
  ]);
  if(playerError||roomError||!p||!r){clearRoomSession();return false}
  authUserId=session.user.id;roomId=r.id;roomCode=r.code;playerId=p.id;nick=p.nick;
  $("nick").value=nick;
  await enterChannel();showGame();await refresh();
  return true;
 }catch(e){console.warn("Nie udało się przywrócić pokoju:",e);return false}
}
async function beginRoom(){
 nick=$("nick").value.trim();if(!nick)return alert("Wpisz swój nick.");
 try{await ensureAuth()}catch(e){return alert("Nie udało się zalogować anonimowo. Włącz Anonymous Sign-Ins w Supabase Authentication → Providers. "+e.message)}
 roomCode=randomCode();
 const {data:r,error}=await db.from("rooms").insert({code:roomCode,host_id:crypto.randomUUID(),host_auth_id:authUserId}).select().single();
 if(error)return alert(error.message);roomId=r.id;
 const {data:p,error:e}=await db.from("players").insert({room_id:roomId,nick,auth_user_id:authUserId}).select("id").single();
 if(e)return alert(e.message);playerId=p.id;saveRoomSession();

 try{await seedWords()}catch(err){alert("Pokój utworzony, ale nie udało się dodać gotowych haseł: "+err.message)}
 const {error:startError}=await db.rpc("start_room",{p_room_id:roomId});
 if(startError)alert("Pokój utworzony, ale nie udało się rozpocząć rundy: "+startError.message);
 await enterChannel();showGame();await refresh();
}
async function joinRoom(){
 nick=$("nick").value.trim();roomCode=inviteCode||$("roomCode").value.trim().toUpperCase();
 if(!nick||!roomCode)return alert("Wpisz nick i kod pokoju.");
 try{await ensureAuth()}catch(e){return alert("Nie udało się zalogować anonimowo. Włącz Anonymous Sign-Ins w Supabase Authentication → Providers. "+e.message)}
 const {data:r,error}=await db.from("rooms").select("*").eq("code",roomCode).single();
 if(error||!r)return alert("Nie znaleziono pokoju.");
 if(!r.host_auth_id)return alert("Ten pokój został utworzony przed aktualizacją. Utwórz nowy pokój, aby korzystać z głosowania.");
 roomId=r.id;
 const {data:existing,error:existingError}=await db.from("players").select("id,nick").eq("room_id",roomId).eq("auth_user_id",authUserId).maybeSingle();
 if(existingError)return alert(existingError.message);
 if(existing){playerId=existing.id;nick=existing.nick;$("nick").value=nick;}
 else{const {data:p,error:e}=await db.from("players").insert({room_id:roomId,nick,auth_user_id:authUserId}).select("id").single();if(e)return alert(e.message);playerId=p.id;}
 saveRoomSession();await enterChannel();showGame();await refresh();
}
async function enterChannel(){
 channel=db.channel("room-"+roomId)
  .on("broadcast",{event:"refresh"},()=>refresh())
  .on("postgres_changes",{event:"*",schema:"public",table:"rooms",filter:`id=eq.${roomId}`},()=>refresh())
  .on("postgres_changes",{event:"*",schema:"public",table:"players",filter:`room_id=eq.${roomId}`},()=>refresh())
  .on("postgres_changes",{event:"*",schema:"public",table:"words",filter:`room_id=eq.${roomId}`},()=>refresh())
  .on("postgres_changes",{event:"*",schema:"public",table:"player_words",filter:`room_id=eq.${roomId}`},()=>refresh())
  .on("postgres_changes",{event:"*",schema:"public",table:"round_decisions",filter:`room_id=eq.${roomId}`},()=>refresh())
  .on("postgres_changes",{event:"*",schema:"public",table:"decision_votes",filter:`room_id=eq.${roomId}`},()=>refresh())
  .subscribe();
}
async function setAdmin(targetPlayerId,makeAdmin){
 const {error}=await db.rpc("host_set_player_admin",{p_room_id:roomId,p_player_id:targetPlayerId,p_make_admin:makeAdmin});
 if(error)alert(error.message);else{await broadcast();await refresh()}
}
async function kickPlayer(targetPlayerId){
 if(!confirm("Na pewno wyrzucić tę osobę z lobby?"))return;
 const {error}=await db.rpc("host_kick_player",{p_room_id:roomId,p_player_id:targetPlayerId});
 if(error)alert(error.message);else{await broadcast();await refresh()}
}
async function saveCategories(){
 const selected=[...$("categoryChoices").querySelectorAll("input:checked")].map(x=>x.value);
 if(!selected.length)return alert("Wybierz przynajmniej jedną kategorię.");
 const {error}=await db.rpc("host_set_room_categories",{p_room_id:roomId,p_categories:selected});
 if(error)alert(error.message);else{await broadcast();await refresh();alert("Zapisano kategorie.")}
}
async function addCategory(){
 const name=$("newCategoryName").value.trim();
 if(!name)return;
 const {error}=await db.rpc("add_room_category",{p_room_id:roomId,p_name:name});
 if(error)alert(error.message);else{$("newCategoryName").value="";await broadcast();await refresh()}
}
async function addWord(){
 const word=$("newWord").value.trim(),category=$("newCategory").value;
 if(!word)return;
 const {error}=await db.from("words").insert({room_id:roomId,word,category,added_by:playerId});
 if(error)alert(error.message);else{$("newWord").value="";await broadcast();await refresh()}
}
async function proposeDecision(kind){
 const enabled=(room.enabled_categories||CATEGORIES).filter(c=>c!=="Wszystkie");
 const roundCategory=enabled.length?enabled[Math.floor(Math.random()*enabled.length)]:"Wszystkie";
 const {error}=await db.rpc("create_round_decision",{p_room_id:roomId,p_kind:kind,p_category:roundCategory});
 if(error)alert(error.message);else{await broadcast();await refresh()}
}
async function castVote(voteYes){
 if(voteBusy||!decision)return;voteBusy=true;$("voteYes").disabled=true;$("voteNo").disabled=true;
 try{const {error}=await db.rpc("cast_round_vote",{p_decision_id:decision.id,p_vote_yes:voteYes});
 if(error)alert(error.message);else{await broadcast();await refresh()}}
 finally{voteBusy=false;$("voteYes").disabled=false;$("voteNo").disabled=false}
}
async function saveRoomSettings(){
 const duration=Number($("turnDuration").value), target=Number($("winningScore").value);
 if(!Number.isInteger(duration)||duration<10||duration>300)return alert("Czas tury musi wynosić od 10 do 300 sekund.");
 if(!Number.isInteger(target)||target<1||target>100)return alert("Próg punktowy musi wynosić od 1 do 100.");
 const {error}=await db.rpc("host_set_room_settings",{p_room_id:roomId,p_turn_duration_seconds:duration,p_winning_score:target});
 if(error)alert(error.message);else{await broadcast();await refresh();alert("Zapisano ustawienia pokoju.")}
}
async function nextTurn(){
 const {error}=await db.rpc("host_next_turn",{p_room_id:roomId});
 if(error)alert(error.message);else{await broadcast();await refresh()}
}
async function leave(){
 const {error}=await db.rpc("leave_room");
 if(error){alert(error.message);return}
 clearRoomSession();
 if(channel)await db.removeChannel(channel);
 location.reload();
}
$("create").onclick=beginRoom;$("join").onclick=joinRoom;$("copyInvite").onclick=copyInviteLink;$("addWord").onclick=addWord;
$("correct").onclick=()=>proposeDecision("correct");
$("voteYes").onclick=()=>castVote(true);$("voteNo").onclick=()=>castVote(false);
$("nextTurn").onclick=nextTurn;$("leave").onclick=leave;
$("saveCategories").onclick=saveCategories;$("addCategory").onclick=addCategory;$("saveRoomSettings").onclick=saveRoomSettings;
window.setAdmin=setAdmin;window.kickPlayer=kickPlayer;
$("categoryFilter").onchange=e=>{selectedCategory=e.target.value;render()};
if(inviteCode){
 $("create").classList.add("hidden");
 $("roomCode").classList.add("hidden");
 $("join").textContent="Dołącz do pokoju";
 $("inviteNotice").classList.remove("hidden");
 $("roomCode").value=inviteCode;
}
if(SUPABASE_URL.startsWith("http")&&!SUPABASE_KEY.startsWith("WKLEJ")){
 db=supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
 restoreRoomSession();
}else{$("configError").classList.remove("hidden")}
