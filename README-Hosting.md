# Strikeflow v44 hosting in VS Code

[Game and controls](README.md) · [Tuning guide](README-Tuning.md)

After changing **dist/tuning.js**, run `python .\build.py` from the game folder and give both players the same rebuilt HTML before starting a room.

For **Same Wi-Fi**, **Internet direct** or **Two windows**, choose the connection and game mode in the lobby. Exchange an invite and reply. These connections work with both Draft and Classic without a terminal.

## Windows relay hosting

Keep your previous game in its own folder until you have exported your players. Extract this ZIP into a separate folder. In VS Code, open the folder that contains **Play-Strikeflow.html** and **Host-Internet.cmd**, then open Terminal → New Terminal using PowerShell.

If you already hosted v10 through v35, your Python and cloudflared installations carry over. Run both commands in the same terminal.

```powershell
Start-Process .\Play-Strikeflow.html
python -I .\relay\host.py
```

You can also double-click **Host-Internet.cmd** to launch the helper. Use one helper at a time. It selects its own port and starts cloudflared with automatic protocol selection.

## Draft

Choose **Draft · 11v11** under the host's game mode selector. Select **Internet relay** for a server-run auction. Use the private HOST18 key from the v44 helper. Give the guest only the NET33 invitation. To test the server on a single computer, select **Internet relay**, run **Host-Draft-Local.cmd** and use the local keys. For a quick game on one computer you can also select **Two windows** and skip the helper. See [README-Draft.md](README-Draft.md) for the complete auction rules and lineup steps.

## Start a Classic room

Use the same v44 HTML on both computers, including any custom tuning settings. Blue verifies each taker choice and sends both teams the updated shootout order. Older builds do not share this information. The existing relay still uses the HOST18 and NET18 prefixes. Both players can change the shared AI difficulty before kickoff. Generate a fresh connection with the bundled helper.

1. Host selects **Multiplayer → Internet relay**, chooses size, time and AI difficulty, and pastes the complete **HOST18** line from the terminal into **Private host key**. Keep this line private.
2. Click **Create invite**. Send only the full **NET18** invite to your friend privately. Pair within ten minutes.
3. The guest opens a copy of the **v44** game HTML. They paste the invitation into **Multiplayer → Invite code** and select **Join with code**. The guest needs no server software.
4. Compare all three groups of the verification code over a separate trusted channel. If they differ, end the room. If they match, the host can approve sharing every saved local player with the guest.
5. Choose your own formation in 11v11. In 3v3, 5v5 and 11v11 each side chooses Balanced, Attacking or Defending independently. Click a role on your pitch. **View** shows the adjusted ratings before you assign a player. **View starter** shows the current selection. The lime marker shows which spot you are filling. Use the wheel, the position filter or a search such as `#52`. Select a player to assign them. Select another starter to swap positions. You can also drag a starter across the pitch or use **Move / Swap**. Change formation to rearrange your current XI. **Undo** reverses the last change.
6. Confirm the match time and shared difficulty. A change to either setting clears Ready. Red clicks **Ready**. To make another change before kickoff, Red clicks **Edit lineup**, makes the changes and clicks **Ready** again. Blue can keep editing until they press **Kick off**. Press **T** during play to cycle your team’s mentality. Use **Q/E** for curl, **Space** to dribble, **F** to jump, **R** to tackle and **Tab** to switch when there are teammates to control. In 11v11, **G** selects the keeper and you have ten seconds to distribute the ball. AI keepers handle both goals in smaller matches.
7. On your own free kicks and penalties, use **Tab** to cycle through eligible outfielders or choose their panel number before charging. The host checks the selection for each kick. Players marked **USED** sit out until their team completes its rotation.

Keep the terminal open. Press **Ctrl+C** to stop hosting. Launch the helper again for a fresh room. For troubleshooting and first-time installation, see **README.md**.

## If files cannot be found

Run these from the extracted parent directory. Open the folder containing the returned launcher in VS Code and start again.

```powershell
Get-ChildItem -Recurse -Filter "Host-Internet.cmd"
python --version
cloudflared --version
```

Existing v10 and v11 roster exports are compatible. Choose **My players → Import** if your local roster is empty. Keep your existing master JSON and link it again under **My players → Master JSON**. The template bundled with a fresh build is empty.
