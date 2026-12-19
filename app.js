// WhatChat — paste your Supabase keys below.
const SUPABASE_URL = 'https://ekqzdjzdawmrxnexkuqy.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_rQBKeGL_YRu3ViQaSOXnGA_DK1yiftI';

const PLACEHOLDER = SUPABASE_URL.startsWith('YOUR_');
const sb = window.supabase.createClient(PLACEHOLDER ? 'https://placeholder.supabase.co' : SUPABASE_URL, PLACEHOLDER ? 'placeholder' : SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
const $ = id => document.getElementById(id);
const EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🎉', '🔥', '💯', '😎', '🤔', '🙌', '👏', '💔', '😡', '🤷‍♂️', '🤷‍♀️', '🤦‍♂️', '🤦‍♀️',
  '😍', '🥰', '😘', '😭', '🤣', '😅', '😊', '🥳', '🤩', '😴', '🤯', '😬', '🙄', '👀', '🤝', '💪', '✅', '💖', '✨', '🙈', '😇'];
const NAME_RE = /^[a-z0-9_]{3,20}$/;

let me = null, rooms = {}, unread = {}, requests = [], active = null, msgs = [], channel = null, signup = false;
let typingChannel = null, typingTimer = null, lastTypingSent = 0, heartbeat = null;

let editingMsg = null;
let locks = [], lastDayKey = '';
let starSet = new Set(), starRows = [], updatesList = [], updReadAt = null, updatesOpen = false, sqOffset = 0, sqToken = 0;
let aiOpen = false, aiMsgs = [], aiBusy = false, aiMore = false;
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
const fmt = d => new Date(d).toLocaleString(wcLocale(), { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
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

/* ---------- PWA Install (DOWNLOAD APP button on login) ---------- */
let deferredPrompt = null;
function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true
    || document.referrer.includes('android-app://');
}
function showDownloadAppBtn(show) {
  const btn = $('downloadAppBtn');
  const hint = $('downloadAppHint');
  if (!btn) return;
  if (isStandalone()) { btn.hidden = true; if (hint) hint.hidden = true; return; }
  btn.hidden = !show;
  if (hint) hint.hidden = !show;
}
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferredPrompt = e;
  if ($('auth') && !$('auth').hidden) showDownloadAppBtn(true);
});
window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  showDownloadAppBtn(false);
  toast(tr('instOk'));
});
function ensureDownloadAppVisibleOnAuth() {
  if (isStandalone()) return;
  if ($('auth') && !$('auth').hidden) showDownloadAppBtn(true);
}

/* ---------- Auth ---------- */
function setMode(up) {
  signup = up;
  $('tabIn').classList.toggle('on', !up); $('tabUp').classList.toggle('on', up);
  $('authGo').textContent = up ? tr('mkAcct') : tr('logIn');
  $('p').autocomplete = up ? 'new-password' : 'current-password';
  $('authErr').textContent = '';
}
$('tabIn').onclick = () => setMode(false);
$('tabUp').onclick = () => setMode(true);

// DOWNLOAD APP button (shown on login so people install the PWA)
$('downloadAppBtn').onclick = async () => {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    try {
      const choice = await deferredPrompt.userChoice;
      if (choice && choice.outcome === 'accepted') showDownloadAppBtn(false);
    } catch { /* ignore */ }
    deferredPrompt = null;
    return;
  }
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
  if (isIOS) {
    toast(tr('iosHow'));
  } else {
    toast(tr('brHow'));
  }
};

$('authForm').onsubmit = async e => {
  e.preventDefault();
  const u = clean($('u').value), p = $('p').value, err = $('authErr');
  err.textContent = '';
  if (!NAME_RE.test(u)) return err.textContent = tr('nameRule');
  $('authGo').disabled = true;
  const email = `${u}@whatchat.app`;
  let res;
  if (signup) {
    res = await sb.auth.signUp({ email, password: p, options: { data: { username: u } } });
    if (res.error) err.textContent = /database|already|registered/i.test(res.error.message) ? tr('takenTry', { u }) : res.error.message;
    else if (!res.data.session) err.textContent = tr('acctMade');
  } else {
    res = await sb.auth.signInWithPassword({ email, password: p });
    if (res.error) err.textContent = tr('badPw');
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
  me = null; rooms = {}; unread = {}; requests = []; active = null; msgs = []; locks = []; updatesList = []; updReadAt = null; updatesOpen = false; starSet = new Set(); aiMsgs = []; aiOpen = false; aiBusy = false; aiMore = false;
  $('userSlideout').classList.remove('open'); $('app').classList.remove('chat-open');
  $('chat').hidden = true; $('placeholder').hidden = false;
  $('app').hidden = true; $('auth').hidden = false; $('p').value = '';
  $('guestBanner').hidden = true; document.body.classList.remove('guest');
  cancelEdit();
  ensureDownloadAppVisibleOnAuth();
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
  showDownloadAppBtn(false);
  
  if (me.is_guest) {
    $('guestBanner').hidden = false;
    $('guestName').textContent = '@' + me.username;
    document.body.classList.add('guest');
  }

  await Promise.all([loadRooms(), loadRequests()]);
  markDelivered();
  loadUpdates();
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
  if (!NAME_RE.test(newName)) return err.textContent = tr('badUser');
  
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
  toast(tr('claimed'));
};

$('copyLinkBtn').onclick = () => {
  const url = `${location.origin}${location.pathname}?chat=${me.username}`;
  navigator.clipboard.writeText(url).then(() => toast(tr('linkOk'))).catch(() => toast(tr('linkFail')));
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
  if (!NAME_RE.test(newName)) return $('profErr').textContent = tr('badName');
  
  $('saveProfileBtn').disabled = true;
  const { error } = await sb.from('profiles').update({ username: newName, bio: newBio }).eq('id', me.id);
  $('saveProfileBtn').disabled = false;
  
  if (error) {
    if (error.code === '23505') $('profErr').textContent = tr('nameTaken');
    else $('profErr').textContent = error.message;
    return;
  }
  me.username = newName;
  me.bio = newBio;
  renderMe();
  await loadRooms();
  toast(tr('profOk'));
  $('profileDlg').close();
};

$('uploadBtn').onclick = () => $('avatarInput').click();
$('avatarInput').onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  if (!file.type.startsWith('image/') || file.size > 50 * 1024 * 1024) { $('profErr').textContent = tr('img50'); e.target.value = ''; return; }
  $('profErr').textContent = tr('uploading');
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
    toast(tr('picOk'));
  } catch (err) {
    $('profErr').textContent = err.message || 'Upload failed';
  }
  e.target.value = '';
};

