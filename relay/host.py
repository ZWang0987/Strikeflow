"""Strikeflow private relay. Python 3.10+. Run one instance per match.

Only a WebSocket endpoint is tunnelled. There is no file server, upload
directory, roster storage or code execution endpoint. Keep HOST18 private.
"""
import asyncio
import hmac
import json
import logging
import re
import secrets
import shutil
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "vendor"))
from websockets.asyncio.server import serve
from websockets.exceptions import ConnectionClosed

sys.path.insert(0, str(Path(__file__).resolve().parent))
from draft import DraftRoom


class Room:
    def __init__(self):
        self.tickets = [secrets.token_hex(32) for _ in range(2)]
        self.clients = [None, None]
        self.ready = [asyncio.Event(), asyncio.Event()]
        self.started = asyncio.Event()
        self.finished = asyncio.Event()
        self.deadline = time.monotonic() + 600
        self.pending = 0
        self.route = None
        self.draft = DraftRoom()
        self.actions = asyncio.Lock()

    async def accept(self, ws):
        if ws.request.path not in ("/match", "/draft") or self.pending >= 8 or self.started.is_set():
            await ws.close(1008)
            return
        self.pending += 1
        slot = None
        try:
            try:
                token = await asyncio.wait_for(ws.recv(), 8)
            finally:
                self.pending -= 1
            if not isinstance(token, str) or not re.fullmatch("[0-9a-f]{64}", token):
                return await ws.close(1008)
            index = next((i for i, t in enumerate(self.tickets) if hmac.compare_digest(token, t)), None)
            if (index is None or time.monotonic() >= self.deadline or self.finished.is_set()
                    or self.clients[index] is not None or (index == 1 and self.clients[0] is None)):
                return await ws.close(1008)
            if self.route is not None and self.route != ws.request.path:
                return await ws.close(1008)
            self.route = ws.request.path
            slot = index
            self.clients[slot] = ws
            await ws.send("waiting")
            if all(self.clients):
                self.started.set()
            while not self.started.is_set():
                if self.finished.is_set() or time.monotonic() > self.deadline:
                    return
                try:
                    await asyncio.wait_for(ws.wait_closed(), 0.25)
                    return
                except asyncio.TimeoutError:
                    pass
            await ws.send("paired")
            self.ready[slot].set()
            await asyncio.wait_for(self.ready[1-slot].wait(), 10)
            target = self.clients[1-slot]
            # Keep the existing encrypted channel for profiles, lobby and play.
            # Only /draft accepts server commands after the nonce exchange.
            nonce = await asyncio.wait_for(ws.recv(), 10)
            if not isinstance(nonce, str) or not re.fullmatch("[0-9a-f]{32}", nonce):
                return await ws.close(1008)
            await target.send(nonce)
            count = byte_count = 0
            start = time.monotonic()
            async for frame in ws:
                now = time.monotonic()
                if now-start >= 1:
                    start, count, byte_count = now, 0, 0
                count += 1
                byte_count += len(frame)
                if (len(frame) > (1200 if slot else 26000)
                        or count > 180 or byte_count > (128000 if slot else 600000)):
                    return await ws.close(1008)
                if isinstance(frame, bytes):
                    await asyncio.wait_for(target.send(frame), 5)
                elif self.route == "/draft" and frame.startswith("D33|") and len(frame) <= 1024:
                    # Serialize both actions and broadcasts so a fast second turn
                    # can never overtake its predecessor on either socket.
                    async with self.actions:
                        try:
                            dest, result = self.draft.receive(slot, json.loads(frame[4:]))
                        except (ValueError, RecursionError):
                            return await ws.close(1008, "Invalid draft command")
                        if result is not None:
                            wire = "D33|" + json.dumps(result, separators=(",", ":"))
                            for peer in (self.clients if dest is None else [self.clients[dest]]):
                                await asyncio.wait_for(peer.send(wire), 5)
                else:
                    return await ws.close(1008)
        except (ConnectionClosed, asyncio.TimeoutError):
            pass
        finally:
            if slot is not None:
                self.finished.set()
                other = self.clients[1-slot]
                if other:
                    await other.close()

    def listen(self):
        return serve(self.accept, "127.0.0.1", 0, compression=None, max_size=26000, max_queue=16,
                     open_timeout=6, close_timeout=2, ping_interval=12, ping_timeout=20,
                     server_header=None)


