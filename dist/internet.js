'use strict';
// ── INTERNET RELAY   /   Connection code ──
// Room text and controls are in lobby.js. This file handles private connection details. Keep
// validation consistent with the bundled host.
// Private internet fallback. HOST18 stays with the host. Only the NET18 invite
// contains the guest ticket plus a random 256-bit key generated in the browser.
// The relay authenticates tickets but never receives the invitation key.
function relayTicket(raw, host, draft = false) {
  // Terminals and chat apps sometimes wrap the long code while copying.
  checkWire(typeof raw === 'string' && raw.length <= 1024);
  const [kind, domain, token, other, ...extra] = raw.replace(/\s+/g, '').split('|');
  const local = kind === (host ? 'HOSTLOCAL33' : 'NETLOCAL33');
  if (!host) draft = local || kind === 'NET33';
  const hex = (x) => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x);
  checkWire(
    !extra.length &&
      (local ? draft : host ? ['HOST18', 'HOST17', 'HOST15', 'HOST14', 'HOST12', 'HOST11', 'HOST10'].includes(kind) : kind === (draft ? 'NET33' : 'NET18')) &&
      hex(token) &&
      hex(other)
  );
  if (local) checkWire(/^\d{4,5}$/.test(domain) && Number(domain) >= 1024 && Number(domain) <= 65535);
  else checkWire(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]\.trycloudflare\.com$/.test(domain));
  const key = host ? randomId() + randomId() : other;
  return {
    draft,
    url: (local ? 'ws://127.0.0.1:' : 'wss://') + domain + (draft ? '/draft' : '/match'),
    token,
    key,
    invite: host ? [local ? 'NETLOCAL33' : draft ? 'NET33' : 'NET18', domain, other, key].join('|') : null,
  };
}
// ── Session protection ──
// Both peers must agree on message encoding and ordering. Keep keys and tickets out of logs and
// error messages.
async function roomCipher(secret, blueNonce, redNonce, host) {
  const encode = new TextEncoder(),
    decode = new TextDecoder('utf-8', { fatal: true });
  const master = await crypto.subtle.importKey(
    'raw',
    Uint8Array.from(secret.match(/../g), (v) => parseInt(v, 16)),
    'HKDF',
    false,
    ['deriveKey']
  );
  const salt = encode.encode(blueNonce + redNonce);
  const key = (role) =>
    crypto.subtle.deriveKey(
      { name: 'HKDF', hash: 'SHA-256', salt, info: encode.encode('Strikeflow18/' + role) },
      master,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  const [tx, rx] = await Promise.all([key(host ? 'blue' : 'red'), key(host ? 'red' : 'blue')]);
  // Independent directional keys, a fresh salt per connection and monotonically
  // increasing IVs. The ordered channel closes on a missing/replayed message.
  function params(n) {
    checkWire(n < 0xffffffff);
    const iv = new Uint8Array(12);
    new DataView(iv.buffer).setUint32(8, n);
    return { name: 'AES-GCM', iv, tagLength: 128 };
  }
  let sent = 0,
    received = 0;
  return {
    seal: (text) => crypto.subtle.encrypt(params(++sent), tx, encode.encode(text)),
    read: async (bytes) => decode.decode(await crypto.subtle.decrypt(params(++received), rx, bytes)),
  };
}
// Adapt the binary relay to the same ordered messages used by WebRTC.
// ── Connection lifecycle ──
// Preserve the checks for accepted hosts and the distinction between local and remote
// credentials.
function internetChannel(ticket, s, waiting) {
  const socket = new WebSocket(ticket.url);
  socket.binaryType = 'arraybuffer';
  let inbound = Promise.resolve(),
    outbound = Promise.resolve(),
    cipher,
    phase = 'connect',
    queued = 0,
    pending = 0;
  const nonce = randomId();
  let timeout = setTimeout(fail, 18000);
  const dc = {
    label: 'strikeflow18',
    ordered: true,
    readyState: 'connecting',
    get bufferedAmount() {
      return queued + socket.bufferedAmount;
    },
    // Server-owned auction actions travel separately from private peer data.
    // The relay sees shirt numbers and bids. It never receives profile records.
    draft(message) {
      checkWire(ticket.draft && phase === 'open' && dc.readyState === 'open');
      const wire = 'D33|' + JSON.stringify(message);
      checkWire(wire.length <= 1024 && dc.bufferedAmount < 524288);
      socket.send(wire);
    },
    send(text) {
      checkWire(cipher && queued < 524288);
      queued += text.length;
      outbound = outbound
        .then(async () => {
          const bytes = await cipher.seal(text);
          if (dc.readyState !== 'closed') socket.send(bytes);
          queued -= text.length;
        })
        .catch(fail);
    },
    close() {
      clearTimeout(timeout);
      dc.readyState = 'closed';
      socket.close();
    },
  };
  function fail() {
    if (dc.readyState === 'closed') return;
    dc.close();
    dc.onerror?.();
  }
  socket.onerror = fail;
  socket.onclose = () => {
    if (dc.readyState === 'closed') return;
    dc.close();
    dc.onclose?.();
  };
  socket.onopen = () => socket.send(ticket.token);
  // ── Incoming messages ──
  // Keep validation and authentication before dispatch. Check disconnect behavior when changing
  // buffering.
  async function receive(raw) {
    if (dc.readyState === 'closed') return;
    if (phase === 'connect') {
      checkWire(raw === 'waiting');
      phase = 'waiting';
      clearTimeout(timeout);
      waiting(ticket.invite);
      return;
    }
    if (phase === 'waiting') {
      checkWire(raw === 'paired');
      phase = 'nonce';
      socket.send(nonce);
      timeout = setTimeout(fail, 12000);
      return;
    }
    if (phase === 'nonce') {
      checkWire(typeof raw === 'string' && /^[a-f0-9]{32}$/.test(raw) && raw !== nonce);
      const blue = s.host ? nonce : raw,
        red = s.host ? raw : nonce;
      cipher = await roomCipher(ticket.key, blue, red, s.host);
      s.proof = await shortDigest([ticket.key, blue, red].join('|'));
      if (dc.readyState === 'closed') return;
      phase = 'proof';
      dc.send('Strikeflow18/ready');
      return;
    }
    if (phase === 'open' && ticket.draft && typeof raw === 'string') {
      checkWire(raw.startsWith('D33|') && raw.length <= 8192 && dc.ondraft);
      dc.ondraft(JSON.parse(raw.slice(4)));
      return;
    }
    checkWire(raw instanceof ArrayBuffer && raw.byteLength <= (s.host ? 1200 : 26000));
    const plain = await cipher.read(raw);
    if (dc.readyState === 'closed') return;
    if (phase === 'proof') {
      checkWire(plain === 'Strikeflow18/ready');
      phase = 'open';
      clearTimeout(timeout);
      dc.readyState = 'open';
      dc.onopen();
    } else dc.onmessage({ data: plain });
  }
  socket.onmessage = (e) => {
    if (++pending > 100) return fail();
    inbound = inbound
      .then(() => receive(e.data))
      .catch(fail)
      .finally(() => pending--);
  };
  return dc;
}