$('removeBtn').onclick = async () => {
  $('profErr').textContent = tr('removing');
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
    toast(tr('picGone'));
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
      sb.from('room_members').select('room_id,user_id,last_read_at,last_delivered_at,profiles(username, avatar_url, bio, last_seen, timezone)').in('room_id', ids),
      sb.from('messages').select('room_id,sender_id,content,sender_username,created_at,audio_url,media_type').in('room_id', ids).order('created_at', { ascending: false }).limit(400)
    ]);
    (all || []).forEach(m => next[m.room_id].members.push({ 
      id: m.user_id, 
      username: m.profiles?.username || '?', 
      avatar_url: m.profiles?.avatar_url,
      bio: m.profiles?.bio,
      last_seen: m.profiles?.last_seen,
      timezone: m.profiles?.timezone,
      last_read_at: m.last_read_at,
      last_delivered_at: m.last_delivered_at
    }));
    (last || []).forEach(m => { if (!next[m.room_id].last) next[m.room_id].last = m; });
  }
  rooms = next;
  renderList();
  if (active && !rooms[active]) closeChat();
  else if (active) updateTicks();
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
  list.append(updatesItem());
  list.append(aiItem());
  
  arr.forEach(r => {
    const t = roomTitle(r), n = unread[r.id] || 0;
    const rawPrev = r.last ? (r.last.content ? stripMarkdown(r.last.content) : ((r.last.audio_url || r.last.media_type) ? mediaLabel(r.last) : '')) : '';
    const prev = r.last ? (r.is_group ? nameOf(r.id, r.last.sender_id, r.last.sender_username) + ': ' : '') + rawPrev : tr('noMsgs');
    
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

  const total = Object.values(unread).reduce((a, b) => a + b, 0) + updUnread();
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
      box.append(h('div', { class: 'req' }, tr('wants', { u: q.from.username }),
        h('div', { class: 'row' },
          h('button', { class: 'primary', onclick: () => accept(q.id) }, tr('accept')),
          h('button', { class: 'ghost', onclick: () => decline(q.id) }, tr('decline')))));
    } else box.append(h('div', { class: 'req' }, tr('waits', { u: q.to.username })));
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
  if (u === me.username) return toast(tr('isYou'));
  const { data: p } = await sb.from('profiles').select('id,username').eq('username', u).maybeSingle();
  if (!p) return toast(tr('noUser', { u }));
  const dm = Object.values(rooms).find(r => !r.is_group && r.members.some(m => m.id === p.id));
  if (dm) { $('q').value = ''; return openRoom(dm.id); }
  const pend = requests.find(q => [q.from_id, q.to_id].includes(p.id));
  if (pend) return toast(pend.to_id === me.id ? tr('askedYou', { u }) : tr('alrSent', { u }));
  const { error } = await sb.from('requests').insert({ from_id: me.id, to_id: p.id });
  if (error) return toast(error.message);
  $('q').value = ''; toast(tr('reqOk', { u })); loadRequests();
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
  notify(title, m.content || (m.media_type ? mediaLabel(m) : tr('newVoice')), m.room_id, 'room-' + m.room_id);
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
  if (!canNotify) return toast(/iPhone|iPad|iPod/.test(navigator.userAgent) ? tr('iphNotif') : tr('noNotif'));
  if (Notification.permission === 'denied') return toast(tr('blocked'));
  if (Notification.permission === 'default') {
    const p = await Notification.requestPermission();
    refreshBell();
    if (p !== 'granted') return toast(tr('notOff'));
  }
  try { await ensurePush(); } catch (err) { return toast(tr('pushBad')); }
  notify('WhatChat', tr('pushNote'), null, 'test');
  toast(tr('pushOk'));
};

/* ---------- Slideout Profile ---------- */
function openUserProfile(user) {
  if (!user) return;
  $('slideoutName').textContent = '@' + user.username;
  $('slideoutBio').textContent = user.bio || tr('noBio');
  $('slideoutAva').replaceChildren(avatarHtml(user.username, user.avatar_url, 100));
  
  const now = new Date();
  const opts = { hour: '2-digit', minute: '2-digit' };
  if (user.timezone) opts.timeZone = user.timezone;
  
  try {
    const timeStr = now.toLocaleTimeString(wcLocale(), opts);
    const tzStr = user.timezone ? user.timezone.split('/').pop().replace('_', ' ') : tr('localT');
    $('slideoutTime').textContent = `${timeStr} (${tzStr})`;
  } catch (e) {
    $('slideoutTime').textContent = now.toLocaleTimeString(wcLocale(), { hour: '2-digit', minute: '2-digit' });
  }

  $('userSlideout').classList.add('open');
}

$('closeSlideout').onclick = () => $('userSlideout').classList.remove('open');

// Info panel for the two built-in chats (WhatChat Updates and WhatChat AI), so tapping their
// header never shows the person from the chat you opened before.
function openBotProfile(kind) {
  const ai = kind === 'ai';
  $('slideoutName').textContent = ai ? 'WhatChat AI' : 'WhatChat Updates ✓';
  $('slideoutBio').textContent = ai
    ? 'Your friendly AI assistant. It remembers your chats, and the 🧹 button makes it forget everything.'
    : 'Official news from the WhatChat team. Replies are turned off here.';
  $('slideoutAva').replaceChildren(h('img', { src: 'icon-192.png', class: 'ava', alt: '', style: 'width:100px;height:100px' }));
  $('slideoutTime').textContent = ai ? 'AI assistant · powered by Google Gemini' : 'Official WhatChat account';
  $('userSlideout').classList.add('open');
}

/* ---------- Chat & Editing ---------- */
async function openRoom(id, jumpId) {
  if (!rooms[id]) return;
  active = id; unread[id] = 0; updatesOpen = false; setAiMode(false); $('composerArea').hidden = false; $('chatSearch').hidden = false; renderList();
  markRead(id);
  
  if (typingChannel) sb.removeChannel(typingChannel);
  $('typing').hidden = true;
  typingChannel = sb.channel('typing-' + id)
    .on('broadcast', { event: 'typing' }, payload => {
      if (payload.payload.user_id === me.id) return;
      $('typing').replaceChildren(tr('typing', { u: String(payload.payload.username || '').slice(0, 20) }), h('span', {}, '.'), h('span', {}, '.'), h('span', {}, '.'));
      $('typing').hidden = false;
      clearTimeout(typingTimer);
      typingTimer = setTimeout(() => { $('typing').hidden = true; }, 3000);
    }).subscribe();

  const r = rooms[id];
  $('title').textContent = roomTitle(r);
  $('sub').textContent = r.is_group ? tr('members', { n: r.members.length }) + r.members.map(m => '@' + m.username).join(', ') : tr('p11');
  
  if (!r.is_group) {
    const otherUser = other(r);
    $('chatAva').replaceChildren(avatarHtml(otherUser?.username, otherUser?.avatar_url, 32));
    $('chatHeaderProfile').onclick = () => openUserProfile(otherUser);
    $('box').placeholder = tr('msgTo', { u: otherUser?.username || 'user' });
  } else {
    $('chatAva').replaceChildren(); 
    $('chatHeaderProfile').onclick = null;
    $('box').placeholder = tr('msgGrp', { n: r.name });
  }

  $('placeholder').hidden = true; $('chat').hidden = false; $('app').classList.add('chat-open');
  $('msgs').replaceChildren(); msgs = []; locks = []; lastDayKey = '';
  let from = 0;
  for (;;) {
    const { data, error } = await sb.from('messages').select('*, reactions(user_id,emoji)').eq('room_id', id).order('created_at').range(from, from + 999);
    if (error) { toast(error.message); break; }
    msgs.push(...data);
    if (active !== id) return;
    if (data.length < 1000) break; from += 1000;
  }
  const { data: lk } = await sb.from('locked_messages').select('*').eq('room_id', id).order('created_at');
  if (active !== id) return;
  locks = lk || [];
  const stars = new Set();
  for (let f = 0; ; f += 1000) {
    const { data: st } = await sb.from('starred_messages').select('message_id').eq('room_id', id).range(f, f + 999);
    (st || []).forEach(x => stars.add(x.message_id));
    if (!st || st.length < 1000) break;
  }
  if (active !== id) return;
  starSet = stars;
  await prefetchMedia(msgs.filter(x => x.media_path).slice(-60));
  if (active !== id) return;
  renderMsgs(); if (!jumpId) $('box').focus({ preventScroll: true });
  cancelEdit();
  if (jumpId) jumpTo(jumpId);
}