async def tunnel(port):
    command = shutil.which("cloudflared")
    if not command:
        raise RuntimeError("Install cloudflared from Cloudflare and reopen the terminal.\n"
                           "Windows: winget install --id Cloudflare.cloudflared --exact\n"
                           "macOS: brew install cloudflared")
    proc = await asyncio.create_subprocess_exec(
        command, "tunnel",
        "--url", "http://127.0.0.1:" + str(port),
        stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT)
    return proc


async def address(proc):
    domain = None
    connected = False
    async for line in proc.stdout:
        if b' ERR ' in line or b'failed to' in line.lower():
            print(line.decode('utf-8', 'replace').strip()[:480], flush=True)
        match = re.search(rb"https://([a-z0-9-]+\.trycloudflare\.com)", line)
        if match:
            domain = match.group(1).decode("ascii")
        if b"Registered tunnel connection" in line or b"Connection registered" in line:
            connected = True
        if domain and connected:
            return domain
    raise RuntimeError("Tunnel could not start. Check cloudflared and internet access.")


async def drain(proc):
    async for _ in proc.stdout:
        pass


async def run():
    logging.getLogger("websockets").setLevel(logging.CRITICAL)
    local = "--local" in sys.argv
    if not local:
        print("Opening one temporary Cloudflare tunnel to the game relay. Ctrl+C stops it.", flush=True)
    room = Room()
    async with room.listen() as server:
        port = server.sockets[0].getsockname()[1]
        if local:
            print("Two windows on this computer only. Choose Multiplayer > Draft.")
            print("Keep this host key private. Send only the invite from the game.")
            print("|".join(["HOSTLOCAL33", str(port), *room.tickets]), flush=True)
            await asyncio.wait_for(room.started.wait(), 600)
            await asyncio.wait_for(room.finished.wait(), 3*3600)
            return
        proc = await tunnel(port)
        try:
            domain = await asyncio.wait_for(address(proc), 55)
            reader = asyncio.create_task(drain(proc))
            room.deadline = time.monotonic() + 600
            print("\nKeep this window open. Only YOU use this HOST18 code. Never send it to the guest.")
            print("Choose Multiplayer > Internet relay or Draft. Paste the entire next line as the host key.\n")
            print("|".join(["HOST18", domain, *room.tickets]), flush=True)
            print("\nSend only the game invite (NET18 or NET33). Pair within 10 minutes.")
            done = asyncio.create_task(room.finished.wait())
            start = asyncio.create_task(room.started.wait())
            await asyncio.wait({done, start, reader}, timeout=600, return_when=asyncio.FIRST_COMPLETED)
            if start.done() and not done.done() and not reader.done():
                print("Both sides connected. Keep this window open.")
                await asyncio.wait({done, reader}, timeout=3*3600, return_when=asyncio.FIRST_COMPLETED)
            print("Session ended. Run this helper again for a new room.")
        finally:
            if proc.returncode is None:
                proc.terminate()
                try:
                    await asyncio.wait_for(proc.wait(), 4)
                except asyncio.TimeoutError:
                    proc.kill()
                    await proc.wait()


if __name__ == "__main__":
    try:
        asyncio.run(run())
    except KeyboardInterrupt:
        print("Relay closed.")
    except asyncio.TimeoutError:
        sys.exit("Tunnel timed out. Check the network and try again.")
    except (OSError, RuntimeError) as error:
        sys.exit(str(error))
