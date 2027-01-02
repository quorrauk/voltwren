# How Voltwren is kept secure

| Threat | What stops it |
|---|---|
| Injected database commands (SQL injection) | There is no database. Projects are plain folders and JSON files. |
| Injected program commands | Only the core starts programs. It passes each argument separately, with no shell. Project names, file names, libraries and ports must match strict patterns or a live list. |
| Injected page code | A strict content policy. The screens never insert text as HTML. They have no internet access. |
| A harmful Python program in the simulator | It runs in its own worker with no way to reach the app, your files or the internet. The tests try 11 ways out. |
| A harmful library | Exact versions, from the PlatformIO registry only. Scripts that run after download are off. A build script, or a setting that can run a command, needs your yes, and you see it first. If it changes, Voltwren asks again. |
| A harmful shared project | Only code, wiring, parts and notes are read. Unknown settings are refused, unpacking has limits, and nothing runs until you press Run. A project you double-click in Windows goes through the same checks. The screens can't name the file: the core takes one full path to a `.voltwren` file from Windows, and nothing else. |
| A project name that breaks out of the KiCad file | Quotes, backslashes and line breaks are taken out of every name. The core saves only text that starts as a KiCad netlist, up to 1 MB, and the person picks where in a Windows file window. |
| A projects folder that would mix with something else | The core shows the folder window and remembers the answer, so the screens can't name a folder. It refuses Voltwren's own folders and anything inside a project. Projects are copied, never moved, and a copy never writes over a project. |
| A harmful circuit file | The core reads only small files with a plain name, from one folder inside your projects folder. The screens check every part, size and place in it, and leave out a file with anything odd. |
| Harmful text in a shared project's notes | The screens show it as plain text. |
| A board that sends false live twin reports | The bench takes only pin names from that board and short numbers, and uses them for the picture. |
| A harmful pin map for the simulator | The core accepts only numbers from two fixed lists, each used once, before it writes them into code. |
| Someone else on the Wi-Fi changes a board's code | Each computer makes its own random password for wireless uploads. Windows Credential Manager holds it. The core gives it to the sender through the environment, never in a command. Uploads go only to private home network addresses. |
| A harmful parts file | You pick the file. Only names and describing words come in, cut short and limited in number, and the screens show them as text. |
| A fake update | The core asks one fixed address on GitHub and installs only a file signed with the maker's private key. The screens can't choose the address or the file. Nothing installs until you press the button. |
| Harmful text in the notes of an update | The screens show it as plain text. |
| Lost or read backups | XChaCha20-Poly1305, with the key wrapped by your passphrase (Argon2id) and by your paper recovery key. Automatic backups are made the same way, in the folder you picked. |
| Leaked passwords | Windows Credential Manager holds them. They reach the build only when your code names them. Sharing warns about anything that looks like a password. |
| A swapped download while we build the app | Every package, download and the simulator has a checked fingerprint. |
| Known holes in what we use | A check on every change and each Monday. |

## Two things that look risky

- **Open terminal here** starts Windows PowerShell by its full path, in the folder of a project that passes the name check. The screens choose the project and nothing else, so they can't pass it a command. What you type there is up to you, and Voltwren doesn't check it.
- **Step** builds a second copy of your program with stops in it. The copy goes only to the simulator. Your own files and what goes on a real board don't change.

## What it can't do

- A compiled program holds the passwords it uses. Anyone with your board, or with access to your Windows account, can read them out.
- A library's own code runs on your board. Voltwren checks what it does to your computer, not what it does there.
- Wireless uploads aren't encrypted. The password stops other people sending code, but someone already on your Wi-Fi could read the program as it goes, along with any passwords in it. Use the cable if that matters.
- Messages between two ESP32 boards (`talk.h`) aren't encrypted or signed. Anyone nearby with an ESP32 could read them or send fake ones. Boards cut long messages short and drop ones from other groups.
- The installer has no Windows certificate yet, so Windows warns about an unknown publisher.
- The invention log shows if someone changed an entry later. The dates come from your computer's clock, so they aren't proof from an outside witness.