function closeChat() { 
  active = null; updatesOpen = false; setAiMode(false); $('composerArea').hidden = false; $('chat').hidden = true; $('placeholder').hidden = false; $('app').classList.remove('chat-open'); renderList(); 
  $('userSlideout').classList.remove('open');
  if (typingChannel) { sb.removeChannel(typingChannel); typingChannel = null; }
  cancelEdit(); 
}
$('back').onclick = closeChat;

function renderMsgs() {
  const box = $('msgs'); box.replaceChildren(); lastDayKey = '';
  const items = [...msgs.map(m => ({ k: 'm', t: m.created_at, v: m })), ...locks.map(l => ({ k: 'l', t: l.created_at, v: l }))]
    .sort((a, b) => new Date(a.t) - new Date(b.t));
  items.forEach(i => { if (i.k === 'm') addMsg(i.v, lastDayKey); else addLock(i.v, lastDayKey); });
  box.scrollTop = box.scrollHeight;
  tickLocks();
}

function addMsg(m, day) {
  const box = $('msgs'), group = rooms[m.room_id]?.is_group, mine = m.sender_id === me.id;
  const k = dayKey(m.created_at);
  if (k !== day) box.append(h('div', { class: 'day' }, new Date(m.created_at).toLocaleDateString(wcLocale(), { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })));
  
  const contentHtml = m.content ? parseMarkdown(m.content) : '';
  
  const el = h('div', { class: 'msg ' + (mine ? 'mine' : 'theirs'), 'data-id': m.id },
    group && !mine ? h('div', { class: 'who' }, '@' + nameOf(m.room_id, m.sender_id, m.sender_username)) : null,
    m.audio_url ? h('audio', { src: m.audio_url, controls: true, style: 'max-width:100%; height:36px; margin-top:4px;' }) : null,
    m.media_path ? mediaEl(m) : null,
    m.content ? h('div', { class: 'txt', html: contentHtml }) : null,
    h('div', { class: 'meta' }, 
      m.edited_at ? h('span', { class: 'edited' }, tr('edited')) : null,
      fmt(m.created_at), mine ? tickEl(m) : null, 
      h('button', { class: 'rx star' + (starSet.has(m.id) ? ' on' : ''), 'aria-label': tr('starAria'), title: tr('starTip'), onclick: e => { e.stopPropagation(); toggleStar(m, e.currentTarget); } }, starSet.has(m.id) ? '⭐' : '☆'),
      h('button', { class: 'rx', 'aria-label': tr('reactAria'), onclick: (e) => { e.stopPropagation(); togglePicker(m, el, e.currentTarget); } }, '☺')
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
  lastDayKey = k;
  return k;
}

function drawReacts(m, el) {
  const c = el.querySelector('.chips'); c.replaceChildren();
  const by = {}; (m.reactions || []).forEach(r => (by[r.emoji] ||= []).push(r.user_id));
  Object.entries(by).forEach(([emo, us]) => c.append(h('button', { class: 'chip' + (us.includes(me.id) ? ' me' : ''), onclick: () => react(m, emo) }, `${emo} ${us.length}`)));
}

function closePickers() { document.querySelectorAll('.picker.pop').forEach(p => p.remove()); }
function togglePicker(m, el, btn) {
  const old = document.querySelector('.picker.pop');
  const same = old && old.dataset.for === m.id;
  closePickers();
  if (same) return;
  const pop = h('div', { class: 'picker pop', 'data-for': m.id },
    EMOJIS.map(emo => h('button', { type: 'button', onclick: e => { e.stopPropagation(); react(m, emo); pop.remove(); } }, emo)));
  document.body.append(pop);
  const r = btn.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
  const left = Math.min(Math.max(8, r.right - pw), window.innerWidth - pw - 8);
  let top = r.top - ph - 6;
  if (top < 8) top = Math.min(r.bottom + 6, window.innerHeight - ph - 8);
  pop.style.left = left + 'px'; pop.style.top = Math.max(8, top) + 'px';
}
$('msgs').addEventListener('scroll', closePickers, { passive: true });
window.addEventListener('resize', closePickers);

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
  $('menuEdit').hidden = !!m.media_path;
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
  if (!confirm(tr('delQ'))) return;
  
  const id = selectedMsg.id;
  msgs = msgs.filter(x => x.id !== id);
  document.querySelector(`[data-id="${id}"]`)?.remove();
  
  if (selectedMsg.media_path) sb.storage.from('chat-media').remove([selectedMsg.media_path]).catch(console.error);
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
  
  const picker = h('div', { class: 'picker', id: 'composerEmojiPicker', style: 'position:absolute; bottom:100%; left:.5rem; margin-bottom:.5rem; z-index:10;' },
    EMOJIS.map(emo => h('button', { type:'button', onclick: () => { $('box').value += emo; sync(); picker.remove(); } }, emo))
  );
  $('composerArea').style.position = 'relative';
  $('composerArea').append(picker);
};

/* ---------- Audio Recording ---------- */
$('recordBtn').onclick = async () => {
  if (me.is_guest) {
    toast(tr('claimVoice'));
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
      
      toast(tr('upVoice'));
      const path = `${me.id}/${Date.now()}.webm`;
      const { error: upErr } = await sb.storage.from('voice-notes').upload(path, blob);
      if (upErr) return toast(tr('upFail'));
      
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
    toast(tr('mic'));
  }
};

/* ---------- Composer Send/Edit ---------- */
const box = $('box');
const sync = () => { 
  $('send').disabled = !box.value.trim() && !editingMsg; 
  box.style.height = 'auto'; 
  // When the composer is hidden the browser reports a height of 0: keep the CSS height then, or the box ends up squashed
  const hgt = box.scrollHeight;
  box.style.height = hgt ? Math.min(hgt, 140) + 'px' : '';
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
  if (aiOpen) return sendAi(text);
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
        meta.insertBefore(h('span', { class: 'edited' }, tr('edited')), meta.firstChild);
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
      toast(tr('guestLim'));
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
    addMsg(m, lastDayKey); msgs.push(m);
    if (near) box.scrollTop = box.scrollHeight;
    
    if (m.sender_id !== me.id) { if (!document.hidden) markRead(active); else markDelivered(); }
    if (typingChannel && m.sender_id !== me.id) $('typing').hidden = true;
    
  } else if (m.sender_id !== me.id) {
    unread[m.room_id] = (unread[m.room_id] || 0) + 1;
    markDelivered();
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
            meta.insertBefore(h('span', { class: 'edited' }, tr('edited')), meta.firstChild);
          }
        }
      }
    })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, p => {
      msgs = msgs.filter(x => x.id !== p.old.id);
      document.querySelector(`[data-id="${p.old.id}"]`)?.remove();
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'reactions' }, p => refreshReacts((p.new?.message_id) || (p.old?.message_id)))
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'app_updates' }, p => {
      if (updatesList.some(x => x.id === p.new.id)) return;
      updatesList.push(p.new);
      if (updatesOpen) { renderUpdates(); markUpdatesRead(); }
      else notify('WhatChat Updates', stripMarkdown(p.new.body).replace(/\s+/g, ' ').slice(0, 140), null, 'upd-' + p.new.id);
      renderList();
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'room_members' }, p => {
      const r = rooms[p.new.room_id], mem = r && r.members.find(x => x.id === p.new.user_id);
      if (!mem) return;
      mem.last_read_at = p.new.last_read_at; mem.last_delivered_at = p.new.last_delivered_at;
      if (p.new.room_id === active) updateTicks();
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'locked_messages' }, p => onLockInsert(p.new))
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'locked_messages' }, p => {
      locks = locks.filter(x => x.id !== p.old.id);
      document.querySelector(`[data-lock="${p.old.id}"]`)?.remove();
    })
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
    (active ? markRead(active) : markDelivered()).then(() => loadRooms());
    loadUpdates();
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
  if (u === me.username) { err.textContent = tr('autoAdded'); return; }
  if (gMembers.includes(u)) { $('gUser').value = ''; return; }
  const { data } = await sb.from('profiles').select('username').eq('username', u).maybeSingle();
  if (!data) { err.textContent = tr('noUser', { u }); return; }
  gMembers.push(u); $('gUser').value = ''; drawChips();
}
$('gAdd').onclick = addMember;
$('gUser').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addMember(); } });
$('groupForm').onsubmit = async e => {
  e.preventDefault();
  if (!gMembers.length) { $('gErr').textContent = tr('addOne'); return; }
  const { data, error } = await sb.rpc('create_group', { gname: $('gName').value, usernames: gMembers });
  if (error) { $('gErr').textContent = error.message; return; }
  dlg.close(); await loadRooms(); openRoom(data);
};

