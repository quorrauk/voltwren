# 1. Install, update and remove

## What you need

- Windows 10 or 11, 64-bit.
- The internet, the first time you build a program for each kind of board. After that you can work offline.
- Free disk space for the board tools. Voltwren downloads them only when you first need them.

| You build for | Download |
|---|---|
| Arduino Uno, in C++ | About 300 MB |
| Any ESP32 board, in C++ | About 7 GB on disk. Allow several minutes, or longer on a slow connection |
| MicroPython in the simulator | Nothing. It is in the installer |

You don't need the Arduino IDE, Python or an account.

## Install

1. Open the [latest release](https://github.com/quorrauk/voltwren/releases/latest).
2. Under **Assets**, download the file that ends in `-setup.exe`.
3. Open the file.
4. If Windows says it protected your PC, select **More info**, then **Run anyway**. Windows says this because the app has no Windows certificate yet.
5. Follow the installer.

Voltwren installs for your Windows account only, so you don't need an administrator password.

### Check the download first

Each release has a file called `SHA256SUMS.txt`. It holds a fingerprint for each download. To compare them:

1. Open PowerShell in the folder that holds the installer.
2. Run this, with your own file's name:

   ```powershell
   Get-FileHash .\Voltwren-0.7.0-setup.exe
   ```

3. Compare the result with the line in `SHA256SUMS.txt`. If they differ, delete the file and download it again.

You can ignore `esp32-simulator-source.tar.gz`. It is source code that a licence asks us to publish.

## Update

Voltwren looks for a new version when it starts and every 6 hours. When it finds one, a bar appears.

1. Press **What's new** to read about it, if you like.
2. Press **Update now**. Voltwren closes, updates and opens again.

Your projects stay as they are. Voltwren checks the maker's signature before it installs anything.

To look for yourself, open **Settings** and press **Look for a new version now**. To stop the automatic check, clear the tick box above that button.

**If you have 0.4.0 or earlier,** and the check fails, install the newest version by hand from the [latest release](https://github.com/quorrauk/voltwren/releases/latest). You don't need to remove the old one first.

## Remove

1. Open Windows **Settings**, then **Apps**, then **Installed apps**. On Windows 10 it is **Apps & features**.
2. Find Voltwren and choose **Uninstall**.
3. To delete the board tools and your settings too, tick **Delete the application data**. This also deletes the file that unlocks your backups on this computer. You can still open them with your passphrase or recovery key.

Your projects stay in `Documents\Voltwren`, or the folder you chose in **Settings**. Delete them yourself if you no longer want them.

## What goes online

Voltwren has no accounts and no tracking. It goes online only to:

- download board tools and libraries
- search for a library, when you ask it to. It sends the words you type
- look for a new version of itself

Online folders, such as OneDrive, copy your backups only if you set that up. See [Back up](10-keep-and-share.md#back-up).

Next: [2. Quick start](02-quick-start.md)
