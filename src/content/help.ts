export interface Topic {
  id: string;
  title: string;
  /** Paragraphs. A line that starts with "- " is a list item, and one that starts with "1. " is a step. */
  body: string;
}
const t = (id: string, title: string, body: string): Topic => ({ id, title, body: body.trim() });

export const HELP: Topic[] = [
  t('find', 'Find anything', `
Press Ctrl+K, or the Search button, and type what you want. Try "upload", "servo", "bigger text" or the name of a project.
Use the up and down arrows to choose, and Enter to open.`),
  t('delete', 'Find or delete projects', `
The Home page lists everything you have made. Type in its search box to find one by name, board or language.
1. Tick the projects you want to delete. "Select all" ticks everything on the page.
1. Press Delete. Voltwren shows their names and asks first.
They go to the Windows Recycle Bin. Open it, right-click a project's folder and choose Restore to get it back.`),
  t('build', 'Build it yourself: learn by typing', `
Open Learn. The first list starts with Hello, world and ends with you knowing all of Voltwren. You don't need a board or any parts.
1. Pick a tutorial, name your project and choose a board.
1. Type the marked lines. Capital letters, brackets and semicolons matter. Spaces and blank lines don't.
1. Press "Check my typing" if the tick doesn't come. It tells you the line and what is wrong.
1. Guess what the program will do, then press Run and see.
Your place is kept. Open the project again and carry on.`),
  t('circuits', 'Circuits without a board', `
Open Circuits to build with batteries, switches, transistors and chips on screen. There is no board and no code.
1. Open a ready-made circuit, or press New circuit.
1. Click a part on the left, then click where it goes.
1. Drag from one dot to another to draw a wire.
1. Click a switch to turn it on. Hold a push button down.
Click any part to see its voltage and current, and what it is doing. Place the two probes to draw a graph.
A snap kit circuit uses the pieces that click together. When it works, open Build it for the steps.
Batteries only. Never connect these to the mains.`),
  t('explain', 'Explain this line', `
Click any line of your code, then press Explain this line, or F1. Voltwren says what that line does, using the names of your own parts.
Then click other lines. The explanation follows the cursor.`),
  t('broken', 'Why isn\'t it working?', `
Press "Why isn't it working?" at the top of a project. Voltwren checks these in order:
1. The cable, the driver and the board.
1. That your code builds.
1. Mistakes that build but still go wrong, such as = where you meant ==.
1. That the board has your newest version.
1. That the pin list matches the code, and the voltages are safe.
Fix the first thing it finds, then check again.
If it finds nothing, it lists what to look at on your real circuit, because Voltwren can't see your wires.`),
  t('along', 'Wire it up, step by step', `
Open the Wire it up tab. It shows a breadboard with one leg or wire to add at a time. Press "Done, next" after each one.
It keeps your place, so you can stop and come back. If you change the parts or pins, it starts again, because the holes may have moved.
The pictures can't show every kind of part. Some displays and sensors have their pins in a different order, so go by the names printed on yours.`),
  t('current', 'See the current move', `
Open the Bench tab and press Run. The dots on the wires go from + to GND. Faster, fatter dots mean more current. The list below gives each part's current in milliamps (mA).
LED figures are worked out from the volts and the resistor. Figures marked "about" are typical ones for that kind of part.`),
  t('rewind', 'Go back to see what went wrong', `
The simulator remembers up to the last minute. Drag the Rewind bar on the bench, or press "Change before" to jump to the last thing that changed.
Everything on the bench goes back to that moment, and Voltwren says what changed.
The program carries on while you look. Press "Back to now" to catch up.`),
  t('twin', 'Live twin: copy your real board', `
Turn a real knob, and the one on the screen turns too.
1. Put your parts in the Wiring tab, with the right pins.
1. Open the Bench tab, then "Live twin", and press "Add it to my code".
1. Press Upload. The bench starts copying the board by itself.
It works in Arduino C++ over the USB cable. It copies LEDs, buttons, dials, and light and temperature sensors.
It shows what each pin is doing, not what the part is doing. If an LED is the wrong way round, the screen still shows it lit. That tells you to look at the LED, not the code.`),
  t('notes', 'Share a project with its notes', `
Write in the Notes tab how your project works and how to use it. Then open More and choose Share.
Voltwren makes one file with your code, wiring, parts and notes. Your friend opens it and sees the notes first.
Your log, photos, history and saved passwords stay on your computer.`),
  t('start', 'Start here', `
You don't need a board to begin. The simulator runs your program on this computer.
1. Open Learn and pick "Make a light blink".
1. Read what each line does.
1. Press Run and watch the light on the bench.
1. Change a number, and press Run again.
The first time you run an Arduino program, Voltwren downloads the tools it needs. That needs the internet and takes a few minutes. After that, you can work offline. Python programs run at once.`),
  t('board', 'Connect a real board', `
1. Plug the board into this computer with a USB cable. Many cables only charge. If nothing happens, try another cable first.
1. Press Check board at the top. Voltwren checks the cable, the driver and the board, and tells you what to fix.
1. Press Upload.
If an ESP32 won't start uploading, hold its BOOT button until the messages say "Writing".
If an Uno won't upload, unplug anything on pins 0 and 1.
Close the Arduino IDE first. Only one program can use the board at a time.`),
  t('which-board', 'Which board have I got?', `
- Arduino Uno: a blue board with one long black chip, or a copy of it.
- Arduino Uno R4 WiFi: the same shape, with a USB-C socket and a grid of small red lights. The Freenove Control Board V5 WiFi works the same way, so pick this for it.
- ESP32 dev board: a long board with a metal box marked ESP32-WROOM.
- XIAO ESP32-S3: about the size of a thumbnail, with 7 pads on each side.
- ESP32-C3 Super Mini: a little longer than a XIAO, with 8 pads on each side.
Not sure? Plug it in and press Check board.
The lights on the XIAO and the ESP32-C3 Super Mini work backwards: LOW turns them on.`),
  t('strip', 'Colour LED strips', `
- Join the strip's DIN end to a pin. The end marked DOUT is for the next strip.
- Each light can pull 60 mA at full white. A USB socket gives about 500 mA, so keep a long strip dim, or give it its own 5 V supply. Join the supply's GND to the board's GND.
- Set how many lights you have in the Wiring tab. Voltwren then works out the power.
- Some strips want 5 V on DIN and may flicker with a 3.3 V board. A short wire helps. A level shifter chip fixes it.`),
  t('driver', 'Windows says there is no driver', `
A driver teaches Windows how to talk to the chip in your board's USB socket. Check board tells you which chip you have.
- CH340: get the driver from the maker, WCH, at wch-ic.com.
- CP210x: get it from Silicon Labs, at silabs.com.
- FTDI: get it from ftdichip.com.
Type the address yourself. Sites that offer "driver downloads" for everything often add unwanted programs.
After you install it, unplug the board and plug it back in.`),
  t('graph', 'Draw live graphs', `
Print a name, a colon and a number. Voltwren draws it.
- Arduino: Serial.print("temp:"); Serial.println(temp);
- Python: print("temp:%.1f" % temp)
For several readings at once, put commas between them: temp:21.5,light:300
Each reading gets its own strip, so a small number and a big one are both easy to read.
Pause stops the picture, not the program. Drag across the graph to zoom in, and double-click to zoom out.
Save run keeps the readings in your project. Compare puts two runs on top of each other.
Save run writes a CSV file, which opens in Excel. You will find it in the project's "runs" folder.`),
  t('meter', 'Use the multimeter', `
A multimeter measures what your circuit is really doing. Practise with one here before you pick up your own.
1. Open the Bench tab, press Run, then open Multimeter.
1. Pick the black probe and click a GND point in the picture.
1. Pick the red probe and click the point you want to check.
1. Read the volts, and the line that explains them.
Then try the same two points on your real circuit. Put the black lead in COM and the red lead in the socket marked V. Turn the dial to 20 in the DC volts part.
Type what your meter says, and Voltwren tells you if it is close enough, or what to look for.
Only measure circuits that run from USB or small batteries. Never measure anything that plugs into the wall.`),
  t('lights', 'Design a light show', `
Paint a pattern for a colour LED strip, and Voltwren writes the code.
1. Open More, then Design a light show.
1. Pick a pattern to start from, or paint your own. Each row is a step in time, and each square is one light.
1. Set how long each step lasts, in milliseconds. 1000 is one second. Fade in blends from the step before.
1. Press Play a preview.
1. To see it on a bracelet, a visor or a chest reactor, choose a shape in Show it as.
1. Press Put it in this project, then Run.
The show runs while the rest of your program carries on, as long as your loop has no long delay in it.
To change it later, open the Lights tab again, then press Update the show in this project.
Avoid flashing the whole strip more than 3 times a second. Fast flashing can cause a seizure in some people.`),
  t('talk', 'Two boards talking', `
Two ESP32 boards can send each other short messages by radio, without a router. A button on a bracelet can light up a necklace. It works in Arduino C++.
1. Open More, then Two boards talking.
1. Press Make a bracelet and a necklace. You get two projects that already work.
1. Press Run both, then press the button on one board. Watch the light on the other.
1. Tick "Move them too far apart" to see what happens when a message gets lost.
In your code, sendMessage("hello") sends, and nextMessage() gives you what arrived.
To use real boards, upload each project to its own board. The name in startTalking must be the same on both.
In the simulator Voltwren carries the messages, so it can't show you how far the real radio reaches.
The messages aren't secret, and some get lost. Don't rely on them for anything that keeps someone safe.`),
  t('updates', 'Get a new version of Voltwren', `
Voltwren looks for a new version when it starts. When there is one, a bar at the top says so. Press Update now. Voltwren closes, updates and opens again. Your projects stay as they are.
It checks that the update really came from Voltwren's maker before it installs it.
To look yourself, open Settings and press Look for a new version now. You can also turn the check off there.`),
  t('step', 'Run one line at a time', `
Press Step, or F10 in the editor. Your program stops before each line.
1. Press Next line, or F10, to run that line and stop at the next one.
1. Look at the table. It shows what each name holds now, and what it held before.
1. Press Carry on to run at full speed. Pause here stops it again.
Use it when a program does something you didn't expect. Say what you think the next line will do, press Next line, and see if you were right.
It works in the simulator, not on a real board. Lines inside libraries run without stopping.`),
  t('parts', 'Code from a part you own', `
Open Parts drawer. Pick your board, then pick a part. Voltwren makes a project with wiring and code that work, and you change it from there.
To see only the parts you own, press the button that opens your Sparkbench parts file. That is the file you load into My parts in Sparkbench. It stays on this computer.
Tools, wires and boards have no code of their own. Neither do parts Voltwren doesn't know yet.`),
  t('simulator', 'What the simulator can and can\'t do', `
The simulator runs your real program, not a copy of it. On the Uno and the original ESP32 it runs the same file that goes on the board. For an Uno R4 it uses an older Uno, and for a XIAO or an ESP32-C3 it uses an original ESP32, built from the same code with the pins matched up.
It knows these parts: LED, button, dial, light sensor, temperature sensor, distance sensor, buzzer, servo, text display, colour LED strip, OLED screen and motion sensor.
It can't do these things yet:
- Wi-Fi and Bluetooth (short messages between two ESP32 boards do work, in the Two boards tab)
- parts that aren't on that list
- faults such as a loose wire or a weak battery
So a program that works here can still need changes on a real board. Test anything that matters on the real thing.`),
  t('safety', 'Stay safe', `
Projects that run from USB or small batteries are safe to touch. These rules keep it that way:
- Unplug the board before you change the wires.
- Never connect anything to the mains, or open anything that plugs into the wall.
- An LED always needs a resistor. 220 Ω is a good choice.
- An ESP32 pin can only take 3.3 V. 5 V can kill it. Voltwren warns you when a part on your list would do that.
- If anything gets hot or smells, pull out the USB cable.
- Never short, crush or charge a lithium battery without the right charger.
Voltwren can only check the parts you add to the list. It can't see your real wires.`),
  t('wiring', 'Pin list and wiring diagram', `
Open the Wiring tab and add your parts. Choose a pin for each one. Voltwren draws the diagram and gives you the connections as a list you can tick off.
It compares the list with your code, and tells you when the two don't match.
Each wire has a number as well as a colour. You can turn on line patterns in Settings, so you never need to tell colours apart.`),
  t('sums', 'The sums behind your wiring', `
In the Wiring tab, set the size of each LED's resistor. Click the LED in the wiring diagram, or press Show the sums on the bench, to see how the current is worked out.
1. Take the LED's voltage away from the pin's voltage. The resistor gets what is left. For a red LED on 5 V: 5 - 2 = 3 V.
1. Divide by the resistor. 3 V ÷ 470 Ω = 0.0064 A, which is about 6 mA.
1. Compare that with what the LED and the pin can take.
An ordinary LED takes up to 20 mA. The pins on an Uno R3 and an ESP32 are fine with that. A pin on an Uno R4, or the Freenove Control Board V5 WiFi, gives only 8 mA, so use 470 Ω there.
LED voltages vary a little, so these are close, not exact.`),
  t('burnt', 'A part burnt out in the simulator', `
Too much current went through it. On a real bench, the part would be dead, and sometimes the pin too. In the simulator, it costs nothing.
1. Read the red box. It says how much current there was, and which resistor to use.
1. Open the Wiring tab and change the resistor.
1. Press Run for a new part.
Voltwren works this out for LEDs and for the pins that feed them. It doesn't check motors, batteries or anything that isn't on your parts list.`),
  t('sheet', 'Print a build sheet', `
Open More, then Print a build sheet. You get the parts to collect, each wire to tick off, the diagram, the sums and the code.
To keep it as a file, pick "Microsoft Print to PDF" as the printer.`),
  t('kicad', 'Send your wiring to KiCad', `
KiCad is a free program for designing circuit boards (PCBs). Voltwren can give it a head start: a file called a netlist, which lists your parts and which legs join.
1. Finish the Wiring tab first. The file is made from it.
1. Open More, then Send to KiCad, and save the file.
1. In KiCad, open the PCB editor. Choose File, then Import, then Netlist, and pick the file.
1. Click to put the parts down. Thin lines show what must join.
1. Now it's your design: move the parts, draw the tracks and the outline.
Check before you order a board. Parts that look alike can have their holes in a different order, so hold the real part against a paper print at full size.
An Uno becomes a shield that plugs on top of it. An ESP32 dev board becomes a row of holes for wires, because makers put its pins in different places. Voltwren doesn't add a power supply.`),
  t('libraries', 'Libraries', `
A library is code that someone else wrote and shared. Search for one in the Libraries tab.
Voltwren keeps the exact version you chose, so your project still works next year.
Voltwren only takes libraries from the PlatformIO registry. If a library wants to run a script on your computer, the build stops and shows you the script first.
Check licences lists what each library asks of you. "Share your code" means that if you sell or give away your product, you may have to publish your own code too. Ask a lawyer before you sell anything that uses one.`),
  t('secrets', 'Keep passwords out of your code', `
Open Settings, then Secrets, and add WIFI_NAME and WIFI_PASSWORD. Windows Credential Manager keeps them, not your project.
In Arduino code: write #include "secrets.h" and use WIFI_PASSWORD.
In Python: write import secrets and use secrets.WIFI_PASSWORD.
Voltwren adds them only while it builds or uploads. They aren't in your project folder, your backups or a shared project.
They are on the board, though. Someone with your board and some skill can read them.`),
  t('wireless', 'Upload over Wi-Fi', `
Put new code on a finished prop without opening it. It works with ESP32 boards and Arduino C++.
1. Open More, then Upload over Wi-Fi.
1. Add your Wi-Fi's name and password. Windows keeps them, not your project.
1. Press the button that adds two lines to your code.
1. Upload once with the cable. The serial monitor shows the board's address.
1. From then on, press Upload over Wi-Fi.
Keep the two lines in your code. If you send a program without them, you need the cable again.
Your computer and the board must be on the same Wi-Fi. Most ESP32 boards use 2.4 GHz only.
New code restarts the board. Take off anything you wear, and hold anything that moves, before you send it.`),
  t('patent', 'Keep an invention private', `
In most countries, including the UK, you can't patent something you have already made public. That includes showing it online, selling it, or telling people who haven't agreed to keep it secret.
- Turn on "This might be an invention" in the project's Log tab. Voltwren then warns you before you share it.
- Write in the invention log as you go. Each entry has a date and a fingerprint, and Voltwren shows you if one changes later.
- Export an evidence pack for a patent attorney.
The log is a record of your work. It uses this computer's clock, and it doesn't prove who invented what.
This isn't legal advice. Talk to a patent attorney before you show anyone. Many give the first half hour free. The UK's list is at cipa.org.uk.`),
  t('folder', 'Choose where your projects are saved', `
Voltwren saves each project in its own folder, in Documents, in a folder called Voltwren. To keep them somewhere else:
1. Open Settings, then Projects folder.
1. Press Choose another folder, and pick one.
1. Leave the box ticked to copy your projects there too. Voltwren never deletes the old ones.
1. Press Use this folder. Voltwren closes and opens again.
If the folder is on a USB stick or another drive, plug it in before you open Voltwren.
To work on an Arduino sketch from another folder, press New project, then Open an Arduino sketch instead. Voltwren makes a copy.`),
  t('backup', 'Back up your work', `
Your projects are ordinary folders in Documents, in a folder called Voltwren, unless you chose another place in Settings.
To keep an encrypted copy online:
1. Open Settings, then Backup.
1. Choose a passphrase. Four random words work well.
1. Write the recovery key on paper, and keep it somewhere safe.
1. Pick a folder that OneDrive, Google Drive or Dropbox already copies online.
After that, it backs up by itself when you leave a project, and every half hour. You can turn that off in Settings.
If this computer breaks, install Voltwren on another one. Open Settings, then Backup. Type your passphrase or your recovery key, press "New computer? Open them all", and pick the same folder.
Voltwren locks each backup before it leaves the app. The online service can't read it, or see the project's name.
If you lose both the passphrase and the recovery key, nobody can open the backups. That includes us.`),
  t('history', 'Go back to an earlier version', `
Voltwren keeps a copy of your project each time you run it or upload it. It keeps the last 200.
Open the History tab and press Go back. Your present version is kept first, so you can undo that too.
Voltwren ticks the versions that worked: they ran for 5 seconds with no errors, passed a check, or went on a board. If you break something, open More, then Go back to the last version that worked.`),
  t('share', 'Share a project', `
Share makes one file with your code, wiring and parts. The other person opens it in Voltwren.
Your invention log, saved readings and history stay with you.
Voltwren looks for passwords first and shows you where they are. It can miss some, so check for yourself.
Only open projects from people you trust, and read the code before you upload it.`),
  t('battery', 'Run it from a battery', `
Open the Wiring tab to see a rough battery life. Real batteries often do worse, so treat it as a guide.
To make a battery last longer:
- Turn lights and motors off when you don't need them.
- Use Wi-Fi in short bursts. It uses more power than anything else on an ESP32.
- For a project that runs for weeks, look up "deep sleep" for your board.`),
  t('compare', 'Arduino C++ or MicroPython?', `
Arduino C++ runs on every board Voltwren knows. It is fast, and most examples you find online use it. It is stricter about symbols such as ; and { }.
MicroPython runs on the original ESP32 here, not on the Uno, the XIAO or the ESP32-C3. It is shorter and easier to read, and changes start at once because there is nothing to build.
Both are used in real products. If you can't decide, pick Arduino C++ for an Uno, and MicroPython for an ESP32.`),
  t('terminal', 'Open a terminal', `
You never need one. If you like typing commands, open More, then Open terminal here. Windows PowerShell opens in your project's folder.
Commands there act on your real files, and Voltwren can't check them. Only type commands you understand.`),
  t('keys', 'Keyboard shortcuts', `
- Ctrl+Enter: run in the simulator
- Ctrl+Shift+Enter: upload to the board
- F10: run one line, then stop (in the editor)
- Escape: stop
- Ctrl+S: save (Voltwren also saves as you type)
- F1: explain the line at the cursor
- Alt+Shift+F: line the code up neatly (Arduino code)
- Ctrl+F: find
- Ctrl+Z and Ctrl+Y: undo and redo
- Ctrl+Space: suggest a word
In the editor, Tab moves the text in. Press Escape, then Tab, to move to the next part of the screen.`),
];