/* ---------- Ticks: sent / delivered / seen ---------- */
// One tick = saved on the server only. Two grey ticks = reached their app. Two blue ticks = they opened the chat.
function markRead(id) { return Promise.resolve(sb.rpc('mark_read', { p_room: id })).catch(() => {}); }
function markDelivered() { return Promise.resolve(sb.rpc('mark_delivered')).catch(() => {}); }

function tickState(m) {
  const r = rooms[m.room_id];
  const others = r ? r.members.filter(x => x.id !== me.id) : [];
  if (!others.length) return 'sent';
  const t = new Date(m.created_at).getTime();
  const at = v => (v ? new Date(v).getTime() : 0);
  if (others.every(o => at(o.last_read_at) >= t)) return 'seen';
  if (others.every(o => Math.max(at(o.last_delivered_at), at(o.last_read_at)) >= t)) return 'delivered';
  return 'sent';
}
const TICK_TEXT = { sent: '✓', delivered: '✓✓', seen: '✓✓' };
const TICK_TIP = { get sent() { return tr('tSent'); }, get delivered() { return tr('tDel'); }, get seen() { return tr('tSeen'); } };
function paintTick(el, m) { const s = tickState(m); el.className = 'tick ' + s; el.textContent = TICK_TEXT[s]; el.title = TICK_TIP[s]; }
function tickEl(m) { const el = h('span', {}); paintTick(el, m); return el; }
function updateTicks() {
  msgs.forEach(m => {
    if (m.sender_id !== me.id) return;
    const el = document.querySelector(`[data-id="${m.id}"] .tick`);
    if (el) paintTick(el, m);
  });
}

/* ---------- Time-locked messages (WhatChat Holdings) ---------- */
const pad2 = n => String(n).padStart(2, '0');
const toLocalInput = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
function fmtLeft(ms) {
  let s = Math.max(0, Math.ceil(ms / 1000));
  const d = Math.floor(s / 86400); s %= 86400;
  const hh = Math.floor(s / 3600); s %= 3600;
  return (d ? d + 'd ' : '') + pad2(hh) + ':' + pad2(Math.floor(s / 60)) + ':' + pad2(s % 60);
}

function addLock(l, day) {
  const box = $('msgs'), mine = l.sender_id === me.id, group = rooms[l.room_id]?.is_group;
  const k = dayKey(l.created_at);
  if (k !== day) box.append(h('div', { class: 'day' }, new Date(l.created_at).toLocaleDateString(wcLocale(), { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })));
  box.append(h('div', { class: 'msg lockmsg ' + (mine ? 'mine' : 'theirs'), 'data-lock': l.id },
    group && !mine ? h('div', { class: 'who' }, '@' + nameOf(l.room_id, l.sender_id, l.sender_username)) : null,
    h('div', { class: 'lockhead' }, '🔒 WHATCHAT HOLDINGS'),
    h('div', { class: 'locktitle' }, l.title),
    l.bio ? h('div', { class: 'lockbio' }, l.bio) : null,
    h('div', { class: 'lockwhen' }, tr('opens', { d: fmt(l.unlock_at) }) + (mine ? tr('onlyYou') : '')),
    h('div', { class: 'lockbody', hidden: true }),
    h('div', { class: 'lockclock' }),
    h('div', { class: 'meta' }, fmt(l.created_at))
  ));
  lastDayKey = k;
  return k;
}

function renderLockBody(l) {
  const el = document.querySelector(`[data-lock="${l.id}"]`); if (!el) return;
  const body = el.querySelector('.lockbody');
  const open = new Date(l.unlock_at).getTime() <= Date.now();
  if (l._content != null && (open || l.sender_id === me.id)) { body.innerHTML = parseMarkdown(l._content); body.hidden = false; }
  else { body.textContent = ''; body.hidden = true; }
}

async function loadLockContent(l) {
  l._busy = true;
  const { data } = await sb.from('locked_secrets').select('content').eq('message_id', l.id).maybeSingle();
  l._busy = false;
  if (data) { l._content = data.content; renderLockBody(l); }
}

