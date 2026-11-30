// WhatChat — paste your Supabase keys below.
const SUPABASE_URL = 'https://ekqzdjzdawmrxnexkuqy.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_rQBKeGL_YRu3ViQaSOXnGA_DK1yiftI';

const PLACEHOLDER = SUPABASE_URL.startsWith('YOUR_');
const sb = window.supabase.createClient(PLACEHOLDER ? 'https://placeholder.supabase.co' : SUPABASE_URL, PLACEHOLDER ? 'placeholder' : SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
const $ = id => document.getElementById(id);
const EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
const NAME_RE = /^[a-z0-9_]{3,20}$/;

let me = null, rooms = {}, unread = {}, requests = [], active = null, msgs = [], channel = null, signup = false;

function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const k in props) {
    if (k === 'class') e.className = props[k];
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), props[k]);
    else e.setAttribute(k, props[k]);
  }
  kids.flat().forEach(c => { if (c != null && c !== false) e.append(c); });
  return e;
}
let toastT;
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 3200); }
const clean = s => (s || '').trim().replace(/^@/, '').toLowerCase();
const fmt = d => new Date(d).toLocaleString([], { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const dayKey = d => new Date(d).toDateString();

/* ---------- Auth ---------- */
function setMode(up) {
  signup = up;
  $('tabIn').classList.toggle('on', !up); $('tabUp').classList.toggle('on', up);
  $('authGo').textContent = up ? 'Create account' : 'Log in';
  $('p').autocomplete = up ? 'new-password' : 'current-password';
  $('authErr').textContent = '';
}
$('tabIn').onclick = () => setMode(false);
$('tabUp').onclick = () => setMode(true);

$('authForm').onsubmit = async e => {
  e.preventDefault();
  const u = clean($('u').value), p = $('p').value, err = $('authErr');
  err.textContent = '';
  if (!NAME_RE.test(u)) return err.textContent = 'Username: 3–20 letters, numbers or underscores.';
  $('authGo').disabled = true;
  const email = `${u}@whatchat.app`;
  let res;
  if (signup) {
    res = await sb.auth.signUp({ email, password: p, options: { data: { username: u } } });
    if (res.error) err.textContent = /database|already|registered/i.test(res.error.message) ? `@${u} is taken. Try another username.` : res.error.message;
    else if (!res.data.session) err.textContent = 'Account created. In Supabase, turn off "Confirm email" (see README), then log in.';
  } else {
    res = await sb.auth.signInWithPassword({ email, password: p });
    if (res.error) err.textContent = 'Wrong username or password.';
  }
  $('authGo').disabled = false;
  if (!res.error && res.data.session) boot(res.data.session.user);
};

$('logout').onclick = async () => { await sb.auth.signOut(); };
sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT') showAuth(); });

function showAuth() {
  if (channel) { sb.removeChannel(channel); channel = null; }
  me = null; rooms = {}; unread = {}; requests = []; active = null; msgs = [];
  $('app').hidden = true; $('auth').hidden = false; $('p').value = '';
}

async function boot(user) {
  const { data: prof } = await sb.from('profiles').select('id,username').eq('id', user.id).single();
  if (!prof) { await sb.auth.signOut(); return toast('Profile missing. Did you run schema.sql?'); }
  me = prof;
  $('meName').textContent = '@' + me.username;
  $('auth').hidden = true; $('app').hidden = false;
  await Promise.all([loadRooms(), loadRequests()]);
  subscribe();
}

/* ---------- Data ---------- */
async function loadRooms() {
  const { data: mem } = await sb.from('room_members').select('room_id, rooms(id,name,is_group,created_at)').eq('user_id', me.id);
  const next = {};
  (mem || []).forEach(m => { if (m.rooms) next[m.room_id] = { ...m.rooms, members: [], last: null }; });
  const ids = Object.keys(next);
  if (ids.length) {
    const [{ data: all }, { data: last }] = await Promise.all([
      sb.from('room_members').select('room_id,user_id,profiles(username)').in('room_id', ids),
      sb.from('messages').select('room_id,content,sender_username,created_at').in('room_id', ids).order('created_at', { ascending: false }).limit(400)
    ]);
    (all || []).forEach(m => next[m.room_id].members.push({ id: m.user_id, username: m.profiles?.username || '?' }));
    (last || []).forEach(m => { if (!next[m.room_id].last) next[m.room_id].last = m; });
  }
  rooms = next;
  renderList();
  if (active && !rooms[active]) closeChat();
}
async function loadRequests() {
  const { data } = await sb.from('requests')
    .select('id,from_id,to_id,status,from:profiles!requests_from_id_fkey(username),to:profiles!requests_to_id_fkey(username)')
    .eq('status', 'pending');
  requests = data || [];
  renderReqs();
}

const other = r => r.members.find(m => m.id !== me.id);
const roomTitle = r => r.is_group ? r.name : '@' + (other(r)?.username || 'unknown');

/* ---------- Sidebar ---------- */
function renderList() {
  const list = $('list'); list.replaceChildren();
  const arr = Object.values(rooms).sort((a, b) => new Date(b.last?.created_at || b.created_at) - new Date(a.last?.created_at || a.created_at));
  $('empty').hidden = arr.length > 0 || requests.length > 0;
  arr.forEach(r => {
    const t = roomTitle(r), n = unread[r.id] || 0;
    const prev = r.last ? (r.is_group ? r.last.sender_username + ': ' : '') + r.last.content : 'No messages yet';
    list.append(h('button', { class: 'item' + (r.id === active ? ' on' : ''), onclick: () => openRoom(r.id) },
      h('span', { class: 'ava' }, (r.is_group ? t : t.slice(1)).slice(0, 1).toUpperCase()),
      h('span', { class: 't' }, h('b', {}, t), h('small', {}, prev)),
      n ? h('span', { class: 'dot' }, String(n)) : null));
  });
}
function renderReqs() {
  const box = $('reqs'); box.replaceChildren();
  requests.forEach(q => {
    if (q.to_id === me.id) {
      box.append(h('div', { class: 'req' }, `@${q.from.username} wants to chat`,
        h('div', { class: 'row' },
          h('button', { class: 'primary', onclick: () => accept(q.id) }, 'Accept'),
          h('button', { class: 'ghost', onclick: () => decline(q.id) }, 'Decline'))));
    } else box.append(h('div', { class: 'req' }, `Request sent to @${q.to.username}. Waiting for them to accept.`));
  });
  $('empty').hidden = Object.keys(rooms).length > 0 || requests.length > 0;
}
async function accept(id) {
  const { data, error } = await sb.rpc('accept_request', { rid: id });
  if (error) return toast(error.message);
  await Promise.all([loadRooms(), loadRequests()]); openRoom(data);
}
async function decline(id) { await sb.from('requests').update({ status: 'declined' }).eq('id', id); loadRequests(); }

$('search').onsubmit = async e => {
  e.preventDefault();
  const u = clean($('q').value); if (!u) return;
  if (u === me.username) return toast('That is you. Pick someone else.');
  const { data: p } = await sb.from('profiles').select('id,username').eq('username', u).maybeSingle();
  if (!p) return toast(`User @${u} not found`);
  const dm = Object.values(rooms).find(r => !r.is_group && r.members.some(m => m.id === p.id));
  if (dm) { $('q').value = ''; return openRoom(dm.id); }
  const pend = requests.find(q => [q.from_id, q.to_id].includes(p.id));
  if (pend) return toast(pend.to_id === me.id ? `@${u} already asked you. Accept above.` : `You already sent @${u} a request.`);
  const { error } = await sb.from('requests').insert({ from_id: me.id, to_id: p.id });
  if (error) return toast(error.message);
  $('q').value = ''; toast(`Request sent to @${u}`); loadRequests();
};

/* ---------- Chat ---------- */
async function openRoom(id) {
  active = id; unread[id] = 0; renderList();
  const r = rooms[id];
  $('title').textContent = roomTitle(r);
  $('sub').textContent = r.is_group ? `${r.members.length} members: ` + r.members.map(m => '@' + m.username).join(', ') : 'Private 1-on-1 chat';
  $('placeholder').hidden = true; $('chat').hidden = false; $('app').classList.add('chat-open');
  $('msgs').replaceChildren(); msgs = [];
  let from = 0;
  for (;;) {
    const { data, error } = await sb.from('messages').select('*, reactions(user_id,emoji)').eq('room_id', id).order('created_at').range(from, from + 999);
    if (error) { toast(error.message); break; }
    msgs.push(...data);
    if (active !== id) return;
    if (data.length < 1000) break; from += 1000;
  }
  renderMsgs(); $('box').focus({ preventScroll: true });
}
function closeChat() { active = null; $('chat').hidden = true; $('placeholder').hidden = false; $('app').classList.remove('chat-open'); renderList(); }
$('back').onclick = closeChat;

function renderMsgs() { const box = $('msgs'); box.replaceChildren(); let day = ''; msgs.forEach(m => { day = addMsg(m, day); }); box.scrollTop = box.scrollHeight; }
function addMsg(m, day) {
  const box = $('msgs'), group = rooms[m.room_id]?.is_group, mine = m.sender_id === me.id;
  const k = dayKey(m.created_at);
  if (k !== day) box.append(h('div', { class: 'day' }, new Date(m.created_at).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })));
  const el = h('div', { class: 'msg ' + (mine ? 'mine' : 'theirs'), 'data-id': m.id },
    group && !mine ? h('div', { class: 'who' }, '@' + m.sender_username) : null,
    h('div', { class: 'txt' }, m.content),
    h('div', { class: 'meta' }, fmt(m.created_at), h('button', { class: 'rx', 'aria-label': 'React', onclick: () => togglePicker(m, el) }, '☺')),
    h('div', { class: 'chips' }));
  box.append(el); drawReacts(m, el);
  return k;
}
function drawReacts(m, el) {
  const c = el.querySelector('.chips'); c.replaceChildren();
  const by = {}; (m.reactions || []).forEach(r => (by[r.emoji] ||= []).push(r.user_id));
  Object.entries(by).forEach(([emo, us]) => c.append(h('button', { class: 'chip' + (us.includes(me.id) ? ' me' : ''), onclick: () => react(m, emo) }, `${emo} ${us.length}`)));
}
function togglePicker(m, el) {
  const old = el.querySelector('.picker'); if (old) return old.remove();
  el.append(h('div', { class: 'picker' }, EMOJIS.map(emo => h('button', { onclick: () => { react(m, emo); el.querySelector('.picker')?.remove(); } }, emo))));
}
async function react(m, emo) {
  m.reactions ||= [];
  const has = m.reactions.some(r => r.user_id === me.id && r.emoji === emo);
  m.reactions = has ? m.reactions.filter(r => !(r.user_id === me.id && r.emoji === emo)) : [...m.reactions, { user_id: me.id, emoji: emo }];
  const el = document.querySelector(`[data-id="${m.id}"]`); if (el) drawReacts(m, el);
  const q = has ? sb.from('reactions').delete().match({ message_id: m.id, user_id: me.id, emoji: emo }) : sb.from('reactions').insert({ message_id: m.id, user_id: me.id, emoji: emo });
  const { error } = await q; if (error) toast(error.message);
}
async function refreshReacts(mid) {
  const m = msgs.find(x => x.id === mid); if (!m) return;
  const { data } = await sb.from('messages').select('reactions(user_id,emoji)').eq('id', mid).single();
  if (data) { m.reactions = data.reactions; const el = document.querySelector(`[data-id="${mid}"]`); if (el) drawReacts(m, el); }
}

