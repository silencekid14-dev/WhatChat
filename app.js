// WhatChat — paste your Supabase keys below.
const SUPABASE_URL = 'https://ekqzdjzdawmrxnexkuqy.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_rQBKeGL_YRu3ViQaSOXnGA_DK1yiftI';

const PLACEHOLDER = SUPABASE_URL.startsWith('YOUR_');
const sb = window.supabase.createClient(PLACEHOLDER ? 'https://placeholder.supabase.co' : SUPABASE_URL, PLACEHOLDER ? 'placeholder' : SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
const $ = id => document.getElementById(id);
const EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🎉', '🔥', '💯', '😎', '🤔', '🙌', '👏', '💔', '😡', '🤷‍♂️', '🤷‍♀️', '🤦‍♂️', '🤦‍♀️'];
const NAME_RE = /^[a-z0-9_]{3,20}$/;

let me = null, rooms = {}, unread = {}, requests = [], active = null, msgs = [], channel = null, signup = false;
let typingChannel = null, typingTimer = null, lastTypingSent = 0, heartbeat = null;

let editingMsg = null;
let selectedMsg = null;
let mediaRecorder = null;
let audioChunks = [];
let isRecording = false;

function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const k in props) {
    if (k === 'class') e.className = props[k];
    else if (k === 'style') e.style.cssText = props[k];
    else if (k === 'html') e.innerHTML = props[k]; 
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

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  return new Uint8Array([...rawData].map(c => c.charCodeAt(0)));
}
const VAPID_PUBLIC_KEY = 'BMzR0bcT4dbefdJ2KQVKuO7Y-6ylNW-egJAu94ZzadV5n9dWhejubT-ZAY_fWn6rBE_yaoy1q1agOhf4DnEX2OY';

function isOnline(ts) {
  if (!ts) return false;
  return (Date.now() - new Date(ts).getTime()) < 5 * 60 * 1000;
}

function avatarHtml(name, url, size = 42, online = false) {
  const ava = url 
    ? h('img', { src: url, class: 'ava', style: `width:${size}px;height:${size}px`, alt: name }) 
    : h('span', { class: 'ava', style: `width:${size}px;height:${size}px` }, (name || '?').slice(0, 1).toUpperCase());
  
  if (!online) return ava;
  return h('div', { class: 'ava-container' }, ava, h('span', { class: 'online-dot' }));
}