function tickLocks() {
  const cards = document.querySelectorAll('.lockmsg'); if (!cards.length || !me) return;
  const now = Date.now();
  cards.forEach(el => {
    const l = locks.find(x => x.id === el.dataset.lock); if (!l) return;
    const left = new Date(l.unlock_at).getTime() - now, open = left <= 0, mine = l.sender_id === me.id;
    el.querySelector('.lockclock').textContent = open ? tr('unlockedL') : '⏳ ' + fmtLeft(left);
    el.classList.toggle('open', open);
    if (l._wasOpen !== open) {
      if (l._wasOpen === false && open) toast(tr('unlockedT', { t: l.title }));
      l._wasOpen = open; renderLockBody(l);
    }
    // Ask the server for the text once it is allowed (retry if our clock is a little ahead of the server's)
    if ((open || mine) && l._content == null && !l._busy && now - (l._try || 0) > 2000 && (l._n || 0) < 30) {
      l._try = now; l._n = (l._n || 0) + 1; loadLockContent(l);
    }
  });
}
setInterval(tickLocks, 1000);

function onLockInsert(l) {
  const ex = locks.find(x => x.id === l.id);
  if (ex) { if (l._content != null) { ex._content = l._content; renderLockBody(ex); } return; }
  if (!rooms[l.room_id]) loadRooms();
  if (l.sender_id !== me.id) {
    markDelivered();
    const focused = !document.hidden && document.hasFocus();
    if (!(l.room_id === active && focused)) notify('@' + nameOf(l.room_id, l.sender_id, l.sender_username), '🔒 ' + l.title, l.room_id, 'room-' + l.room_id);
  }
  if (l.room_id !== active) return;
  locks.push(l);
  const box = $('msgs'), near = box.scrollHeight - box.scrollTop - box.clientHeight < 120 || l.sender_id === me.id;
  addLock(l, lastDayKey);
  if (near) box.scrollTop = box.scrollHeight;
  tickLocks();
}

$('lockBtn').onclick = () => {
  if (!active) return;
  if (me.is_guest) { toast(tr('claimLock')); return $('claimDlg').showModal(); }
  $('lkTitle').value = ''; $('lkBio').value = ''; $('lkMsg').value = ''; $('lkErr').textContent = '';
  const t = new Date(Date.now() + 3600e3); t.setSeconds(0, 0);
  $('lkTime').value = toLocalInput(t);
  $('lkTime').min = toLocalInput(new Date(Date.now() + 60e3));
  $('lockDlg').showModal();
};
$('lkCancel').onclick = () => $('lockDlg').close();
$('lockForm').onsubmit = async e => {
  e.preventDefault();
  const room = active, err = $('lkErr'); err.textContent = '';
  const title = $('lkTitle').value.trim(), bio = $('lkBio').value.trim(), content = $('lkMsg').value.trim(), when = new Date($('lkTime').value);
  if (!title || !content) return err.textContent = tr('needTM');
  if (isNaN(when) || when.getTime() < Date.now() + 30000) return err.textContent = tr('future');
  const go = $('lkSend'); go.disabled = true;
  const { data, error } = await sb.rpc('send_locked_message', { p_room: room, p_title: title, p_bio: bio, p_content: content, p_unlock_at: when.toISOString() });
  go.disabled = false;
  if (error) return err.textContent = error.message;
  $('lockDlg').close();
  data._content = content;
  onLockInsert(data);
};

/* ---------- WhatChat Updates (official notice board, read-only) ---------- */
// Not a normal room: the server alone writes to app_updates, so nobody can message it.
const UPD_NAME = 'WhatChat Updates';
function updUnread() {
  if (!me) return 0;
  const since = new Date(updReadAt || me.created_at || 0).getTime();
  return updatesList.filter(u => new Date(u.created_at).getTime() > since).length;
}
async function loadUpdates() {
  if (!me) return;
  const [a, b] = await Promise.all([
    sb.from('app_updates').select('id,body,created_at').order('created_at', { ascending: false }).limit(200),
    sb.from('update_reads').select('last_read_at').eq('user_id', me.id).maybeSingle()
  ]);
  if (a.error) return; // the SQL has not been installed yet
  updatesList = (a.data || []).reverse();
  if (b.data && (!updReadAt || new Date(b.data.last_read_at) > new Date(updReadAt))) updReadAt = b.data.last_read_at;
  if (updatesOpen) { renderUpdates(); markUpdatesRead(); }
  renderList();
}
function markUpdatesRead() {
  const newest = updatesList.reduce((x, u) => Math.max(x, new Date(u.created_at).getTime()), 0);
  updReadAt = new Date(Math.max(Date.now(), newest)).toISOString();
  Promise.resolve(sb.rpc('mark_updates_read')).catch(() => {});
}
function updatesItem() {
  const last = updatesList[updatesList.length - 1], n = updUnread();
  return h('button', { class: 'item upditem' + (updatesOpen ? ' on' : ''), onclick: openUpdates },
    h('img', { src: 'icon-192.png', class: 'ava', alt: '', style: 'width:42px;height:42px' }),
    h('span', { class: 't' },
      h('b', {}, UPD_NAME + ' ', h('span', { class: 'official', title: 'Official WhatChat account' }, '✓')),
      h('small', {}, last ? stripMarkdown(last.body).replace(/\s+/g, ' ') : 'News from the WhatChat team')),
    n ? h('span', { class: 'dot' }, String(n)) : null);
}
function renderUpdates() {
  const box = $('msgs'); box.replaceChildren(); let day = '';
  if (!updatesList.length) box.append(h('div', { class: 'empty' }, 'No news yet. We will say hello here when something new arrives.'));
  updatesList.forEach(u => {
    const k = dayKey(u.created_at);
    if (k !== day) { day = k; box.append(h('div', { class: 'day' }, new Date(u.created_at).toLocaleDateString(wcLocale(), { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }))); }
    box.append(h('div', { class: 'msg theirs updmsg' },
      h('div', { class: 'who' }, UPD_NAME + ' ✓'),
      h('div', { class: 'txt', html: parseMarkdown(u.body) }),
      h('div', { class: 'meta' }, fmt(u.created_at))));
  });
  box.scrollTop = box.scrollHeight;
}
function openUpdates() {
  if (typingChannel) { sb.removeChannel(typingChannel); typingChannel = null; }
  active = null; updatesOpen = true; setAiMode(false); cancelEdit();
  $('userSlideout').classList.remove('open');
  $('chatHeaderProfile').onclick = () => openBotProfile('updates');
  $('title').textContent = UPD_NAME;
  $('sub').textContent = 'Official news from WhatChat · replies are turned off';
  $('chatAva').replaceChildren(h('img', { src: 'icon-192.png', class: 'ava', alt: '', style: 'width:36px;height:36px' }));
  $('typing').hidden = true; $('composerArea').hidden = true; $('chatSearch').hidden = true;
  $('placeholder').hidden = true; $('chat').hidden = false; $('app').classList.add('chat-open');
  renderUpdates(); markUpdatesRead(); renderList();
}

/* ---------- Jump to a message ---------- */
function jumpTo(mid) {
  const el = document.querySelector(`[data-id="${mid}"]`);
  if (!el) return toast(tr('msgGone'));
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 2400);
}
function goToMessage(roomId, mid) {
  if ($('searchDlg').open) $('searchDlg').close();
  if ($('starDlg').open) $('starDlg').close();
  if (!rooms[roomId]) return toast(tr('leftChat'));
  if (active === roomId && !updatesOpen) jumpTo(mid); else openRoom(roomId, mid);
}