/* ---------- Composer ---------- */
const box = $('box');
const sync = () => { $('send').disabled = !box.value.trim(); box.style.height = 'auto'; box.style.height = Math.min(box.scrollHeight, 140) + 'px'; };
box.addEventListener('input', sync);
box.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('composer').requestSubmit(); } });
$('composer').onsubmit = async e => {
  e.preventDefault();
  const text = box.value.trim(); if (!text || !active) return;
  box.value = ''; sync();
  const { data, error } = await sb.from('messages').insert({ room_id: active, sender_id: me.id, sender_username: me.username, content: text }).select().single();
  if (error) { box.value = text; sync(); return toast('Not sent: ' + error.message); }
  pushMsg({ ...data, reactions: [] });
};
function pushMsg(m) {
  const r = rooms[m.room_id];
  if (r) { r.last = m; }
  if (m.room_id === active) {
    if (msgs.some(x => x.id === m.id)) return;
    const box = $('msgs'), near = box.scrollHeight - box.scrollTop - box.clientHeight < 120 || m.sender_id === me.id;
    addMsg(m, msgs.length ? dayKey(msgs[msgs.length - 1].created_at) : ''); msgs.push(m);
    if (near) box.scrollTop = box.scrollHeight;
  } else if (m.sender_id !== me.id) unread[m.room_id] = (unread[m.room_id] || 0) + 1;
  renderList();
}

