// Czółko Online – wersja z kategoriami i gotową pulą haseł
// Zachowaj swoje dane Supabase z obecnego app.js:
const SUPABASE_URL = "https://fagnrnvypomzakykengs.supabase.co";
const SUPABASE_KEY = "sb_publishable_CFGE0BdDyHddqYwSw0HYzg_GT8csB2N";

const $ = id => document.getElementById(id);
let db, roomId, roomCode, playerId, nick, channel, room, players=[], words=[], selectedCategory="Wszystkie";
const CATEGORIES = ["Postacie z filmów i gier","Gry","Filmy i seriale","Zwierzęta","Jedzenie","Losowe","Osoby"];

const STARTER = {
"Postacie z filmów i gier": ["Harry Potter","Hermiona Granger","Darth Vader","Spider-Man","Batman","Joker","Shrek","Elsa","Mario","Luigi","Sonic","Lara Croft","Geralt z Rivii","Ciri","Kratos","Arthur Morgan","Master Chief","Pikachu","Goku","Naruto","Luffy","Wednesday Addams","Jack Sparrow","Iron Man","Thor","Hulk","Deadpool","Wolverine","Yoda","Gandalf","Frodo","Legolas","Dumbledore","Voldemort","Elsa","Mandalorianin","Optimus Prime","Barbie","Ken","Gru","Minionek","SpongeBob"],
"Gry": ["Minecraft","GTA V","Fortnite","Counter-Strike 2","Roblox","The Witcher 3","Red Dead Redemption 2","Cyberpunk 2077","FIFA","EA Sports FC","League of Legends","Valorant","Among Us","Fall Guys","Rocket League","The Sims 4","Forza Horizon 5","Elden Ring","God of War","Hollow Knight","Terraria","Stardew Valley","Clash Royale","Brawl Stars","Geometry Dash","Subnautica","Portal 2","Dying Light","Euro Truck Simulator 2","The Last of Us","Super Mario Odyssey","Five Nights at Freddy's"],
"Filmy i seriale": ["Avengers","Titanic","Shrek","Harry Potter","Władca Pierścieni","Wednesday","Stranger Things","Squid Game","Gra o tron","Breaking Bad","The Walking Dead","Dom z papieru","Peaky Blinders","The Boys","Rick i Morty","The Simpsons","Przyjaciele","Sherlock","Wiedźmin","Arcane","Avatar","Kraina lodu","Toy Story","Kung Fu Panda","Kevin sam w domu","Piraci z Karaibów","Szybcy i wściekli","Mission: Impossible","John Wick","Interstellar","Incepcja","Joker","Deadpool i Wolverine"],
"Zwierzęta": ["Pies","Kot","Lew","Tygrys","Słoń","Żyrafa","Pingwin","Delfin","Rekin","Wieloryb","Koń","Krowa","Świnia","Owca","Koza","Królik","Chomik","Papuga","Orzeł","Sowa","Nietoperz","Lis","Wilk","Niedźwiedź","Panda","Koala","Kangur","Żółw","Krokodyl","Wąż","Żaba","Jeż","Wiewiórka","Flaming","Paw","Ośmiornica","Meduza","Pszczoła","Motyl","Mrówka"],
"Jedzenie": ["Pizza","Burger","Sushi","Kebab","Pierogi","Schabowy","Rosół","Pomidorowa","Naleśniki","Spaghetti","Lasagne","Hot dog","Frytki","Zapiekanka","Tosty","Kluski śląskie","Gołąbki","Bigos","Żurek","Pączek","Donut","Lody","Sernik","Szarlotka","Wafelek","Czekolada","Popcorn","Chipsy","Taco","Burrito","Ramen","Kurczak","Sałatka","Arbuz","Truskawki","Banan","Ogórek","Ketchup","Majonez","Nutella"],
"Losowe": ["Pralka","Odkurzacz","Telefon","Laptop","Klawiatura","Myszka komputerowa","Telewizor","Pilot","Lodówka","Mikrofalówka","Poduszka","Koc","Szczoteczka do zębów","Parasol","Walizka","Rower","Hulajnoga","Autobus","Samolot","Pociąg","Winda","Basen","Szkoła","Biblioteka","Siłownia","Kino","Plaża","Wulkan","Tęcza","Kosmos","Dinozaur","Robot","Astronauta","Złodziej","Detektyw","Superbohater","Kaktus","Zegar","Okulary","Skarpetki"],
"Osoby": ["Friz","Rezi","Robert Lewandowski","Kuba Wojewódzki","Sanah","Bedoes 2115","Mata","Quebonafide","Taco Hemingway","Doda","Dawid Podsiadło","Roksana Węgiel","Sylwia Grzeszczak","Maryla Rodowicz","Cleo","Blanka","Mrozu","Kizo","Young Leosia","Szpaku","Gimper","来?","Książulo","Wersow","Wojan","Łatwogang","Nitro","Isamu","Wardęga","Tromba","Mini Majk","Maksymilian 'Maks'","Robert Makłowicz","Magda Gessler","Iga Świątek","Robert Kubica","Kamil Stoch","Adam Małysz","Zbigniew Boniek","Andrzej Sapkowski","Cezary Pazura","Tomasz Karolak","Małgorzata Kożuchowska","Piotr Adamczyk","Michał Szpak","Ewa Farna","MrBeast","Cristiano Ronaldo","Lionel Messi","Taylor Swift","Dwayne Johnson","Ariana Grande","Beyoncé","Rihanna","Drake","Eminem","Justin Bieber","Selena Gomez","Billie Eilish","The Weeknd","Ed Sheeran","Tom Holland","Leonardo DiCaprio","Brad Pitt","Will Smith","Keanu Reeves","Jackie Chan","Johnny Depp","Ryan Reynolds","Zendaya","Kim Kardashian","Kylie Jenner","Kylian Mbappé","Neymar","LeBron James","Michael Jordan","Usain Bolt","Elon Musk","Donald Trump","Barack Obama","Queen Elizabeth II","Albert Einstein","Mr Bean","Gordon Ramsay","PewDiePie","Kai Cenat","Ninja","Markiplier"]
};
// Usuwamy ewentualne literówki/duplikaty z puli osób.
STARTER["Osoby"] = [...new Set(STARTER["Osoby"].filter(x => !x.includes("来?") && x !== "Maksymilian 'Maks'"))];