/* ---------- Smart search: words + chat + person + dates, across all chats ---------- */
const roomsSorted = () => Object.values(rooms).sort((a, b) => roomTitle(a).localeCompare(roomTitle(b)));
function hl(t, q) {
  const idx = q ? t.toLowerCase().indexOf(q.toLowerCase()) : -1;
  const start = idx > 60 ? idx - 50 : 0, end = start + 180;
  const pre = start > 0 ? '…' : '', suf = end < t.length ? '…' : '';
  if (idx < 0) return [pre + t.slice(start, end) + suf];
  return [pre + t.slice(start, idx), h('mark', {}, t.slice(idx, idx + q.length)), t.slice(idx + q.length, end) + suf];
}
function openSearch(roomId) {
  const people = new Map();
  roomsSorted().forEach(r => r.members.forEach(m => { if (m.id !== me.id) people.set(m.id, m.username); }));
  $('sqRoom').replaceChildren(h('option', { value: '' }, tr('allChats')), ...roomsSorted().map(r => h('option', { value: r.id }, roomTitle(r))));
  $('sqFrom').replaceChildren(h('option', { value: '' }, tr('anyone')), h('option', { value: me.id }, tr('me')),
    ...[...people].sort((a, b) => a[1].localeCompare(b[1])).map(([id, u]) => h('option', { value: id }, '@' + u)));
  $('sqRoom').value = roomId || '';
  $('sqErr').textContent = ''; $('sqRes').replaceChildren(); $('sqMore').hidden = true; $('sqCount').textContent = '';
  $('searchDlg').showModal(); $('sqText').focus();
}
async function runSearch(more) {
  const text = $('sqText').value.trim(), room = $('sqRoom').value, from = $('sqFrom').value, since = $('sqSince').value, until = $('sqUntil').value;
  const err = $('sqErr'); err.textContent = '';
  if (!text && !from && !since && !until) return err.textContent = tr('needQ');
  if (since && until && since > until) return err.textContent = tr('sinceBad');
  const ids = room ? [room] : Object.keys(rooms);
  if (!ids.length) return err.textContent = tr('noChatsS');
  if (!more) { sqOffset = 0; $('sqRes').replaceChildren(); }
  const tok = ++sqToken;
  let q = sb.from('messages').select('id,room_id,sender_id,sender_username,content,audio_url,media_type,created_at').in('room_id', ids);
  if (from) q = q.eq('sender_id', from);
  if (since) q = q.gte('created_at', new Date(since + 'T00:00:00').toISOString());
  if (until) q = q.lte('created_at', new Date(until + 'T23:59:59.999').toISOString());
  if (text) q = q.ilike('content', '%' + text.replace(/[\\%_]/g, '\\$&') + '%');
  const { data, error } = await q.order('created_at', { ascending: false }).range(sqOffset, sqOffset + 49);
  if (tok !== sqToken) return;
  if (error) return err.textContent = 'Search failed: ' + error.message;
  const res = $('sqRes');
  (data || []).forEach(m => {
    const r = rooms[m.room_id];
    res.append(h('button', { type: 'button', class: 'sres', onclick: () => goToMessage(m.room_id, m.id) },
      h('div', { class: 'sres-top' }, (r ? roomTitle(r) : 'Chat') + ' · @' + nameOf(m.room_id, m.sender_id, m.sender_username) + ' · ' + fmt(m.created_at)),
      h('div', { class: 'sres-txt' }, m.content ? hl(m.content, text) : mediaLabel(m))));
  });
  sqOffset += (data || []).length;
  $('sqMore').hidden = !data || data.length < 50;
  $('sqCount').textContent = sqOffset ? tr(data.length === 50 ? 'soFar' : 'found', { n: sqOffset }) : tr('none');
}
$('openSearch').onclick = () => openSearch('');
$('chatSearch').onclick = () => openSearch(active);
$('sqClose').onclick = () => $('searchDlg').close();
$('sqClear').onclick = () => { $('sqText').value = ''; $('sqSince').value = ''; $('sqUntil').value = ''; $('sqFrom').value = ''; $('sqRoom').value = ''; $('sqRes').replaceChildren(); $('sqCount').textContent = ''; $('sqMore').hidden = true; $('sqErr').textContent = ''; };
$('sqMore').onclick = () => runSearch(true);
$('searchForm').onsubmit = e => { e.preventDefault(); runSearch(false); };

/* ---------- Starred messages: private bookmarks across all chats ---------- */
function paintStar(btn, on) { btn.textContent = on ? '⭐' : '☆'; btn.classList.toggle('on', on); }
async function toggleStar(m, btn) {
  const on = !starSet.has(m.id);
  if (on) starSet.add(m.id); else starSet.delete(m.id);
  paintStar(btn, on);
  const { error } = on
    ? await sb.from('starred_messages').insert({ user_id: me.id, message_id: m.id, room_id: m.room_id })
    : await sb.from('starred_messages').delete().match({ user_id: me.id, message_id: m.id });
  if (error && error.code !== '23505') {
    if (on) starSet.delete(m.id); else starSet.add(m.id);
    paintStar(btn, !on); toast('Could not change the star: ' + error.message); return;
  }
  if (on) toast(tr('starOk'));
}
async function loadStarred() {
  $('stList').replaceChildren(h('p', { class: 'empty' }, tr('loading')));
  const rows = [];
  for (let f = 0; ; f += 500) {
    const { data, error } = await sb.from('starred_messages')
      .select('message_id,room_id,created_at,messages(id,content,audio_url,media_type,sender_id,sender_username,created_at)')
      .eq('user_id', me.id).order('created_at', { ascending: false }).range(f, f + 499);
    if (error) { toast('Could not load stars: ' + error.message); break; }
    rows.push(...(data || []));
    if (!data || data.length < 500) break;
  }
  starRows = rows.filter(r => r.messages);
  drawStarred();
}
function drawStarred() {
  const txt = $('stFilter').value.trim().toLowerCase(), room = $('stRoom').value, list = $('stList');
  const rows = starRows.filter(r => (!room || r.room_id === room) && (!txt || (r.messages.content || '').toLowerCase().includes(txt)));
  list.replaceChildren();
  $('stCount').textContent = starRows.length ? tr('starsN', { a: rows.length, b: starRows.length }) : '';
  if (!rows.length) { list.append(h('p', { class: 'empty' }, starRows.length ? tr('nomatch') : tr('noStars'))); return; }
  rows.forEach(r => {
    const m = r.messages, rm = rooms[r.room_id];
    list.append(h('div', { class: 'sres' },
      h('div', { class: 'sres-top' }, (rm ? roomTitle(rm) : 'Chat') + ' · @' + nameOf(r.room_id, m.sender_id, m.sender_username) + ' · ' + fmt(m.created_at)),
      h('div', { class: 'sres-txt' }, m.content ? stripMarkdown(m.content) : mediaLabel(m)),
      h('div', { class: 'row end', style: 'margin-top:.4rem' },
        h('button', { type: 'button', class: 'ghost', onclick: () => unstar(r) }, tr('rmStar')),
        h('button', { type: 'button', class: 'primary', onclick: () => goToMessage(r.room_id, m.id) }, tr('goMsg')))));
  });
}
async function unstar(row) {
  const { error } = await sb.from('starred_messages').delete().match({ user_id: me.id, message_id: row.message_id });
  if (error) return toast('Could not remove the star: ' + error.message);
  starRows = starRows.filter(r => r !== row); starSet.delete(row.message_id);
  const b = document.querySelector(`[data-id="${row.message_id}"] .star`); if (b) paintStar(b, false);
  drawStarred();
}
$('openStarred').onclick = async () => {
  $('stFilter').value = '';
  $('stRoom').replaceChildren(h('option', { value: '' }, tr('allChats')), ...roomsSorted().map(r => h('option', { value: r.id }, roomTitle(r))));
  $('starDlg').showModal(); await loadStarred();
};
$('stClose').onclick = () => $('starDlg').close();
$('stFilter').oninput = drawStarred; $('stRoom').onchange = drawStarred;