/* ---------- Realtime ---------- */
function subscribe() {
  if (channel) sb.removeChannel(channel);
  channel = sb.channel('whatchat')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, async p => {
      if (!rooms[p.new.room_id]) await loadRooms();
      pushMsg({ ...p.new, reactions: [] });
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'reactions' }, p => refreshReacts((p.new?.message_id) || (p.old?.message_id)))
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'room_members' }, () => loadRooms())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'requests' }, () => loadRequests())
    .subscribe();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && me) { loadRooms(); loadRequests(); } });

/* ---------- New group ---------- */
let gMembers = [];
const dlg = $('groupDlg');
function drawChips() { const c = $('chips'); c.replaceChildren(); gMembers.forEach(u => c.append(h('span', { class: 'chip' }, '@' + u, h('button', { type: 'button', 'aria-label': 'Remove @' + u, onclick: () => { gMembers = gMembers.filter(x => x !== u); drawChips(); } }, '×')))); }
$('newGroup').onclick = () => { gMembers = []; drawChips(); $('gName').value = ''; $('gUser').value = ''; $('gErr').textContent = ''; dlg.showModal(); };
$('gCancel').onclick = () => dlg.close();
async function addMember() {
  const u = clean($('gUser').value), err = $('gErr'); err.textContent = '';
  if (!u) return;
  if (u === me.username) { err.textContent = 'You are added automatically.'; return; }
  if (gMembers.includes(u)) { $('gUser').value = ''; return; }
  const { data } = await sb.from('profiles').select('username').eq('username', u).maybeSingle();
  if (!data) { err.textContent = `User @${u} not found`; return; }
  gMembers.push(u); $('gUser').value = ''; drawChips();
}
$('gAdd').onclick = addMember;
$('gUser').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addMember(); } });
$('groupForm').onsubmit = async e => {
  e.preventDefault();
  if (!gMembers.length) { $('gErr').textContent = 'Add at least one member.'; return; }
  const { data, error } = await sb.rpc('create_group', { gname: $('gName').value, usernames: gMembers });
  if (error) { $('gErr').textContent = error.message; return; }
  dlg.close(); await loadRooms(); openRoom(data);
};

/* ---------- Start ---------- */
(async () => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (PLACEHOLDER) { $('auth').hidden = false; $('authErr').textContent = 'Paste your Supabase URL and anon key into app.js first.'; return; }
  const { data } = await sb.auth.getSession();
  if (data.session) boot(data.session.user); else showAuth();
})();
