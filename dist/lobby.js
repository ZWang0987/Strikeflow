'use strict';
// ── MULTIPLAYER   /   Invitations, room setup and live input ──
// The room exchanges lineups and inputs. Host simulation is in match.js. Rendering remote frames
// is in duel.js. Keep private host codes out of public messages.
// Manual WebRTC signaling for the offline build. A one-use id binds replies
// to invites. Both fingerprints must be compared on a separate trusted channel.
const INVITE_LIFE = 600000;
function sessionPrint(sdp) {
  const fp = sdp.match(/^a=fingerprint:sha-256 ((?:[a-fA-F0-9]{2}:){31}[a-fA-F0-9]{2})\r?$/gm);
  checkWire(fp?.length === 1);
  return fp[0].trim().toUpperCase();
}
function encodeInvite(s, description) {
  const { type, sdp } = description;
  const code =
    'SF18-' + btoa(JSON.stringify({ v: 18, type, sdp, internet: !!s.internet, id: s.id, until: s.until }));
  checkWire(code.length < 16384);
  return code;
}
function decodeInvite(code, expected, s) {
  checkWire(typeof code === 'string' && code.length < 16384 && code.startsWith('SF18-'));
  const p = JSON.parse(atob(code.slice('SF18-'.length)));
  checkWire(p.v === 18 && p.type === expected && typeof p.id === 'string' && /^[0-9a-f]{32}$/.test(p.id));
  checkWire(
    Number.isSafeInteger(p.until) && p.until > Date.now() && p.until <= Date.now() + INVITE_LIFE + 60000
  );
  if (s) checkWire(p.id === s.id && p.until === s.until);
  const d = p.sdp;
  checkWire(
    typeof d === 'string' &&
      d.startsWith('v=0') &&
      (d.match(/^m=/gm) || []).length === 1 &&
      /^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel\r?$/m.test(d)
  );
  checkWire(!/[\0]|[\r](?!\n)/.test(d) && !/^a=(?:crypto|rtpmap|identity):/m.test(d));
  sessionPrint(d);
  return { id: p.id, until: p.until, sdp: d, type: expected, internet: p.internet === true };
}
function randomId() {
  return [...crypto.getRandomValues(new Uint8Array(16))].map((n) => n.toString(16).padStart(2, '0')).join('');
}
async function shortDigest(raw) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  return [...new Uint8Array(digest).slice(0, 6)]
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()
    .match(/.{4}/g)
    .join(' ');
}
// Two windows on the same browser profile use a private BroadcastChannel.
// Both random codes are required. Neither code is sent over the channel.
function localInvite(code, expected, s) {
  const [prefix, raw, id, answer, ...extra] = code.split('-');
  const until = parseInt(raw, 36);
  checkWire(
    prefix === 'TAB18' &&
      Number.isSafeInteger(until) &&
      /^[a-z0-9]{6,11}$/.test(raw) &&
      until > Date.now() &&
      until <= Date.now() + INVITE_LIFE + 1000 &&
      /^[a-f0-9]{32}$/.test(id) &&
      !extra.length
  );
  checkWire(
    expected === 'offer'
      ? answer === undefined
      : s && s.id === id && until === s.until && typeof answer === 'string' && /^[a-f0-9]{32}$/.test(answer)
  );
  return { id, until, answer };
}
// ── Screen templates ──
// Edit button labels and guidance here. Style the room in lobby.css. Preserve element ids and
// render untrusted names as text.
function createDuel() {
  let room = null;
  const body = $('#netBody');
  function status(msg) {
    $('#netStatus').textContent = msg;
  }
  // Page templates are static. All external values go through text or form controls.
  function page(step, title, html) {
    $('#netStep').textContent = step;
    $('#netTitle').textContent = title;
    body.innerHTML = html;
    status('');
  }
  function close() {
    const s = room;
    room = null;
    $('#peerWait').hidden = true;
    body.replaceChildren();
    if (!s) return;
    s.peerDraft?.close();
    if (s.draft) closePlayerDetails();
    clearInterval(s.watch);
    s.dc?.close();
    s.pc?.close();
  }
  function fail(s, msg) {
    if (s !== room) return;
    close();
    if (scene === 'end') return;
    game = null;
    selectScene('duel');
    open();
    status(msg);
  }
  function difficulty(select,value) {
    for (let i=0;i<LEVELS.length;i++) select.add(new Option(LEVELS[i].name,i));
    select.value=String(value);
  }
  function open() {
    close();
    page(
      'Private match  /  02 players',
      'Multiplayer',
      '<p>Use the same v44 build on both devices. Both teams share the AI difficulty. Blue shares a roster after checking the security code with Red.</p>' +
        '<label>Connection<select id="route"><option value="wifi">Same Wi-Fi · direct</option><option value="relay">Internet relay · different networks</option><option value="direct">Internet direct · STUN / optional TURN</option><option value="local">Two windows · same browser</option></select></label>' +
        '<div id="routeHelp" class="netFine"></div>' +
        '<details id="draftLobbyGuide" class="draftDetails" hidden><summary>How to draft · Rules and example</summary><div id="draftInstructions"></div></details>' +
        '<details id="turnSettings" hidden><summary>Optional TURN relay for this device</summary><p class="netFine">Use temporary credentials from your own provider. Only your browser uses these credentials.</p><label>Secure TURN URL<input autocomplete="off" id="turnURL" type="text" placeholder="turns:relay.example.com:443?transport=tcp"></label><label>Username<input autocomplete="off" id="turnUser" type="text"></label><label>Temporary password<input type="password" autocomplete="off" id="turnPass"></label></details>' +
        '<div class="netGrid"><div class="netCard"><h3>Host · Blue</h3>' +
        '<label>Game mode<select id="netMode"><option value="classic">Classic</option><option value="draft">Draft · 11v11</option></select></label>' +
        '<div id="draftOptions" hidden><label>Budget per team<select id="draftBudget"><option value="100">$100</option><option value="200">$200</option></select></label>' +
        '<label>Maximum squad size<select id="draftCap"><option>11</option><option>12</option><option>13</option><option>14</option><option>15</option></select></label>' +
        '<p id="draftCount" aria-live="polite"></p></div><label id="sizeLabel">Team size<select id="netSize"><option value="1">1v1</option><option value="3">3v3</option><option value="5">5v5</option><option value="11">11v11</option></select></label><label>Match length<select id="hostMinutes"></select></label><label>AI difficulty<select id="hostLevel"></select></label><label id="hostKey" hidden>Private host key<input id="relayKey" type="password" autocomplete="off" placeholder="HOST18 | …"></label><button class="netBtn main" id="hostGame">Create invite</button></div>' +
        '<div class="netCard"><h3>Guest · Red</h3><label>Invite code<textarea id="offerIn" spellcheck="false" maxlength="16383" placeholder="Paste the invite"></textarea></label><button class="netBtn" id="joinGame">Join with code</button></div></div>' +
        '<p class="netFine">Exchange codes only with a trusted friend. Direct play may reveal IP addresses. Host approval shares all saved players.</p>'
    );
    $('#netSize').value = size;
    setDurationOptions($('#hostMinutes'), minutes);
    difficulty($('#hostLevel'), level);
    const route = $('#route'), mode = $('#netMode');
    mode.value = 'classic';
    $('#draftCap').value = '15';
    $('#draftBudget').value = '100';
    function previewDraft() {
      const draft = mode.value === 'draft';
      $('#draftOptions').hidden = !draft;
      $('#draftLobbyGuide').hidden = !draft;
      $('#relayKey').placeholder = draft ? 'HOST18 or HOSTLOCAL33' : 'HOST18 | …';
      $('#sizeLabel').hidden = draft;
      $('#hostGame').disabled = false;
      if (draft) {
        // Keep Classic independent of the auction UI. Build the guide only
        // once so editing the price or squad limit preserves the scroll position.
        const guide = $('#draftInstructions');
        if (!guide.firstChild) guide.innerHTML = draftGuide();
        const count = roster.publicRoster().length, need = 2 * Number($('#draftCap').value);
        $('#hostGame').disabled = count < need;
        $('#draftCount').textContent = count + ' / ' + need + ' saved · ' +
          (count < need ? 'Add ' + (need-count) + ' more to host. Import a roster in My players.' :
            need === 22 ? 'Starting eleven only.' : 'Extra slots cost $' + Number($('#draftBudget').value)/20 + ' each.');
      }
      route.onchange();
    }
    mode.onchange = $('#draftCap').onchange = $('#draftBudget').onchange = previewDraft;
    route.onchange = () => {
      const drafting = mode.value === 'draft';
      const draftHint = route.value === 'relay'
        ? 'Draft uses the v44 helper. Use Host-Draft-Local.cmd only for two windows with a local server.'
        : 'Both players verify the auction. Exchange invite and reply codes. No Python helper is needed.';
      const details = {
        wifi: 'No server needed. For different Wi-Fi networks, use Internet relay.',
        relay:
          'Host only · Run Host-Internet.cmd from the ZIP (Python 3.10+ and cloudflared). Paste the private HOST18 key below. Send only the game invite. Guests paste NET18 for Classic or NET33 for Draft. Both connect through a temporary Cloudflare tunnel.',
        direct:
          'Both players choose this option. Google STUN sees your IP address. If direct play is blocked, use Internet relay or enter your own TURN credentials.',
        local: 'Open this same game address in two windows of one browser profile. Keep both visible.',
      }[route.value];
      $('#routeHelp').textContent = drafting ? details+' '+draftHint : details;
      $('#hostKey').hidden = route.value !== 'relay';
      $('#turnSettings').hidden = route.value !== 'direct';
    };
    route.onchange();
    $('#offerIn').oninput = (e) => {
      const raw = e.target.value.trim();
      if (/^(NET18|NET33|NETLOCAL33)\|/.test(raw)) route.value = 'relay';
      else if (raw.startsWith('TAB18-')) route.value = 'local';
      else if (raw.startsWith('SF18-')) {
        try {
          route.value = decodeInvite(raw, 'offer').internet ? 'direct' : 'wifi';
        } catch {}
      }
      route.onchange();
    };
    $('#hostGame').onclick = () => connect(true);
    $('#joinGame').onclick = () => connect(false);
  }
  // ── Message transport ──
  // Keep connection state checks and limits together. Send reliable actions separately from
  // replaceable frame updates.
  function send(s, m) {
    if (room !== s) return false;
    if (s.dc?.readyState !== 'open' || s.dc.bufferedAmount > 524288) {
      fail(s, 'Connection lost. Create a new invite.');
      return false;
    }
    try {
      s.dc.send(JSON.stringify(m));
      return true;
    } catch {
      fail(s, 'Could not send match data. Create a new invite.');
      return false;
    }
  }
  function attach(s, dc) {
    if (
      room !== s ||
      s.dc ||
      dc.label !== 'strikeflow18' ||
      !dc.ordered ||
      dc.maxRetransmits != null ||
      dc.maxPacketLifeTime != null
    ) {
      dc.close();
      return;
    }
    s.dc = dc;
    if (s.draft && s.relay) dc.ondraft = message => {
      if (room !== s) return;
      try {
        s.seen = performance.now();
        receiveDraft(s, message);
      } catch {
        fail(s, 'Draft interrupted. Create a fresh room with the v44 helper.');
      }
    };
    dc.onclose = () => fail(s, 'Your opponent disconnected. Create an invite to play again.');
    dc.onerror = () =>
      fail(
        s,
        s.draft ? 'Draft connection interrupted. Create a new room.' : s.relay
          ? 'Relay failed. Keep the helper running and use a fresh key and invite.'
          : 'Connection interrupted. Check both networks and create a new invite.'
      );
    dc.onopen = () => verify(s);
    if (dc.readyState === 'open') queueMicrotask(() => verify(s));
    dc.onmessage = (e) => {
      if (room !== s) return;
      try {
        const now = performance.now();
        if (now - s.start > 1000) {
          s.start = now;
          s.count = 0;
        }
        checkWire(++s.count < 180 && typeof e.data === 'string' && e.data.length <= (s.host ? 1024 : 24000));
        const m = JSON.parse(e.data);
        s.seen = now;
        if (m.t === 'ping') return;
        if (m.t === 'auction') {
          checkWire(s.phase === 'draft' && s.peerDraft && !s.drafted);
          s.peerDraft.receive(m.data);
        } else if (s.peerDraft && s.phase === 'draft') {
          // A last draw may still be verifying when the lineup message arrives.
          s.peerDraft.after(() => handle(s,m,now));
        } else handle(s,m,now);
      } catch {
        fail(s, 'Unexpected match data. The connection was closed.');
      }
    };
  }
  async function localCode(s) {
    const pc = s.pc;
    await pc.setLocalDescription(s.host ? await pc.createOffer() : await pc.createAnswer());
    if (pc.iceGatheringState !== 'complete')
      await new Promise((resolve) => {
        const timeout = setTimeout(resolve, s.internet ? 8500 : 4200);
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === 'complete') {
            clearTimeout(timeout);
            resolve();
          }
        };
      });
    if (room !== s) return;
    const { type, sdp } = pc.localDescription;
    if (!sdp.includes('a=candidate:')) throw new Error('No route');
    if (s.internet && !/ typ (?:srflx|relay)\b/.test(sdp)) s.directWarning = true;
    s[type] = sdp;
    return encodeInvite(s, pc.localDescription);
  }
  async function connect(host) {
    const route = $('#route').value,
      local = route === 'local',
      internet = route === 'direct',
      relay = route === 'relay';
    if (
      !window.crypto?.subtle ||
      (local ? !window.BroadcastChannel : relay ? !window.WebSocket : !window.RTCPeerConnection)
    )
      return status('Open the extracted HTML file in a current desktop browser, or use HTTPS.');
    const drafting = host && $('#netMode').value === 'draft';
    const budget = Number($('#draftBudget').value), cap = Number($('#draftCap').value);
    if (drafting) {
      const missing = 2*cap - roster.publicRoster().length;
      if (![100,200].includes(budget) || !Number.isInteger(cap) || cap<11 || cap>15)
        return status('Choose a draft budget and a squad size from 11 to 15.');
      if (missing > 0) return status('Add ' + missing + ' more players to your roster to host.');
    }
    let invite, ticket;
    const iceServers = internet ? [{ urls: 'stun:stun.l.google.com:19302' }] : [];
    if (internet && $('#turnURL').value.trim()) {
      const urls = $('#turnURL').value.trim(),
        username = $('#turnUser').value.trim(),
        credential = $('#turnPass').value;
      if (
        !/^turns:[A-Za-z0-9.-]+(?::[0-9]{1,5})?(?:\?transport=tcp)?$/.test(urls) ||
        !username ||
        !credential
      )
        return status('Enter a turns: address with a username and temporary password.');
      iceServers.push({ urls, username, credential });
    }
    if (relay) {
      try {
        ticket = relayTicket($(host ? '#relayKey' : '#offerIn').value, host, drafting);
      } catch {
        return status(
          host
            ? 'Paste the private host key from the v44 relay window. For HOSTLOCAL33, select Draft.'
            : 'Paste the guest invite from the game. Never use the private host key.'
        );
      }
    } else if (!host) {
      try {
        invite = (local ? localInvite : decodeInvite)($('#offerIn').value.trim(), 'offer');
        if (!local && invite.internet !== internet)
          return status('Choose the same connection type as your host.');
      } catch {
        return status('Invalid or expired invite. Paste the complete code from your host.');
      }
    }
    const s = (room = {
      host,
      local,
      internet,
      relay,
      minutes: Number($('#hostMinutes').value),
      level: Number($('#hostLevel').value),
      revision: 0,
      draft: drafting || !!ticket?.draft, budget, cap,
      size: drafting ? 11 : Number($('#netSize').value),
      phase: 'codes',
      start: 0,
      count: 0,
      seen: 0,
      pool: [],
      seq: 0,
      id: invite?.id || randomId(),
      until: invite?.until || Date.now() + INVITE_LIFE,
    });
    page(
      '01 / Connect',
      'Preparing room',
      relay ? '<p>Opening the private relay…</p>' : '<p>Looking for a direct route…</p>'
    );
    try {
      const pc = (s.pc = local || relay ? null : new RTCPeerConnection({ iceServers }));
      if (pc)
        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'failed')
            fail(
              s,
              'No direct connection. Start a room using Internet relay, or add TURN credentials on Internet direct.'
            );
        };
      s.watch = setInterval(() => {
        if (s !== room) return;
        if (['codes', 'verify'].includes(s.phase) && Date.now() > s.until)
          return fail(s, 'Invite expired. Create a fresh code.');
        if (s.dc?.readyState === 'open') {
          if (s.seen && performance.now() - s.seen > 30000)
            return fail(s, 'Your opponent stopped responding.');
          send(s, { t: 'ping' });
        }
      }, 3000);
      if (relay) {
        attach(
          s,
          internetChannel(ticket, s, (code) => {
            if (s !== room) return;
            if (!host) return status('Connected. Verifying host…');
            page(
              '01 / Internet relay',
              'Invite a friend',
              '<p>Keep the relay window open. Send only this guest invite. Red can paste it into Multiplayer without generating a reply.</p>' +
                '<label>Your invite code<textarea readonly id="netOut" spellcheck="false"></textarea></label>' +
                '<div class="netActions"><button id="copyNet" class="netBtn main">Copy code</button><span>Waiting for Red · Single use</span></div>'
            );
            showCode(s, code);
          })
        );
        return;
      }
      let code;
      if (local) {
        code = 'TAB18-' + s.until.toString(36) + '-' + s.id;
        if (!host) {
          s.answer = randomId();
          code += '-' + s.answer;
          pairWindows(s);
        }
      } else {
        if (host) attach(s, pc.createDataChannel('strikeflow18', { ordered: true }));
        else {
          s.offer = invite.sdp;
          pc.ondatachannel = (e) => attach(s, e.channel);
          await pc.setRemoteDescription({ type: 'offer', sdp: s.offer });
        }
        code = await localCode(s);
      }
      if (s !== room || s.phase !== 'codes') return;
      page(
        '01 / Connect',
        local ? 'Local windows' : host ? 'Invite a friend' : 'Send your reply',
        '<p>' +
          (local
            ? host
              ? 'Open the same game in a second window of this browser. Paste this invite in Multiplayer and return the reply here.'
              : 'Paste your reply in the host window. Keep both windows visible side by side.'
            : host
              ? 'Send the complete invite code to your friend. They choose Multiplayer, paste it and send you a reply.'
              : 'Send the entire reply code back to the host. Keep this window open while they connect.') +
          '</p>' +
          '<label>' +
          (host ? 'Your invite code' : 'Your reply code') +
          '<textarea readonly id="netOut" spellcheck="false"></textarea></label>' +
          '<div class="netActions"><button id="copyNet" class="netBtn">Copy code</button><span>One use · Expires ' +
          new Date(s.until).toLocaleTimeString() +
          '</span></div>' +
          (host
            ? '<br><label>Reply code<textarea maxlength="16383" id="answerIn" spellcheck="false" placeholder="Paste the guest’s reply"></textarea></label><div class="netActions"><button id="netConnect" class="netBtn main">Connect</button></div>'
            : '')
      );
      showCode(s, code);
      if (s.directWarning)
        status('Only local routes were found. If the connection fails, switch to Internet relay.');
      if (host)
        $('#netConnect').onclick = async () => {
          let reply;
          try {
            reply = (local ? localInvite : decodeInvite)($('#answerIn').value.trim(), 'answer', s);
          } catch {
            return status('This reply doesn’t match the current invite. Check the code and its expiration.');
          }
          $('#netConnect').disabled = true;
          status('Connecting…');
          if (local) {
            s.answer = reply.answer;
            pairWindows(s);
            return;
          }
          s.answer = reply.sdp;
          try {
            await pc.setRemoteDescription({ type: 'answer', sdp: s.answer });
          } catch {
            fail(s, 'The browser rejected the reply. Create a new invite.');
          }
        };
    } catch (error) {
      if (relay) return fail(s, 'The relay could not open. Check the host key and internet access.');
      fail(
        s,
        error.message === 'No route'
          ? 'No direct route found. Try Internet relay for separate networks, or Two windows for local play.'
          : 'WebRTC failed (' + error.name + '). Try the extracted file in Chrome or Edge.'
      );
    }
  }
  function showCode(s, code) {
    $('#netOut').value = code;
    $('#copyNet').onclick = async () => {
      $('#netOut').select();
      try {
        await navigator.clipboard.writeText(code);
        if (room === s && s.phase === 'codes') status('Code copied. Share it privately.');
      } catch {
        if (room === s && s.phase === 'codes') status('Code selected. Press Ctrl+C or ⌘C to copy.');
      }
    };
  }
  // ── Same-browser pairing ──
  // Test two windows separately from internet relay play. The two paths use different
  // transports.
  function pairWindows(s) {
    const ch = new BroadcastChannel('strikeflow18-' + s.id + '-' + s.answer);
    const dc = {
      label: 'strikeflow18',
      ordered: true,
      bufferedAmount: 0,
      readyState: 'connecting',
      send(data) {
        ch.postMessage(data);
      },
      close() {
        dc.readyState = 'closed';
        ch.postMessage('exit');
        ch.close();
      },
    };
    attach(s, dc);
    ch.onmessage = (e) => {
      if (room !== s) return;
      if (e.data === 'exit') return dc.onclose();
      if (dc.readyState === 'connecting') {
        if (e.data !== (s.host ? 'joined' : 'open')) return;
        dc.readyState = 'open';
        if (!s.host) dc.send('joined');
        dc.onopen();
      } else dc.onmessage(e);
    };
    if (s.host) dc.send('open');
  }
  async function verify(s) {
    if (s !== room || s.phase !== 'codes') return;
    s.phase = 'verify';
    s.seen = performance.now();
    try {
      const fingerprint =
        s.proof ||
        (await shortDigest(
          s.local ? s.id + '|' + s.answer : [s.id, sessionPrint(s.offer), sessionPrint(s.answer)].join('|')
        ));
      if (s !== room || s.phase !== 'verify') return;
      page(
        '02 / Security check',
        'Verify opponent',
        '<p>Compare these three groups with your friend by voice or a separate trusted channel. If any group differs, close this room.</p><div class="netCode" id="netPrint"></div>' +
          (s.host
            ? '<label class="netSwitch"><input type="checkbox" id="verified">I confirmed that both screens match</label><button id="share" disabled class="netBtn main">Approve &amp; share roster</button><p class="netFine">All saved player names, numbers, appearances, attributes, moves and traits will be sent to the guest. They cannot edit your saved players.</p>'
            : '<p>Waiting for host approval. The host’s roster stays in this game session.</p>')
      );
      $('#netPrint').textContent = fingerprint;
      if (!s.host) return;
      $('#verified').onchange = () => ($('#share').disabled = !$('#verified').checked);
      $('#share').onclick = () => {
        if (room !== s || s.phase !== 'verify' || !$('#verified').checked) return;
        if (Date.now() > s.until) return fail(s, 'Expired invite. Create a new one.');
        try {
          s.pool = roomRoster(roster.publicRoster());
        } catch {
          return status('Please check your roster for invalid names or duplicate numbers.');
        }
        if (s.draft && s.pool.length < 2*s.cap)
          return status('Add ' + (2*s.cap-s.pool.length) + ' more players to host this draft.');
        if (!send(s, { t: 'size', size: s.size, count: s.pool.length, minutes: s.minutes, level: s.level,
          ...(s.draft ? {draft:true, budget:s.budget, cap:s.cap} : {}) })) return;
        for (let i = 0; i < s.pool.length; i += 8)
          if (!send(s, { t: 'pool', list: s.pool.slice(i, i + 8) })) return;
        if (send(s, { t: 'pick' })) startSelection(s);
      };
    } catch {
      fail(s, 'Could not verify this connection. Start again.');
    }
  }

  // Relay games use the helper's separate server channel. Direct games
  // validate actions independently and only publish locally computed results.
  function draftSend(s, m) {
    if (room !== s) return false;
    try {
      if (s.peerDraft) s.peerDraft.submit(m);
      else s.dc.draft(m);
      return true;
    } catch {
      fail(s, 'Draft connection lost. Start a new room.');
      return false;
    }
  }
  function startSelection(s) {
    if (!s.draft) return choose(s);
    s.phase = 'draft';
    page('03 / Draft', 'Checking teams', '<p>Waiting for both roster checks…</p>');
    if (!s.relay) {
      s.peerDraft = peerDraft(s, packet => send(s,packet),
        state => { if (room === s) receiveDraft(s,state); },
        () => fail(s,'Draft verification failed. Check both builds and create a new room.'));
      return;
    }
    // Compare both normalized rosters without sending profile records to the server.
    const bytes = new TextEncoder().encode(JSON.stringify(s.pool));
    crypto.subtle.digest('SHA-256',bytes).then(hash => {
      if (room !== s || s.phase !== 'draft') return;
      const rosterHash = Array.from(new Uint8Array(hash), n=>n.toString(16).padStart(2,'0')).join('');
      draftSend(s, {op:s.host ? 'setup' : 'join', budget:s.budget, cap:s.cap,
        ids:s.pool.map(p=>p.num), rosterHash});
    }).catch(() => fail(s,'Could not verify the shared roster. Create a new room.'));
  }
  function receiveDraft(s, m) {
    if (m.op === 'ready' || m.op === 'start') {
      checkWire(s.drafted && s.draftState.stage === 'done');
      if (m.op === 'start' && s.host) {
        checkWire(s.phase === 'starting' && m.revision === s.revision &&
          m.minutes === s.minutes && m.level === s.level);
        return launch(s, m.blue, m.red);
      }
      return handle(s, {...m, t:m.op}, s.seen, true);
    }
    checkWire(s.phase === 'draft' && m.op === 'state' && m.rev === (s.draftState?.rev ?? -1)+1);
    if (m.stage === 'short') return fail(s, 'Draft pool exhausted before both lineups filled. Start a new room.');
    verifyDraftState(s,m);
    s.draftState = m;
    if (m.stage === 'done') s.drafted = m.teams.map(ids => s.pool.filter(p => ids.includes(p.num)));
    showDraft(s, page, status, message => draftSend(s,message), () => {
      if (room === s && s.phase === 'draft' && s.drafted) choose(s);
    });
  }
  function checkedTeam(s, pick, side) {
    const team = readTeam(pick, s.size, s.draft ? s.drafted[side] : s.pool);
    if (s.draft) checkWire(team.squad.every(Boolean));
    return team;
  }

  // ── Team selection ──
  // The host supplies the roster. Check formation, role highlighting and Ready status after
  // either player edits the lineup.
  function choose(s) {
    s.phase = 'pick';
    const n = s.size, pool = s.draft ? s.drafted[Number(!s.host)] : s.pool;
    page(
      (s.draft ? '04 / ' : '03 / ') + n + 'v' + n + (n === 11 ? '' : '  ·  AI keepers') + '  ·  ' + pool.length + (s.draft ? ' drafted players' : ' saved players'),
      s.host ? 'Blue team' : 'Red team',
      '<div class="netGrid netOptions"><label>Match length<select id="gameMinutes"></select></label>' +
        '<label>AI difficulty · both teams<select id="gameLevel"></select></label>' +
        (n === 11 ? '<label>Formation<select id="netShape"></select></label>' : '') +
        (n > 1 ? '<label>Mentality<select id="netPlan"></select></label>' : '') +
        '</div>' +
        (n > 1 ? '<div id="netPlanHint" aria-live="polite"></div>' : '') +
        (s.draft ? '<details class="draftDetails"><summary>Draft recap · '+pool.length+' players on your squad</summary><div id="draftRecap"></div></details>' : '') +
        '<div id="netPicks"></div><div class="netActions"><span id="netHint">' +
        (s.host ? 'Waiting for Red to confirm' : s.draft ? 'Check your starters and click Ready' : 'Average players have 50 in every stat') +
        '</span><button id="netReady" class="netBtn main">' +
        (s.host ? 'Kick off' : 'Ready') +
        '</button></div>'
    );
    if (s.draft) draftHistory(s,$('#draftRecap'));
    const duration = $('#gameMinutes');
    setDurationOptions(duration, s.minutes);
    const bots = $('#gameLevel');
    difficulty(bots,s.level);
    duration.onchange = bots.onchange = event => {
      const changesTime = event.target === duration;
      const change = changesTime ? {minutes:Number(duration.value)} : {level:Number(bots.value)};
      if (s.host) changeOptions(s,change);
      else {
        duration.disabled = bots.disabled = $('#netReady').disabled = true;
        send(s,{t:'suggest',...change});
      }
    };
    const pick = (s.pick = { numbers: Array(n).fill(null), shape: n === 11 ? '4-3-3' : null, plan: 'balanced' });
    if (s.draft) pick.numbers = bestFitNumbers(squadSlots(n,pick.shape),pool);
    function showPlan() {
      const shape = pick.shape ? TACTICS[pick.shape].desc + '  ' : '';
      $('#netPlanHint').textContent = shape + PLANS[pick.plan].hint;
    }
    if (n > 1) {
      const plan = $('#netPlan');
      fillPlans(plan, pick.plan);
      plan.onchange = () => {
        pick.plan = plan.value;
        showPlan();
      };
      showPlan();
    }
    squadBrowser($('#netPicks'), {
      pool, drafted:s.draft, slots: squadSlots(n, pick.shape), numbers: pick.numbers, red: !s.host,
      shape: pick.shape, formationSelect: n === 11 ? $('#netShape') : null,
      canEdit: () => room === s && s.phase === 'pick',
      assign(numbers, index, shape) {
        pick.numbers = numbers;
        pick.shape = shape;
        if (n > 1) showPlan();
      }
    });
    $('#netReady').disabled = s.host && !s.red;
    if (s.red) $('#netHint').textContent = 'Red is ready · ' + s.minutes + ' min · ' + LEVELS[s.level].name;
    $('#netReady').onclick = () => {
      if (s !== room || $('#netReady').disabled) return;
      // A guest may reopen their team until kickoff. Wait for the host's
      // revision before enabling edits, so a simultaneous start stays valid.
      if (!s.host && s.phase === 'ready') {
        $('#netReady').disabled = true;
        send(s,{t:'reopen',revision:s.revision});
        return;
      }
      if (s.phase !== 'pick') return;
      if (s.draft && pick.numbers.some(n => n == null)) return status('Fill all eleven positions from your squad.');
      unlock();
      if (!s.host) {
        s.phase = 'ready';
        const data = {pick, revision:s.revision, minutes:s.minutes, level:s.level};
        if (!(s.draft && s.relay ? draftSend(s,{op:'ready',...data}) : send(s,{t:'ready',...data}))) return;
        s.frozen = $$('#netBody button,#netBody select,#netBody input')
          .filter(el => el !== $('#netReady') && !el.disabled);
        for (const el of s.frozen) el.disabled = true;
        $('#netReady').textContent = 'Edit lineup';
        $('#netHint').textContent = 'Ready · Waiting for Blue to kick off';
      } else if (s.red) {
        if (s.draft && s.relay) {
          s.phase = 'starting';
          $('#netReady').disabled = duration.disabled = bots.disabled = true;
          return draftSend(s, {op:'start', blue:pick, red:s.red, revision:s.revision, minutes:s.minutes, level:s.level});
        }
        if (send(s, { t: 'start', blue: pick, red: s.red, revision: s.revision, minutes: s.minutes, level: s.level }))
          launch(s, pick, s.red);
      }
    };
  }
  // Both clients must confirm the same settings revision before kickoff.
  // A guest proposes one field, so simultaneous edits to different fields survive.
  // ── Shared match options ──
  // The host confirms revisions. Time and difficulty changes must invalidate stale Ready
  // confirmations.
  function changeOptions(s, changes) {
    const minutes = Object.hasOwn(changes,'minutes') ? changes.minutes : s.minutes;
    const level = Object.hasOwn(changes,'level') ? changes.level : s.level;
    checkWire(DURATIONS.includes(minutes) && [0,1,2].includes(level));
    s.minutes=minutes;
    s.level=level;
    s.red=null;
    s.revision++;
    $('#gameMinutes').value=minutes;
    $('#gameLevel').value=level;
    $('#netHint').textContent=minutes+' min · '+LEVELS[level].name+' · Waiting for Red';
    $('#netReady').disabled=true;
    send(s,{t:'time',revision:s.revision,minutes,level});
  }
  function launch(s, a, b) {
    const blue = checkedTeam(s,a,0), red = checkedTeam(s,b,1);
    game = new Match(
      false,
      input,
      renderer,
      sound,
      s.size,
      s.level,
      'free',
      blue.squad,
      blue.shape,
      red,
      s.minutes,
      blue.plan
    );
    if (s.host) addOpponent(game);
    else {
      game.me = game.field[1][0];
      game.previewPassLocally = true;
      game.previewShotLocally = true;
    }
    s.phase = 'play';
    s.paused = false;
    s.peerPaused = false;
    s.next = 0;
    body.replaceChildren();
    selectScene('game');
    renderer.start(game);
    renderer.draw(game, 0);
    if (s.host && !s.local) captureMouse();
  }
  function resetInput() {
    input.held.clear();
    game?.clearInput();
    if (game?.red) {
      game.red.keys.held.clear();
      game.red.clearInput();
    }
  }
  // This state machine accepts only the packet types needed at each screen.
  // ── Room state transitions ──
  // Handle messages only in their expected phase. Do not carry a previous match selection into a
  // new room.
  function handle(s, m, now, authority = false) {
    if (s.draft && (m.t === 'ready' || m.t === 'start')) {
      checkWire(s.drafted && (!s.relay || authority));
    }
    if (s.phase === 'starting' && s.host && m.t === 'reopen') return;
    if (s.draft && s.phase === 'draft' && s.drafted &&
        ((s.host && ['suggest','ready'].includes(m.t)) || (!s.host && m.t === 'time'))) choose(s);
    if (s.phase === 'play') {
      if (s.host && m.t === 'reopen' && m.revision === s.revision) return;
      if (m.t === 'pause') {
        checkWire(typeof m.value === 'boolean');
        s.peerPaused = m.value;
        $('#peerWait').hidden = !m.value;
        resetInput();
        return;
      }
      if (s.host) {
        if (m.t === 'clear') {
          game.red.keys.held.clear();
          game.red.clearInput();
          return;
        }
        checkWire(m.t === 'input');
        if (!s.paused && !s.peerPaused && !game.done) guestInput(game, m, now);
      } else {
        checkWire(m.t === 'frame');
        presentFrame(game, m);
        if (game.done && scene !== 'end') selectScene('end');
      }
      return;
    }
    if (s.host) {
      if (s.phase === 'pick' && m.t === 'suggest') return changeOptions(s, m);
      if (s.phase === 'pick' && m.t === 'reopen') {
        if (Number.isSafeInteger(m.revision) && m.revision < s.revision) return;
        checkWire(!!s.red && m.revision === s.revision);
        return changeOptions(s, {});
      }
      if (m.t === 'ready' && Number.isSafeInteger(m.revision) && m.revision < s.revision) return;
      checkWire(
        s.phase === 'pick' &&
          m.t === 'ready' &&
          !s.red &&
          m.minutes === s.minutes && m.level === s.level &&
          m.revision === s.revision
      );
      const choice = checkedTeam(s,m.pick,1);
      s.red = { numbers: m.pick.numbers, shape: choice.shape, plan: choice.plan };
      $('#netHint').textContent = 'Red is ready · ' + s.minutes + ' min · ' + LEVELS[s.level].name;
      $('#netReady').disabled = false;
    } else if (m.t === 'time' && ['pick', 'ready'].includes(s.phase)) {
      checkWire(m.revision === s.revision + 1 && DURATIONS.includes(m.minutes) && [0,1,2].includes(m.level));
      s.phase = 'pick';
      s.revision = m.revision;
      s.minutes = m.minutes;
      s.level = m.level;
      $('#gameMinutes').value = s.minutes;
      $('#gameLevel').value = s.level;
      for (const el of s.frozen || []) el.disabled = false;
      s.frozen = null;
      $('#gameMinutes').disabled = $('#gameLevel').disabled = $('#netReady').disabled = false;
      $('#netReady').textContent = 'Ready';
      $('#netHint').textContent = 'Confirm · ' + s.minutes + ' min · ' + LEVELS[s.level].name;
    } else if (s.phase === 'verify') {
      checkWire(Date.now() <= s.until + 2000);
      checkWire(
        m.t === 'size' &&
          [1, 3, 5, 11].includes(m.size) &&
          DURATIONS.includes(m.minutes) && [0,1,2].includes(m.level) &&
          Number.isInteger(m.count) &&
          m.count >= 0 &&
          m.count <= 99
      );
      if (s.relay) checkWire(!!m.draft === !!s.draft);
      else s.draft = m.draft === true;
      if (s.draft) {
        checkWire(m.size === 11 && [100,200].includes(m.budget) && Number.isInteger(m.cap) &&
          m.cap >= 11 && m.cap <= 15 && m.count >= 2*m.cap);
        s.budget = m.budget;
        s.cap = m.cap;
      }
      s.phase = 'pool';
      s.size = m.size;
      s.minutes = m.minutes;
      s.level = m.level;
      s.expected = m.count;
    } else if (s.phase === 'pool') {
      if (m.t === 'pool') {
        checkWire(
          Array.isArray(m.list) &&
            m.list.length > 0 &&
            m.list.length <= 8 &&
            s.pool.length + m.list.length <= s.expected
        );
        s.pool = roomRoster(s.pool.concat(m.list));
      } else {
        checkWire(m.t === 'pick' && s.pool.length === s.expected);
        startSelection(s);
      }
    } else {
      checkWire(
        s.phase === 'ready' &&
          m.t === 'start' &&
          m.revision === s.revision &&
          m.minutes === s.minutes && m.level === s.level &&
          m.red.shape === s.pick.shape && m.red.plan === s.pick.plan &&
          JSON.stringify(m.red.numbers) === JSON.stringify(s.pick.numbers)
      );
      launch(s, m.blue, m.red);
    }
  }
  function change(mode) {
    const s = room;
    if (s?.phase !== 'play' || mode === 'end') return;
    const paused = mode !== 'game';
    if (paused !== s.paused) {
      s.paused = paused;
      resetInput();
      send(s, { t: 'pause', value: paused });
    }
  }
  // ── Guest controls ──
  // Set-piece requests include the current restart id. Test rapid changes followed by an
  // immediate shot.
  function chooseTaker(slot) {
    const s = room;
    if (s?.phase !== 'play' || s.host || s.paused || s.peerPaused || !game.canChooseTaker()) return;
    send(s,{t:'input',key:'taker',down:true,slot,pieceId:game.setPiece.id,...renderer.aim()});
  }
  function edge(key, down, stamp = performance.now()) {
    const s = room;
    if (s?.phase !== 'play' || s.host || s.paused || s.peerPaused) return;
    if (key === null || DUEL_KEYS.includes(key)) {
      const m = { t: 'input', key, down, ...renderer.aim() };
      // The local preview responds on the mouse event itself. The host applies
      // the final bounded intent and computes the actual kick once on release.
      if (key === 'pass' || (key === 'shoot' && game.setPiece?.kind === 'throw')) {
        if (down && game.control && !game.me.stun) {
          game.press(key,stamp);
          if (game.passLock) m.receiver=game.passLock.q.id;
        } else if (!down) {
          const l=game.passLock;
          if (l) m.lead=[l.from.id,l.q.id,l.x,l.z,l.height];
          game.clearInput();
        }
      }
      // Draw the guest's meter from the local clock, not a series of delayed
      // network frames. The host still measures the two input edges and
      // adjudicates the release. Never accept a client-supplied bonus.
      if (key === 'shoot' && game.setPiece?.kind !== 'throw') {
        if (down) {
          game.clearInput();
          game.press(key, stamp);
          game.localShotStart = stamp;
        } else if (game.charge >= 0) game.clearInput();
      }
      if (key === 'swap' && down) {
        m.target = game.switchId;
        m.from = game.me.id;
      }
      send(s, m);
    }
  }
  // ── Live update ──
  // Frame frequency trades bandwidth for smoothness. Keep discrete press and release events even
  // when frames are skipped.
  function update(now, dt) {
    const s = room;
    if (s?.phase !== 'play' || s.paused || s.peerPaused) return;
    if (!s.host) {
      advanceGuest(game, dt);
      if (game.charge >= 0) {
        game.charge = Math.max(0, (now - game.localShotStart) / 1000);
        if (!game.charged && game.charge >= game.shooting.early) {
          game.charged = true;
          game.audio('ready');
        }
      }
      if (game.passHeld>=0) game.passHeld=Math.max(0,(now-game.passStart)/1000);
    }
    // Avoid queueing stale poses, but never drop input edges or full time.
    if (!game.done && (now + 0.35 < s.next || s.dc.bufferedAmount > 16384)) return;
    const spacing = s.relay ? 40 : 1000 / 30;
    s.next = Math.max(now + spacing * 0.5, s.next + spacing);
    if (s.next < now + spacing * 0.51) s.next = now + spacing;
    if (s.host) send(s, snapshot(game, ++s.seq));
    else {
      const aim = renderer.aim();
      if (aim.yaw !== s.lastYaw || aim.lift !== s.lastLift) {
        edge(null, false);
        s.lastYaw = aim.yaw;
        s.lastLift = aim.lift;
      }
    }
  }
  function releaseAll() {
    const s = room;
    if (s?.phase !== 'play') return;
    input.held.clear();
    game.clearInput();
    if (!s.host) send(s, { t: 'clear' });
  }
  window.addEventListener('pagehide', close);
  return {
    open,
    close,
    change,
    chooseTaker,
    edge,
    update,
    releaseAll,
    get local() {
      return !!room?.local;
    },
    get playing() {
      return room?.phase === 'play';
    },
    get guest() {
      return this.playing && !room.host;
    },
    get blocked() {
      return this.playing && (room.peerPaused || room.paused);
    },
  };
}