/* ---------- WhatChat AI (Google Gemini, through a Supabase Edge Function) ---------- */
// The Gemini key is never in this file: the "ai-chat" function holds it as a secret.
const AI_NAME = 'WhatChat AI', AI_MAX = 2000;
// The Supabase function's URL name. Yours was deployed as "smart-responder" (Supabase keeps the original URL name even if the display name is changed).
const AI_FUNCTION = 'smart-responder';

function setAiMode(on) {
  aiOpen = on;
  $('lockBtn').hidden = on; $('recordBtn').hidden = on; $('picBtn').hidden = on; $('vidBtn').hidden = on; $('aiClear').hidden = !on;
  if (on) $('chatSearch').hidden = true;
  box.placeholder = on ? 'Ask WhatChat AI anything' : tr('wMsg');
}

function aiItem() {
  return h('button', { class: 'item upditem' + (aiOpen ? ' on' : ''), onclick: openAi },
    h('img', { src: 'icon-192.png', class: 'ava', alt: '', style: 'width:42px;height:42px' }),
    h('span', { class: 't' },
      h('b', {}, AI_NAME + ' ', h('span', { class: 'aibadge' }, 'AI')),
      h('small', {}, 'Ask me anything · I remember our chats')));
}

function aiBubble(m) {
  const mine = m.role === 'user';
  return h('div', { class: 'msg aimsg ' + (mine ? 'mine' : 'theirs') },
    mine ? null : h('div', { class: 'who' }, AI_NAME),
    h('div', { class: 'txt', html: parseMarkdown(m.content) }),
    h('div', { class: 'meta' }, fmt(m.created_at)));
}

function renderAi(mode) {
  const list = $('msgs'), prevH = list.scrollHeight;
  list.replaceChildren(h('div', { class: 'ainote' },
    'Hey! I am WhatChat AI 💚 I am an AI, so I can make mistakes. Your messages here are sent to Google Gemini to write my replies, so please do not share passwords or private secrets. I keep notes of our chats so I can remember you. Tap 🧹 at the top any time and I will forget everything.'));
  if (aiMore) list.append(h('button', { class: 'ghost aimore', type: 'button', onclick: () => loadAi(true) }, 'Show earlier messages'));
  let day = '';
  aiMsgs.forEach(m => {
    const k = dayKey(m.created_at);
    if (k !== day) { day = k; list.append(h('div', { class: 'day' }, new Date(m.created_at).toLocaleDateString(wcLocale(), { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }))); }
    list.append(aiBubble(m));
  });
  if (!aiMsgs.length) list.append(h('div', { class: 'empty' }, 'Say hello to start. I will remember what we talk about. 👋'));
  list.scrollTop = mode === 'keep' ? list.scrollHeight - prevH : list.scrollHeight;
}

async function loadAi(older) {
  let q = sb.from('ai_messages').select('id,role,content,created_at').order('created_at', { ascending: false }).limit(60);
  if (older && aiMsgs.length) q = q.lt('created_at', aiMsgs[0].created_at);
  const { data, error } = await q;
  if (!aiOpen) return;
  if (error) { $('msgs').replaceChildren(h('div', { class: 'empty' }, 'WhatChat AI is not switched on yet.')); return; }
  const page = (data || []).slice().reverse();
  aiMore = (data || []).length === 60;
  aiMsgs = older ? [...page, ...aiMsgs] : page;
  renderAi(older ? 'keep' : 'bottom');
}

async function openAi() {
  if (me.is_guest) { toast('Claim your username to chat with WhatChat AI.'); return $('claimDlg').showModal(); }
  if (typingChannel) { sb.removeChannel(typingChannel); typingChannel = null; }
  active = null; updatesOpen = false; cancelEdit(); setAiMode(true);
  $('userSlideout').classList.remove('open');
  $('chatHeaderProfile').onclick = () => openBotProfile('ai');
  $('title').textContent = AI_NAME;
  $('sub').textContent = 'AI assistant · remembers your chats';
  $('chatAva').replaceChildren(h('img', { src: 'icon-192.png', class: 'ava', alt: '', style: 'width:36px;height:36px' }));
  $('typing').hidden = true; $('composerArea').hidden = false;
  $('placeholder').hidden = true; $('chat').hidden = false; $('app').classList.add('chat-open');
  sync();
  renderList();
  $('msgs').replaceChildren(h('div', { class: 'empty' }, 'Loading…'));
  await loadAi(false);
}

async function aiErrorText(error) {
  const st = error && error.context && error.context.status;
  try {
    if (st === 404) return 'WhatChat AI is not switched on yet (function not found).';
    if (error.context && typeof error.context.json === 'function') {
      const j = await error.context.json();
      if (j && (j.message || j.msg)) return j.message || j.msg;
    }
  } catch { /* fall through */ }
  return 'Could not reach WhatChat AI (' + (st || (error && error.name) || 'error') + '). Please try again.';
}

async function sendAi(text) {
  if (!text) return;
  if (aiBusy) return toast('One moment, I am still answering.');
  if (text.length > AI_MAX) return toast('Please keep it under ' + AI_MAX + ' characters.');
  aiBusy = true; box.value = ''; sync();
  const mine = { id: '', role: 'user', content: text, created_at: new Date().toISOString() };
  aiMsgs.push(mine); renderAi();
  $('typing').replaceChildren('WhatChat AI is thinking', h('span', {}, '.'), h('span', {}, '.'), h('span', {}, '.'));
  $('typing').hidden = false;
  const { data, error } = await sb.functions.invoke(AI_FUNCTION, { body: { text } });
  $('typing').hidden = true; aiBusy = false;
  if (!aiOpen) return; // you left the chat; the reply is saved and will be there next time
  if (error || !data || !data.reply) {
    aiMsgs = aiMsgs.filter(x => x !== mine); renderAi();
    box.value = text; sync();
    toast((error && await aiErrorText(error)) || (data && data.message) || 'WhatChat AI could not answer right now. Please try again.');
    return;
  }
  mine.id = data.user.id; mine.created_at = data.user.created_at;
  aiMsgs.push({ id: data.model.id, role: 'model', content: data.reply, created_at: data.model.created_at });
  renderAi();
}