const randomCode=()=>Math.random().toString(36).slice(2,8).toUpperCase();
const escapeHtml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function msg(t){$("status").textContent=t}
function showGame(){$("setup").classList.add("hidden");$("game").classList.remove("hidden");$("codeView").textContent=roomCode}
async function refresh(){
 const [{data:r,error:re},{data:p,error:pe},{data:w,error:we}]=await Promise.all([
  db.from("rooms").select("*").eq("id",roomId).single(),
  db.from("players").select("*").eq("room_id",roomId).order("joined_at"),
  db.from("words").select("*").eq("room_id",roomId).order("created_at")
 ]);
 if(re||pe||we){msg("Błąd odczytu. Sprawdź migrację SQL.");return}
 room=r;players=p;words=w;render();
}
function render(){
 $("players").innerHTML=players.map(p=>`<span class="badge">${escapeHtml(p.nick)} · ${p.score} pkt</span>`).join(" ");
 $("wordCount").textContent=words.length;
 const active=players.find(p=>p.id===room.current_player_id);
 $("turnBadge").textContent=active?`Teraz: ${active.nick}`:"Gra nie rozpoczęta";
 $("score").textContent="Punkty: "+(players.find(p=>p.id===playerId)?.score||0);
 const isGuesser=room.current_player_id===playerId;
 $("roleText").textContent=isGuesser?"To Twoja kolej — znajomi widzą hasło. Nie podglądaj ich ekranu!":"Podpowiadaj! Hasło jest widoczne tylko dla Ciebie.";
 $("wordArea").textContent=isGuesser?"🤔 Zgadnij hasło!":(room.current_word||"Czekamy na rozpoczęcie gry…");
 $("turnControls").classList.toggle("hidden",!isGuesser);
 $("nextTurn").classList.toggle("hidden",players[0]?.id!==playerId);
 $("categoryFilter").innerHTML=["Wszystkie",...CATEGORIES].map(c=>`<option ${c===selectedCategory?"selected":""}>${escapeHtml(c)}</option>`).join("");
 const visible=selectedCategory==="Wszystkie"?words:words.filter(w=>w.category===selectedCategory);
 $("wordList").innerHTML=visible.slice(-35).reverse().map(w=>`<span class="badge">${escapeHtml(w.category||"Własne")}: ${escapeHtml(w.word)}</span>`).join(" ");
 msg(players.length+" graczy w pokoju · bez limitu czasu");
}
async function broadcast(){if(channel)await channel.send({type:"broadcast",event:"refresh",payload:{}})}
async function seedWords(){
 const rows=CATEGORIES.flatMap(category=>STARTER[category].map(word=>({room_id:roomId,word,category,added_by:playerId})));
 const {error}=await db.from("words").insert(rows);
 if(error)throw error;
}
async function beginRoom(){
 nick=$("nick").value.trim();if(!nick)return alert("Wpisz swój nick.");
 roomCode=randomCode();playerId=crypto.randomUUID();
 const {data:r,error}=await db.from("rooms").insert({code:roomCode,host_id:playerId}).select().single();
 if(error)return alert(error.message);roomId=r.id;
 const {error:e}=await db.from("players").insert({id:playerId,room_id:roomId,nick});
 if(e)return alert(e.message);
 try{await seedWords()}catch(err){alert("Pokój utworzony, ale nie udało się dodać gotowych haseł. Uruchom migrację SQL i spróbuj ponownie: "+err.message)}
 await db.from("rooms").update({current_player_id:playerId}).eq("id",roomId);
 await enterChannel();showGame();await refresh();
}
async function joinRoom(){
 nick=$("nick").value.trim();roomCode=$("roomCode").value.trim().toUpperCase();
 if(!nick||!roomCode)return alert("Wpisz nick i kod pokoju.");
 const {data:r,error}=await db.from("rooms").select("*").eq("code",roomCode).single();
 if(error||!r)return alert("Nie znaleziono pokoju.");
 roomId=r.id;playerId=crypto.randomUUID();
 const {error:e}=await db.from("players").insert({id:playerId,room_id:roomId,nick});
 if(e)return alert(e.message);await enterChannel();showGame();await refresh();
}
async function enterChannel(){
 channel=db.channel("room-"+roomId).on("broadcast",{event:"refresh"},()=>refresh()).subscribe();
}
async function addWord(){
 const word=$("newWord").value.trim(),category=$("newCategory").value;
 if(!word)return;
 const {error}=await db.from("words").insert({room_id:roomId,word,category,added_by:playerId});
 if(error)alert(error.message);else{$("newWord").value="";await broadcast();await refresh()}
}
async function chooseWord(){
 let pool=words.filter(w=>(selectedCategory==="Wszystkie"||w.category===selectedCategory)&&w.word!==room.current_word);
 if(!pool.length)pool=words.filter(w=>selectedCategory==="Wszystkie"||w.category===selectedCategory);
 if(!pool.length){return alert("W tej kategorii nie ma haseł. Wybierz inną lub dodaj własne.")}
 const chosen=pool[Math.floor(Math.random()*pool.length)];
 await db.from("rooms").update({current_word:chosen.word}).eq("id",roomId);
 await broadcast();await refresh();
}
async function correct(){
 const me=players.find(p=>p.id===playerId);
 await db.from("players").update({score:(me?.score||0)+1}).eq("id",playerId);
 await chooseWord();
}
async function skip(){await chooseWord()}
async function nextTurn(){
 if(players[0]?.id!==playerId)return;
 const idx=players.findIndex(p=>p.id===room.current_player_id),next=players[(idx+1)%players.length];
 if(!next)return;
 await db.from("rooms").update({current_player_id:next.id,current_word:null}).eq("id",roomId);
 await broadcast();await refresh();
}
async function leave(){if(channel)await db.removeChannel(channel);if(playerId)await db.from("players").delete().eq("id",playerId);location.reload()}
$("create").onclick=beginRoom;$("join").onclick=joinRoom;$("addWord").onclick=addWord;$("correct").onclick=correct;$("skip").onclick=skip;$("nextTurn").onclick=nextTurn;$("leave").onclick=leave;
$("categoryFilter").onchange=e=>{selectedCategory=e.target.value;render()};
if(SUPABASE_URL.startsWith("http")&&!SUPABASE_KEY.startsWith("WKLEJ")){
 db=supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
}else{$("configError").classList.remove("hidden")}
