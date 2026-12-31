# How Voltwren is kept secure

| Threat | What stops it |
|---|---|
| Injected database commands (SQL injection) | There is no database. Projects are plain folders and JSON files. |
| Injected program commands | Only the core starts programs. It passes each argument separately, with no shell. Project names, file names, libraries and ports must match strict patterns or a live list. |
| Injected page code | A strict content policy. The screens never insert text as HTML. They have no internet access. |
| A harmful Python program in the simulator | It runs in its own worker with no way to reach the app, your files or the internet. The tests try 11 ways out. |
| A harmful library | Exact versions, from the PlatformIO registry only. Scripts that run after download are off. A build script, or a setting that can run a command, needs your yes, and you see it first. If it changes, Voltwren asks again. |
| A harmful shared project | Only code, wiring and parts are read. Unknown settings are refused, unpacking has limits, and nothing runs until you press Run. A project you double-click in Windows goes through the same checks. The screens can't name the file: the core takes one full path to a `.voltwren` file from Windows, and nothing else. |
| A harmful pin map for the simulator | The core accepts only numbers from two fixed lists, each used once, before it writes them into code. |
| Lost or read backups | XChaCha20-Poly1305, with the key wrapped by your passphrase (Argon2id) and by your paper recovery key. |
| Leaked passwords | Windows Credential Manager holds them. They reach the build only when your code names them. Sharing warns about anything that looks like a password. |
| A swapped download while we build the app | Every package, download and the simulator has a checked fingerprint. |
| Known holes in what we use | A check on every change and each Monday. |

## What it can't do

- A compiled program holds the passwords it uses. Anyone with your board, or with access to your Windows account, can read them out.
- A library's own code runs on your board. Voltwren checks what it does to your computer, not what it does there.
- The installer isn't signed yet, so Windows warns about an unknown publisher.
- The invention log shows if someone changed an entry later. The dates come from your computer's clock, so they aren't proof from an outside witness.