$('aiClear').onclick = async () => {
  if (!confirm('Make WhatChat AI forget all your messages and notes? This cannot be undone.')) return;
  const { error } = await sb.rpc('clear_ai_memory');
  if (error) return toast('Could not clear: ' + error.message);
  aiMsgs = []; aiMore = false; renderAi();
  toast('Done. WhatChat AI has forgotten your chats.');
};

/* ---------- Pictures and videos ---------- */
// Files live in the private "chat-media" bucket, in a folder named after the chat. Only people in that chat can open them.
const MEDIA_EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };
const MEDIA_MAX = 25 * 1024 * 1024;
const mediaCache = new Map(); // path -> { url, exp }
let mediaBusy = false;

function mediaLabel(m) {
  return m.media_type === 'video' ? '🎥 ' + tr('video') : m.media_type === 'image' ? '📷 ' + tr('photo') : tr('voice');
}
async function mediaUrl(path) {
  const hit = mediaCache.get(path);
  if (hit && hit.exp > Date.now() + 60e3) return hit.url;
  const { data, error } = await sb.storage.from('chat-media').createSignedUrl(path, 3600);
  if (error || !data) return null;
  mediaCache.set(path, { url: data.signedUrl, exp: Date.now() + 3600e3 });
  return data.signedUrl;
}
async function prefetchMedia(list) { // one request for many files, so a chat with lots of pictures opens fast
  const paths = [...new Set(list.map(m => m.media_path))].filter(p => { const c = mediaCache.get(p); return !c || c.exp < Date.now() + 60e3; });
  for (let i = 0; i < paths.length; i += 100) {
    const { data } = await sb.storage.from('chat-media').createSignedUrls(paths.slice(i, i + 100), 3600);
    (data || []).forEach(x => { if (x && x.signedUrl && !x.error) mediaCache.set(x.path, { url: x.signedUrl, exp: Date.now() + 3600e3 }); });
  }
}
function keepBottom() { const b = $('msgs'); if (b.scrollHeight - b.scrollTop - b.clientHeight < 400) b.scrollTop = b.scrollHeight; }
function mediaEl(m) {
  const video = m.media_type === 'video';
  const wrap = h('div', { class: 'media' });
  const el = video ? h('video', { class: 'mvid', controls: true, preload: 'metadata', playsinline: true })
                   : h('img', { class: 'mimg', alt: tr('photo'), loading: 'lazy' });
  el.addEventListener(video ? 'loadedmetadata' : 'load', keepBottom);
  wrap.append(el);
  mediaUrl(m.media_path).then(u => {
    if (!u) { wrap.classList.add('broken'); wrap.replaceChildren('⚠️'); return; }
    if (video) el.src = u + '#t=0.1';
    else { el.src = u; el.onclick = e => { e.stopPropagation(); openMedia(u); }; }
  });
  return wrap;
}
function openMedia(url) { $('mediaBox').replaceChildren(h('img', { src: url, alt: '' })); $('mediaDlg').showModal(); }
$('mediaClose').onclick = () => { $('mediaDlg').close(); $('mediaBox').replaceChildren(); };
$('mediaDlg').addEventListener('click', e => { if (e.target === $('mediaDlg')) $('mediaClose').click(); });

// Shrinks big pictures before sending (faster for everyone and saves data). GIFs are kept as they are so they still move.
async function shrinkImage(file) {
  if (file.type === 'image/gif') return { blob: file, type: file.type };
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const sc = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * sc)); c.height = Math.max(1, Math.round(bmp.height * sc));
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    if (bmp.close) bmp.close();
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.82));
    if (blob && blob.size < file.size) return { blob, type: 'image/jpeg' };
  } catch { /* use the original file */ }
  return { blob: file, type: file.type };
}

async function sendMedia(file, kind) {
  if (!active || !file || mediaBusy) return;
  if (me.is_guest) { toast(tr('claimMedia')); return $('claimDlg').showModal(); }
  if (!file.type.startsWith(kind + '/') || !MEDIA_EXT[file.type]) return toast(tr('badFile'));
  if (file.size > MEDIA_MAX) return toast(tr('vidBig'));
  const room = active, caption = editingMsg ? '' : box.value.trim();
  mediaBusy = true; $('picBtn').disabled = $('vidBtn').disabled = true; toast(tr('upMedia'));
  let path = null;
  try {
    let blob = file, type = file.type;
    if (kind === 'image') ({ blob, type } = await shrinkImage(file));
    const id = (self.crypto && crypto.randomUUID) ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2);
    path = room + '/' + id + '.' + MEDIA_EXT[type];
    const up = await sb.storage.from('chat-media').upload(path, blob, { contentType: type, cacheControl: '3600' });
    if (up.error) throw up.error;
    const { data, error } = await sb.from('messages').insert({
      room_id: room, sender_id: me.id, sender_username: me.username, content: caption || null, media_path: path, media_type: kind
    }).select().single();
    if (error) throw error;
    if (caption) { box.value = ''; sync(); }
    if (active === room) pushMsg({ ...data, reactions: [] });
  } catch (e) {
    console.error(e);
    if (path) sb.storage.from('chat-media').remove([path]).catch(() => {});
    const why = String((e && (e.message || e.error)) || '').slice(0, 90); // the real reason, so a missing setup step is easy to spot
    toast(why.includes('Guest message limit') ? tr('guestLim') : tr('mediaFail') + (why ? ' (' + why + ')' : ''));
  } finally { mediaBusy = false; $('picBtn').disabled = $('vidBtn').disabled = false; }
}
$('picBtn').onclick = () => { if (active) $('picInput').click(); };
$('vidBtn').onclick = () => { if (active) $('vidInput').click(); };
$('picInput').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) sendMedia(f, 'image'); };
$('vidInput').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) sendMedia(f, 'video'); };

/* ---------- Language ---------- */
// Words in people's messages, WhatChat Updates and WhatChat AI are left exactly as written (English).
window.wcAfterApply = () => { $('authGo').textContent = signup ? tr('mkAcct') : tr('logIn'); };
function openLang() {
  const cur = wcLang();
  $('langList').replaceChildren(...WC_LANGS.map(l => h('button', {
    type: 'button', class: 'langopt' + (l.code === cur ? ' on' : ''), lang: l.code, onclick: () => chooseLang(l.code)
  }, l.name + (l.code === cur ? ' ✓' : ''))));
  $('langDlg').showModal();
}
function chooseLang(code) {
  wcSetLang(code);
  $('langDlg').close();
  if (!me) return; // login screen: the page is already updated
  renderList(); renderReqs();
  if (updatesOpen) renderUpdates();
  else if (aiOpen) { renderAi(); setAiMode(true); }
  else if (active) openRoom(active);
}
$('langBtn').onclick = openLang;
$('langBtnAuth').onclick = openLang;
$('langClose').onclick = () => $('langDlg').close();

/* ---------- Start ---------- */
wcApply();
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
  if (PLACEHOLDER) { $('auth').hidden = false; $('authErr').textContent = 'Paste your Supabase keys in app.js'; ensureDownloadAppVisibleOnAuth(); return; }
  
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