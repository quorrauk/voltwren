export interface Topic {
  id: string;
  title: string;
  /** Paragraphs. A line that starts with "- " is a list item, and one that starts with "1. " is a step. */
  body: string;
}
const t = (id: string, title: string, body: string): Topic => ({ id, title, body: body.trim() });

export const HELP: Topic[] = [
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
  t('simulator', 'What the simulator can and can\'t do', `
The simulator runs your real program, not a copy of it. On the Uno and the original ESP32 it runs the same file that goes on the board. For an Uno R4 it uses an older Uno, and for a XIAO or an ESP32-C3 it uses an original ESP32, built from the same code with the pins matched up.
It knows these parts: LED, button, dial, light sensor, temperature sensor, distance sensor, buzzer, servo, text display, colour LED strip, OLED screen and motion sensor.
It can't do these things yet:
- Wi-Fi and Bluetooth
- parts that aren't on that list
- faults such as a loose wire, a wrong resistor or a weak battery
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
  t('patent', 'Keep an invention private', `
In most countries, including the UK, you can't patent something you have already made public. That includes showing it online, selling it, or telling people who haven't agreed to keep it secret.
- Turn on "This might be an invention" in the project's Log tab. Voltwren then warns you before you share it.
- Write in the invention log as you go. Each entry has a date and a fingerprint, and Voltwren shows you if one changes later.
- Export an evidence pack for a patent attorney.
The log is a record of your work. It uses this computer's clock, and it doesn't prove who invented what.
This isn't legal advice. Talk to a patent attorney before you show anyone. Many give the first half hour free. The UK's list is at cipa.org.uk.`),
  t('backup', 'Back up your work', `
Your projects are ordinary folders in Documents, in a folder called Voltwren.
To keep an encrypted copy online:
1. Open Settings, then Backup.
1. Choose a passphrase. Four random words work well.
1. Write the recovery key on paper, and keep it somewhere safe.
1. Pick a folder that OneDrive, Google Drive or Dropbox already copies online.
Voltwren locks each backup before it leaves the app. The online service can't read it, or see the project's name.
If you lose both the passphrase and the recovery key, nobody can open the backups. That includes us.`),
  t('history', 'Go back to an earlier version', `
Voltwren keeps a copy of your project each time you run it or upload it. It keeps the last 200.
Open the History tab and press Go back. Your present version is kept first, so you can undo that too.`),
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
  t('keys', 'Keyboard shortcuts', `
- Ctrl+Enter: run in the simulator
- Ctrl+Shift+Enter: upload to the board
- Escape: stop
- Ctrl+S: save (Voltwren also saves as you type)
- F1: explain the word at the cursor
- Alt+Shift+F: line the code up neatly (Arduino code)
- Ctrl+F: find
- Ctrl+Z and Ctrl+Y: undo and redo
- Ctrl+Space: suggest a word
In the editor, Tab moves the text in. Press Escape, then Tab, to move to the next part of the screen.`),
];