/* ---------- Markdown ---------- */
function parseMarkdown(text) {
  if (!text) return '';
  let html = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  html = html.replace(/\*\*(.*?)\*\*/g, '<b>$1</b>');
  html = html.replace(/_(.*?)_/g, '<i>$1</i>');
  html = html.replace(/~~(.*?)~~/g, '<s>$1</s>');
  html = html.replace(/`(.*?)`/g, '<code>$1</code>');
  return html;
}
const stripMarkdown = text => text ? text.replace(/[*_~`]/g, '') : '';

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
    else if (!res.data.session) err.textContent = 'Account created. Check your email settings.';
  } else {
    res = await sb.auth.signInWithPassword({ email, password: p });
    if (res.error) err.textContent = 'Wrong username or password.';
  }
  $('authGo').disabled = false;
  if (!res.error && res.data.session) boot(res.data.session.user);
};

$('logout').onclick = async () => {
  try {
    const reg = await swReady();
    const sub = reg && await reg.pushManager.getSubscription();
    if (sub) { await sb.from('push_subscriptions').delete().eq('endpoint', sub.endpoint); await sub.unsubscribe(); }
  } catch { /* ignore */ }
  await sb.auth.signOut();
};

function showAuth() {
  if (channel) { sb.removeChannel(channel); channel = null; }
  if (typingChannel) { sb.removeChannel(typingChannel); typingChannel = null; }
  clearInterval(heartbeat); heartbeat = null;
  me = null; rooms = {}; unread = {}; requests = []; active = null; msgs = [];
  $('userSlideout').classList.remove('open'); $('app').classList.remove('chat-open');
  $('chat').hidden = true; $('placeholder').hidden = false;
  $('app').hidden = true; $('auth').hidden = false; $('p').value = '';
  $('guestBanner').hidden = true; document.body.classList.remove('guest');
  cancelEdit();
}
sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT') showAuth(); });

async function boot(user) {
  const { data: prof } = await sb.from('profiles').select('*').eq('id', user.id).single();
  if (!prof) { await sb.auth.signOut(); return toast('Profile missing. Did you run schema.sql?'); }
  me = prof;
  
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  await sb.from('profiles').update({ last_seen: new Date().toISOString(), timezone: tz }).eq('id', me.id);
  
  renderMe();
  $('auth').hidden = true; $('app').hidden = false;
  
  if (me.is_guest) {
    $('guestBanner').hidden = false;
    $('guestName').textContent = '@' + me.username;
    document.body.classList.add('guest');
  }

  await Promise.all([loadRooms(), loadRequests()]);
  refreshBell();
  if (canNotify && Notification.permission === 'granted') ensurePush().catch(() => {});
  subscribe();
  
  clearInterval(heartbeat);
  heartbeat = setInterval(async () => {
    if (me) await sb.from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', me.id);
  }, 120000);

  const url = new URL(location.href);
  const want = url.searchParams.get('room');
  if (want && rooms[want]) { openRoom(want); history.replaceState(null, '', location.pathname); }
  
  const targetUser = url.searchParams.get('chat');
  if (targetUser) {
    const { data: p } = await sb.from('profiles').select('id').eq('username', targetUser).single();
    if (p) {
      const dm = Object.values(rooms).find(r => !r.is_group && r.members.some(m => m.id === p.id));
      if (dm) openRoom(dm.id);
      else {
        const { data, error } = await sb.rpc('create_group', { gname: ' ', usernames: [targetUser] });
        if (!error) { await loadRooms(); openRoom(data); }
      }
    }
    history.replaceState(null, '', location.pathname);
  }
}

/* ---------- Guest Claim ---------- */
$('claimBtn').onclick = () => $('claimDlg').showModal();
$('claimCancel').onclick = () => $('claimDlg').close();
$('claimForm').onsubmit = async e => {
  e.preventDefault();
  const newName = clean($('claimUser').value);
  const pass = $('claimPass').value;
  const err = $('claimErr');
  err.textContent = '';
  if (!NAME_RE.test(newName)) return err.textContent = 'Invalid username.';
  
  $('claimForm').querySelector('button[type="submit"]').disabled = true;
  const email = `${newName}@whatchat.app`;

  const { error: authErr } = await sb.auth.updateUser({ email, password: pass });
  if (authErr) {
    err.textContent = authErr.message.includes('registered') ? 'Username taken.' : authErr.message;
    $('claimForm').querySelector('button[type="submit"]').disabled = false;
    return;
  }

  const { error: dbErr } = await sb.from('profiles').update({ username: newName, is_guest: false }).eq('id', me.id);
  if (dbErr) {
    err.textContent = 'Database error. Try another username.';
    $('claimForm').querySelector('button[type="submit"]').disabled = false;
    return;
  }

  me.username = newName;
  me.is_guest = false;
  renderMe();
  $('guestBanner').hidden = true;
  document.body.classList.remove('guest');
  $('claimDlg').close();
  toast('Account claimed successfully!');
};

$('copyLinkBtn').onclick = () => {
  const url = `${location.origin}${location.pathname}?chat=${me.username}`;
  navigator.clipboard.writeText(url).then(() => toast('Chat link copied!')).catch(() => toast('Failed to copy'));
};

function renderMe() {
  $('meName').textContent = '@' + me.username;
  $('meAva').replaceChildren(avatarHtml(me.username, me.avatar_url, 28));
}

/* ---------- Profile Modal ---------- */
$('meBtn').onclick = () => {
  $('profileDlg').showModal();
  drawProfilePreview();
  $('profNameInput').value = me.username;
  $('profBioInput').value = me.bio || '';
  $('profErr').textContent = '';
};
$('profCancel').onclick = () => $('profileDlg').close();

function drawProfilePreview() {
  const p = $('profAvaPreview'); p.replaceChildren();
  p.append(avatarHtml(me.username, me.avatar_url, 90));
  $('removeBtn').hidden = !me.avatar_url;
}

$('saveProfileBtn').onclick = async () => {
  const newName = clean($('profNameInput').value);
  const newBio = $('profBioInput').value.trim();
  if (!NAME_RE.test(newName)) return $('profErr').textContent = 'Invalid name format (3-20 chars).';
  
  $('saveProfileBtn').disabled = true;
  const { error } = await sb.from('profiles').update({ username: newName, bio: newBio }).eq('id', me.id);
  $('saveProfileBtn').disabled = false;
  
  if (error) {
    if (error.code === '23505') $('profErr').textContent = 'Username already taken.';
    else $('profErr').textContent = error.message;
    return;
  }
  me.username = newName;
  me.bio = newBio;
  renderMe();
  await loadRooms();
  toast('Profile updated');
  $('profileDlg').close();
};

$('uploadBtn').onclick = () => $('avatarInput').click();
$('avatarInput').onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  if (!file.type.startsWith('image/') || file.size > 50 * 1024 * 1024) { $('profErr').textContent = 'Pick an image under 50 MB.'; e.target.value = ''; return; }
  $('profErr').textContent = 'Uploading...';
  try {
    const oldUrl = me.avatar_url;
    const ext = file.name.split('.').pop() || 'png';
    const path = `${me.id}/${Date.now()}.${ext}`;
    const { error: upErr } = await sb.storage.from('avatars').upload(path, file);
    if (upErr) throw upErr;
    
    const { data: { publicUrl } } = sb.storage.from('avatars').getPublicUrl(path);
    
    const { error: dbErr } = await sb.from('profiles').update({ avatar_url: publicUrl }).eq('id', me.id);
    if (dbErr) throw dbErr;
    const oldPath = oldUrl && oldUrl.split('/avatars/')[1];
    if (oldPath) sb.storage.from('avatars').remove([oldPath]).catch(console.error);
    
    me.avatar_url = publicUrl;
    $('profErr').textContent = '';
    renderMe();
    drawProfilePreview();
    await loadRooms(); 
    toast('Profile picture updated');
  } catch (err) {
    $('profErr').textContent = err.message || 'Upload failed';
  }
  e.target.value = '';
};

$('removeBtn').onclick = async () => {
  $('profErr').textContent = 'Removing...';
  try {
    if (me.avatar_url) {
      const path = me.avatar_url.split('/avatars/')[1];
      if (path) await sb.storage.from('avatars').remove([path]);
    }
    const { error } = await sb.from('profiles').update({ avatar_url: null }).eq('id', me.id);
    if (error) throw error;
    
    me.avatar_url = null;
    $('profErr').textContent = '';
    renderMe();
    drawProfilePreview();
    await loadRooms();
    toast('Profile picture removed');
  } catch (err) {
    $('profErr').textContent = err.message;
  }
};

/* ---------- Data & Rooms ---------- */
async function loadRooms() {
  const { data: mem } = await sb.from('room_members').select('room_id, last_read_at, rooms(id,name,is_group,created_at)').eq('user_id', me.id);
  const next = {};
  (mem || []).forEach(m => { if (m.rooms) next[m.room_id] = { ...m.rooms, members: [], last: null }; });
  const ids = Object.keys(next);
  
  if (ids.length) {
    const { data: counts } = await sb.rpc('get_unread_counts');
    unread = {};
    if (counts) counts.forEach(c => unread[c.room_id] = Number(c.unread_count));

    const [{ data: all }, { data: last }] = await Promise.all([
      sb.from('room_members').select('room_id,user_id,profiles(username, avatar_url, bio, last_seen, timezone)').in('room_id', ids),
      sb.from('messages').select('room_id,sender_id,content,sender_username,created_at,audio_url').in('room_id', ids).order('created_at', { ascending: false }).limit(400)
    ]);
    (all || []).forEach(m => next[m.room_id].members.push({ 
      id: m.user_id, 
      username: m.profiles?.username || '?', 
      avatar_url: m.profiles?.avatar_url,
      bio: m.profiles?.bio,
      last_seen: m.profiles?.last_seen,
      timezone: m.profiles?.timezone
    }));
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
const nameOf = (roomId, userId, fallback) => rooms[roomId]?.members.find(x => x.id === userId)?.username || fallback;
const roomTitle = r => r.is_group ? r.name : '@' + (other(r)?.username || 'unknown');

function renderList() {
  const list = $('list'); list.replaceChildren();
  const arr = Object.values(rooms).sort((a, b) => new Date(b.last?.created_at || b.created_at) - new Date(a.last?.created_at || a.created_at));
  $('empty').hidden = arr.length > 0 || requests.length > 0;
  
  arr.forEach(r => {
    const t = roomTitle(r), n = unread[r.id] || 0;
    const rawPrev = r.last ? (r.last.content ? stripMarkdown(r.last.content) : (r.last.audio_url ? '🎤 Voice note' : '')) : '';
    const prev = r.last ? (r.is_group ? nameOf(r.id, r.last.sender_id, r.last.sender_username) + ': ' : '') + rawPrev : 'No messages yet';
    
    const isGroup = r.is_group;
    const otherUser = other(r);
    const avaName = isGroup ? t : (otherUser?.username || '?');
    const avaUrl = isGroup ? null : otherUser?.avatar_url;
    const isOn = !isGroup && otherUser && isOnline(otherUser.last_seen);
    
    list.append(h('button', { class: 'item' + (r.id === active ? ' on' : ''), onclick: () => openRoom(r.id) },
      avatarHtml(avaName, avaUrl, 42, isOn),
      h('span', { class: 't' }, h('b', {}, t), h('small', {}, prev)),
      n ? h('span', { class: 'dot' }, String(n)) : null));
  });

  const total = Object.values(unread).reduce((a, b) => a + b, 0);
  if ('setAppBadge' in navigator) {
    if (total > 0) navigator.setAppBadge(total).catch(console.error);
    else navigator.clearAppBadge().catch(console.error);
  }
  document.title = total ? `(${total}) WhatChat` : 'WhatChat';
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

/* ---------- Notifications ---------- */
const canNotify = 'Notification' in window;
function refreshBell() {
  const b = $('bell'); if (!b) return;
  if (!canNotify) { b.hidden = false; b.textContent = '🔕'; return; }
  const p = Notification.permission;
  b.hidden = false;
  b.classList.toggle('on', p === 'granted');
  b.textContent = p === 'granted' ? '🔔' : '🔕';
}

async function swReady() {
  if (!('serviceWorker' in navigator)) return null;
  try { return await navigator.serviceWorker.ready; } catch { return null; }
}

async function notify(title, body, roomId, tag) {
  if (!canNotify || Notification.permission !== 'granted') return;
  const opts = { body, tag: tag || 'whatchat', renotify: true, icon: 'icon.svg', badge: 'icon.svg', data: { room: roomId || null } };
  try {
    const reg = await swReady();
    if (reg) await reg.showNotification(title, opts);
    else new Notification(title, opts);
  } catch { /* ignore */ }
}

function maybeNotify(m) {
  if (!me || !m || m.sender_id === me.id) return;
  const focused = !document.hidden && document.hasFocus();
  if (m.room_id === active && focused) return;
  const r = rooms[m.room_id];
  const who = nameOf(m.room_id, m.sender_id, m.sender_username);
  const title = r && r.is_group ? `${who} · ${r.name}` : `@${who}`;
  notify(title, m.content || 'New voice note', m.room_id, 'room-' + m.room_id);
}

function sameKey(sub) {
  const cur = sub.options && sub.options.applicationServerKey;
  if (!cur) return true;
  const want = urlBase64ToUint8Array(VAPID_PUBLIC_KEY), have = new Uint8Array(cur);
  return want.length === have.length && want.every((b, i) => b === have[i]);
}

async function ensurePush() {
  const reg = await swReady();
  if (!reg || !reg.pushManager) throw new Error('Push not supported');
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub)) { await sub.unsubscribe(); sub = null; }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) });
  const j = sub.toJSON();
  const { error } = await sb.rpc('save_push_sub', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth });
  if (error) throw error;
}

$('bell').onclick = async () => {
  if (!canNotify) return toast(/iPhone|iPad|iPod/.test(navigator.userAgent) ? 'iPhone: tap Share, then Add to Home Screen.' : 'This browser does not support notifications.');
  if (Notification.permission === 'denied') return toast('Notifications are blocked.');
  if (Notification.permission === 'default') {
    const p = await Notification.requestPermission();
    refreshBell();
    if (p !== 'granted') return toast('Notifications not enabled.');
  }
  try { await ensurePush(); } catch (err) { return toast('Could not enable push.'); }
  notify('WhatChat', 'Push notifications are on! 🎉', null, 'test');
  toast('Push notifications enabled');
};

/* ---------- Slideout Profile ---------- */
function openUserProfile(user) {
  if (!user) return;
  $('slideoutName').textContent = '@' + user.username;
  $('slideoutBio').textContent = user.bio || 'No bio yet.';
  $('slideoutAva').replaceChildren(avatarHtml(user.username, user.avatar_url, 100));
  
  const now = new Date();
  const opts = { hour: '2-digit', minute: '2-digit' };
  if (user.timezone) opts.timeZone = user.timezone;
  
  try {
    const timeStr = now.toLocaleTimeString([], opts);
    const tzStr = user.timezone ? user.timezone.split('/').pop().replace('_', ' ') : 'Local time';
    $('slideoutTime').textContent = `${timeStr} (${tzStr})`;
  } catch (e) {
    $('slideoutTime').textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  $('userSlideout').classList.add('open');
}

$('closeSlideout').onclick = () => $('userSlideout').classList.remove('open');

/* ---------- Chat & Editing ---------- */
async function openRoom(id) {
  if (!rooms[id]) return;
  active = id; unread[id] = 0; renderList();
  sb.from('room_members').update({ last_read_at: new Date().toISOString() }).match({ room_id: id, user_id: me.id }).then();
  
  if (typingChannel) sb.removeChannel(typingChannel);
  $('typing').hidden = true;
  typingChannel = sb.channel('typing-' + id)
    .on('broadcast', { event: 'typing' }, payload => {
      if (payload.payload.user_id === me.id) return;
      $('typing').replaceChildren(`@${String(payload.payload.username || '').slice(0, 20)} is typing`, h('span', {}, '.'), h('span', {}, '.'), h('span', {}, '.'));
      $('typing').hidden = false;
      clearTimeout(typingTimer);
      typingTimer = setTimeout(() => { $('typing').hidden = true; }, 3000);
    }).subscribe();

  const r = rooms[id];
  $('title').textContent = roomTitle(r);
  $('sub').textContent = r.is_group ? `${r.members.length} members: ` + r.members.map(m => '@' + m.username).join(', ') : 'Private 1-on-1 chat';
  
  if (!r.is_group) {
    const otherUser = other(r);
    $('chatAva').replaceChildren(avatarHtml(otherUser?.username, otherUser?.avatar_url, 32));
    $('chatHeaderProfile').onclick = () => openUserProfile(otherUser);
    $('box').placeholder = `Message @${otherUser?.username || 'user'}`;
  } else {
    $('chatAva').replaceChildren(); 
    $('chatHeaderProfile').onclick = null;
    $('box').placeholder = `Message ${r.name}`;
  }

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
  cancelEdit();
}

function closeChat() { 
  active = null; $('chat').hidden = true; $('placeholder').hidden = false; $('app').classList.remove('chat-open'); renderList(); 
  $('userSlideout').classList.remove('open');
  if (typingChannel) { sb.removeChannel(typingChannel); typingChannel = null; }
  cancelEdit(); 
}
$('back').onclick = closeChat;

function renderMsgs() { const box = $('msgs'); box.replaceChildren(); let day = ''; msgs.forEach(m => { day = addMsg(m, day); }); box.scrollTop = box.scrollHeight; }

function addMsg(m, day) {
  const box = $('msgs'), group = rooms[m.room_id]?.is_group, mine = m.sender_id === me.id;
  const k = dayKey(m.created_at);
  if (k !== day) box.append(h('div', { class: 'day' }, new Date(m.created_at).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })));
  
  const contentHtml = m.content ? parseMarkdown(m.content) : '';
  
  const el = h('div', { class: 'msg ' + (mine ? 'mine' : 'theirs'), 'data-id': m.id },
    group && !mine ? h('div', { class: 'who' }, '@' + nameOf(m.room_id, m.sender_id, m.sender_username)) : null,
    m.audio_url ? h('audio', { src: m.audio_url, controls: true, style: 'max-width:100%; height:36px; margin-top:4px;' }) : null,
    m.content ? h('div', { class: 'txt', html: contentHtml }) : null,
    h('div', { class: 'meta' }, 
      m.edited_at ? h('span', { class: 'edited' }, '(edited)') : null,
      fmt(m.created_at), 
      h('button', { class: 'rx', 'aria-label': 'React', onclick: (e) => { e.stopPropagation(); togglePicker(m, el); } }, '☺')
    ),
    h('div', { class: 'chips' })
  );
  
  // Action Menu Listeners
  el.addEventListener('contextmenu', (e) => { e.preventDefault(); showMsgMenu(e, m, mine); });
  let pressTimer;
  el.addEventListener('touchstart', (e) => { pressTimer = setTimeout(() => { showMsgMenu(e, m, mine); }, 600); }, { passive: true });
  el.addEventListener('touchend', () => clearTimeout(pressTimer));
  el.addEventListener('touchmove', () => clearTimeout(pressTimer));
  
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

/* ---------- Message Actions (Edit/Delete) ---------- */
function showMsgMenu(e, m, mine) {
  if (!mine) return;
  selectedMsg = m;
  const menu = $('msgMenu');
  menu.hidden = false;
  
  let x = e.touches ? e.touches[0].clientX : e.clientX;
  let y = e.touches ? e.touches[0].clientY : e.clientY;
  
  if (x > window.innerWidth - 130) x = window.innerWidth - 130;
  if (y > window.innerHeight - 100) y = window.innerHeight - 100;

  menu.style.left = `${x}px`;
  menu.style.top = `${y}px`;
}

document.addEventListener('click', (e) => {
  if (!$('msgMenu').contains(e.target) && !e.target.closest('.msg')) {
    $('msgMenu').hidden = true;
  }
  if (!e.target.closest('.picker') && !e.target.closest('.rx') && !e.target.closest('#composerEmojiPicker') && !e.target.closest('#emojiBtn')) {
    document.querySelectorAll('.picker').forEach(p => p.remove());
    const ce = document.getElementById('composerEmojiPicker'); if (ce) ce.remove();
  }
});

$('menuEdit').onclick = () => {
  if (!selectedMsg) return;
  $('msgMenu').hidden = true;
  editingMsg = selectedMsg;
  $('box').value = editingMsg.content;
  $('editPreview').hidden = false;
  $('editText').textContent = editingMsg.content;
  $('box').focus();
  sync();
};

function cancelEdit() {
  editingMsg = null;
  $('editPreview').hidden = true;
  $('box').value = '';
  sync();
}
$('cancelEdit').onclick = cancelEdit;

$('menuDelete').onclick = async () => {
  if (!selectedMsg) return;
  $('msgMenu').hidden = true;
  if (!confirm('Delete this message?')) return;
  
  const id = selectedMsg.id;
  msgs = msgs.filter(x => x.id !== id);
  document.querySelector(`[data-id="${id}"]`)?.remove();
  
  if (selectedMsg.audio_url) {
    const path = selectedMsg.audio_url.split('/voice-notes/')[1];
    if (path) sb.storage.from('voice-notes').remove([path]).catch(console.error);
  }
  
  const { error } = await sb.from('messages').delete().eq('id', id);
  if (error) toast('Failed to delete from database: ' + error.message);
};

/* ---------- Toolbar & Emoji ---------- */
document.querySelectorAll('.tool[data-md]').forEach(btn => {
  btn.onclick = () => {
    const md = btn.dataset.md;
    const start = $('box').selectionStart;
    const end = $('box').selectionEnd;
    const text = $('box').value;
    const before = text.substring(0, start);
    const after = text.substring(end);
    const selected = text.substring(start, end);
    $('box').value = before + md + selected + md + after;
    $('box').focus();
    $('box').setSelectionRange(start + md.length, end + md.length);
    sync();
  };
});

$('emojiBtn').onclick = (e) => {
  e.stopPropagation();
  const existing = document.getElementById('composerEmojiPicker');
  if (existing) return existing.remove();
  
  const picker = h('div', { class: 'picker', id: 'composerEmojiPicker', style: 'position:absolute; bottom:100%; left:1rem; margin-bottom:0.5rem; max-width:300px; flex-wrap:wrap; background:var(--panel2); padding:0.5rem; border-radius:12px; box-shadow:0 5px 15px rgba(0,0,0,0.3); z-index:10; display:flex; gap:0.2rem;' },
    EMOJIS.map(emo => h('button', { type:'button', style:'font-size:1.2rem; padding:0.2rem;', onclick: () => { $('box').value += emo; sync(); picker.remove(); } }, emo))
  );
  $('composerArea').style.position = 'relative';
  $('composerArea').append(picker);
};

/* ---------- Audio Recording ---------- */
$('recordBtn').onclick = async () => {
  if (me.is_guest) {
    toast('Claim your username first to send voice notes!');
    return $('claimDlg').showModal();
  }

  if (isRecording) {
    mediaRecorder.stop();
    return;
  }
  
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaRecorder = new MediaRecorder(stream);
    audioChunks = [];
    const currentRoom = active;
    
    mediaRecorder.ondataavailable = e => audioChunks.push(e.data);
    mediaRecorder.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      isRecording = false;
      $('recordBtn').textContent = '🎤';
      $('recordBtn').style.color = 'var(--mute)';
      
      const blob = new Blob(audioChunks, { type: 'audio/webm' });
      if (blob.size < 100) return; // lower threshold to 100 bytes
      
      toast('Uploading voice note...');
      const path = `${me.id}/${Date.now()}.webm`;
      const { error: upErr } = await sb.storage.from('voice-notes').upload(path, blob);
      if (upErr) return toast('Upload failed');
      
      const { data: { publicUrl } } = sb.storage.from('voice-notes').getPublicUrl(path);
      
      const { data, error } = await sb.from('messages').insert({ 
        room_id: currentRoom, sender_id: me.id, sender_username: me.username, 
        content: null, audio_url: publicUrl // fixed: null instead of empty string
      }).select().single();
      
      if (error) toast('Failed to send audio: ' + error.message);
      else pushMsg({ ...data, reactions: [] });
    };
    
    mediaRecorder.start();
    isRecording = true;
    $('recordBtn').textContent = '⏹️';
    $('recordBtn').style.color = 'var(--danger)';
  } catch (err) {
    toast('Microphone access denied.');
  }
};

/* ---------- Composer Send/Edit ---------- */
const box = $('box');
const sync = () => { 
  $('send').disabled = !box.value.trim() && !editingMsg; 
  box.style.height = 'auto'; 
  box.style.height = Math.min(box.scrollHeight, 140) + 'px'; 
};
box.addEventListener('input', () => {
  sync();
  if (active && box.value.trim() && typingChannel) {
    const now = Date.now();
    if (now - lastTypingSent > 2000) {
      typingChannel.send({ type: 'broadcast', event: 'typing', payload: { user_id: me.id, username: me.username } });
      lastTypingSent = now;
    }
  }
});
box.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('composer').requestSubmit(); } });

$('composer').onsubmit = async e => {
  e.preventDefault();
  const text = box.value.trim(); 
  if (!text || !active) return;
  
  if (editingMsg) {
    // Save edit and verify it actually updated in database
    const { data, error } = await sb.from('messages').update({ content: text, edited_at: new Date().toISOString() }).eq('id', editingMsg.id).select().single();
    if (error || !data) {
      return toast('Edit failed: Make sure you ran the SQL policies.'); 
    }
    
    editingMsg.content = text;
    editingMsg.edited_at = new Date().toISOString();
    
    const el = document.querySelector(`[data-id="${editingMsg.id}"]`);
    if (el) {
      const txt = el.querySelector('.txt');
      if (txt) txt.innerHTML = parseMarkdown(text);
      const meta = el.querySelector('.meta');
      if (meta && !meta.querySelector('.edited')) {
        meta.insertBefore(h('span', { class: 'edited' }, '(edited)'), meta.firstChild);
      }
    }
    cancelEdit();
    return;
  }

  box.value = ''; sync();
  const { data, error } = await sb.from('messages').insert({ room_id: active, sender_id: me.id, sender_username: me.username, content: text }).select().single();
  if (error) { 
    box.value = text; sync(); 
    if (error.message.includes('Guest message limit')) {
      toast('Guest limit reached. Claim your username!');
      $('claimDlg').showModal();
    } else {
      toast('Not sent: ' + error.message); 
    }
    return; 
  }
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
    
    sb.from('room_members').update({ last_read_at: new Date().toISOString() }).match({ room_id: active, user_id: me.id }).then();
    if (typingChannel && m.sender_id !== me.id) $('typing').hidden = true;
    
  } else if (m.sender_id !== me.id) {
    unread[m.room_id] = (unread[m.room_id] || 0) + 1;
  }
  renderList();
}

/* ---------- Realtime ---------- */
function subscribe() {
  if (channel) sb.removeChannel(channel);
  channel = sb.channel('whatchat')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, async p => {
      if (!rooms[p.new.room_id]) await loadRooms();
      maybeNotify(p.new);
      pushMsg({ ...p.new, reactions: [] });
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, p => {
      // Look for message in memory
      const m = msgs.find(x => x.id === p.new.id);
      if (m) {
        m.content = p.new.content;
        m.edited_at = p.new.edited_at;
        const el = document.querySelector(`[data-id="${m.id}"]`);
        if (el) {
          const txt = el.querySelector('.txt');
          if (txt) txt.innerHTML = parseMarkdown(m.content);
          const meta = el.querySelector('.meta');
          if (meta && !meta.querySelector('.edited')) {
            meta.insertBefore(h('span', { class: 'edited' }, '(edited)'), meta.firstChild);
          }
        }
      }
    })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, p => {
      msgs = msgs.filter(x => x.id !== p.old.id);
      document.querySelector(`[data-id="${p.old.id}"]`)?.remove();
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'reactions' }, p => refreshReacts((p.new?.message_id) || (p.old?.message_id)))
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'room_members' }, () => loadRooms())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'requests' }, async p => {
      await loadRequests();
      if (p.eventType === 'INSERT' && p.new?.to_id === me.id) {
        const q = requests.find(x => x.id === p.new.id);
        notify('New chat request', q ? `@${q.from.username} wants to chat with you` : 'You have a new chat request', null, 'req-' + p.new.id);
      }
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, async p => {
      if (p.new.id !== me.id && (p.old.avatar_url !== p.new.avatar_url || p.old.username !== p.new.username || p.old.bio !== p.new.bio)) {
        await loadRooms();
        if (active) openRoom(active);
      }
    })
    .subscribe();
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && me) { 
    loadRooms(); 
    loadRequests();
    sb.from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', me.id).then();
    if ('clearAppBadge' in navigator) navigator.clearAppBadge().catch(()=>{});
  }
});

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
  if ('serviceWorker' in navigator) {
    const hadController = !!navigator.serviceWorker.controller; let reloaded = false;
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
      .then(reg => document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); }))
      .catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloaded) return;
      if (box.value.trim() || document.querySelector('dialog[open]')) { toast('New version ready. Refresh when you can.'); return; }
      reloaded = true; location.reload();
    });
    navigator.serviceWorker.addEventListener('message', async e => {
      const id = e.data && e.data.room;
      if (e.data?.type !== 'open-room' || !id || !me) return;
      if (!rooms[id]) await loadRooms();
      if (rooms[id]) openRoom(id);
    });
  }
  if (PLACEHOLDER) { $('auth').hidden = false; $('authErr').textContent = 'Paste your Supabase keys in app.js'; return; }
  
  const { data } = await sb.auth.getSession();
  if (data.session) {
    boot(data.session.user);
  } else {
    const url = new URL(location.href);
    const targetUser = url.searchParams.get('chat');
    
    if (targetUser) {
      const { data: authData, error: authErr } = await sb.auth.signInAnonymously();
      if (authErr) { showAuth(); toast('Anonymous sign-in is disabled. Enable it in Supabase Auth Settings.'); return; }
      
      const guestName = `guest_${Math.floor(Math.random() * 9000) + 1000}`;
      await sb.from('profiles').update({ username: guestName, is_guest: true }).eq('id', authData.user.id);
      
      await boot(authData.user);
    } else {
      showAuth();
    }
  }
})();