// Wklej dane projektu Supabase (Project Settings -> API).
const SUPABASE_URL = "https://fagnrnvypomzakykengs.supabase.co";
const SUPABASE_KEY = "sb_publishable_CFGE0BdDyHddqYwSw0HYzg_GT8csB2N";
const $ = id => document.getElementById(id);
let db, roomId, roomCode, playerId, nick, channel, room, players=[], words=[], currentWord=null;
const randomCode=()=>Math.random().toString(36).slice(2,8).toUpperCase();
const escapeHtml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function showGame(){ $('setup').classList.add('hidden');$('game').classList.remove('hidden');$('codeView').textContent=roomCode; }
function msg(t){$('status').textContent=t}
async function refresh(){
 const [{data:r,error:re},{data:p,error:pe},{data:w,error:we}]=await Promise.all([
 db.from('rooms').select('*').eq('id',roomId).single(),
 db.from('players').select('*').eq('room_id',roomId).order('joined_at'),
 db.from('words').select('*').eq('room_id',roomId).order('created_at')
 ]);
 if(re||pe||we){msg('Błąd odczytu. Sprawdź konfigurację tabel w README.');return}
 room=r;players=p;words=w;render();
}
function render(){
 $('players').innerHTML=players.map(p=>`<span class="badge">${escapeHtml(p.nick)} · ${p.score} pkt</span>`).join(' ');
 $('wordCount').textContent=words.length;
 const active=players.find(p=>p.id===room.current_player_id);
 $('turnBadge').textContent=active?`Teraz: ${active.nick}`:'Gra nie rozpoczęta';
 $('score').textContent='Punkty: '+(players.find(p=>p.id===playerId)?.score||0);
 const isGuesser=room.current_player_id===playerId;
 $('roleText').textContent=isGuesser?'To Twoja kolej — znajomi widzą hasło. Nie podglądaj ich ekranu!':'Podpowiadaj! Hasło jest widoczne tylko dla Ciebie.';
 $('wordArea').textContent=isGuesser?'🤔 Zgadnij hasło!':(room.current_word||'Czekamy na rozpoczęcie gry…');
 $('turnControls').classList.toggle('hidden',!isGuesser);
 $('nextTurn').classList.toggle('hidden',players[0]?.id!==playerId);
 msg(players.length+' graczy w pokoju · bez limitu czasu');
}
async function broadcast(){await channel.send({type:'broadcast',event:'refresh',payload:{}})}
async function beginRoom(){
 nick=$('nick').value.trim();if(!nick)return alert('Wpisz swój nick.');
 roomCode=randomCode();playerId=crypto.randomUUID();
 const {data:r,error}=await db.from('rooms').insert({code:roomCode,host_id:playerId}).select().single();
 if(error)return alert(error.message);roomId=r.id;
 await db.from('players').insert({id:playerId,room_id:roomId,nick});
 await enterChannel();showGame();await refresh();
}
async function joinRoom(){
 nick=$('nick').value.trim();roomCode=$('roomCode').value.trim().toUpperCase();
 if(!nick||!roomCode)return alert('Wpisz nick i kod pokoju.');
 const {data:r,error}=await db.from('rooms').select('*').eq('code',roomCode).single();
 if(error||!r)return alert('Nie znaleziono pokoju.');
 roomId=r.id;playerId=crypto.randomUUID();
 const {error:e}=await db.from('players').insert({id:playerId,room_id:roomId,nick});
 if(e)return alert(e.message);await enterChannel();showGame();await refresh();
}
async function enterChannel(){
 channel=db.channel('room-'+roomId).on('broadcast',{event:'refresh'},()=>refresh()).subscribe();
}
async function addWord(){
 const word=$('newWord').value.trim();if(!word)return;
 const {error}=await db.from('words').insert({room_id:roomId,word,added_by:playerId});
 if(error)alert(error.message);else{$('newWord').value='';await broadcast();await refresh()}
}
async function chooseWord(){
 if(!words.length){room.current_word='Brak haseł — dodaj pierwsze!';return}
 const available=words.filter(w=>w.word!==room.current_word);
 const pool=available.length?available:words;
 const chosen=pool[Math.floor(Math.random()*pool.length)];
 await db.from('rooms').update({current_word:chosen.word}).eq('id',roomId);
 await broadcast();await refresh();
}
async function correct(){
 await db.from('players').update({score:(players.find(p=>p.id===playerId)?.score||0)+1}).eq('id',playerId);
 await chooseWord();
}
async function skip(){await chooseWord()}
async function nextTurn(){
 if(players[0]?.id!==playerId)return;
 const idx=players.findIndex(p=>p.id===room.current_player_id);
 const next=players[(idx+1)%players.length];
 if(!next)return;
 await db.from('rooms').update({current_player_id:next.id,current_word:null}).eq('id',roomId);
 await broadcast();await refresh();
}
async function leave(){if(channel)await db.removeChannel(channel);if(playerId)await db.from('players').delete().eq('id',playerId);location.reload()}
$('create').onclick=beginRoom;$('join').onclick=joinRoom;$('addWord').onclick=addWord;$('correct').onclick=correct;$('skip').onclick=skip;$('nextTurn').onclick=nextTurn;$('leave').onclick=leave;
if(SUPABASE_URL.startsWith('http')&&!SUPABASE_KEY.startsWith('WKLEJ')){
 db= supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
}else{$('configError').classList.remove('hidden')}
