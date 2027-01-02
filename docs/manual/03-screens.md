# 3. The screens

## Find anything

Press **Ctrl+K**, or the **Search** button, and type what you want. Try "upload", "servo", "bigger text" or a project's name. Use the up and down arrows to choose, and **Enter** to open.

Search finds actions, pages, settings, your projects, tutorials, lessons, starter code, help and this manual. Inside a project it also finds commands for that project's language.

![The search box with "servo" typed in. It lists a sample, starter code for a part, two help topics and seven pages of the manual.](images/search.png)

## The main pages

| Page | What it is for |
|---|---|
| **Home** | Everything you have made. Make, open, search for and delete projects |
| **Learn** | Tutorials where you type each line, and lessons in Arduino C++ and MicroPython |
| **Circuits** | Batteries, switches, transistors and chips, with no board and no code. See [Circuits without a board](15-circuits.md) |
| **Ready-made projects** | Finished projects to run, build and change |
| **Fix the Bug** | Programs with one wrong line for you to find |
| **Parts drawer** | Start from a part you own, or see what you can build with what you have |
| **Badges** | What you have finished |
| **Manual** | This manual, with its own search box |
| **Help** | Short help on each subject, and the commands |
| **Settings** | How Voltwren looks, secrets, backups and updates |

The button at the bottom of the list swaps between the light and dark themes.

### The Home page

![The Home page with three projects. One is ticked, and the button says "Delete 1…".](images/projects.png)

- To find a project, type its name, board or language in **Search your projects**.
- To delete projects, tick them and press **Delete**. **Select all** ticks every project in the list, or every one that your search found. Voltwren shows the names and asks first.
- To get a deleted project back, open the Windows Recycle Bin, right-click the folder and choose **Restore**.
- To open a project that someone sent you, press **Open a shared project**, or double-click the `.voltwren` file in Windows.

## The workspace

The workspace opens when you open a project.

### The top bar

| Button | What it does |
|---|---|
| **Home** | Saves and closes the project, and goes to your list of projects |
| **Run** | Builds the program and runs it in the simulator |
| **Step** | Runs it one line at a time, in the simulator |
| **Stop** or **Cancel** | Takes the place of **Run** while something is going on |
| **Upload** | Builds the program and puts it on the board |
| The port list | Appears when a board is plugged in. Choose which one to use |
| **Check board** | Checks the cable, the driver and the board |
| **Why isn't it working?** | Checks the board, code and wiring, and says what to fix first |
| **Search** | The same as **Ctrl+K** |
| **More** | Everything else. See [the More menu](#the-more-menu) |

The line under the bar says what Voltwren is doing.

### The left side

The top half is the editor. Each file has its own button, and **Add file** makes another. The bottom half has two views:

- **Serial monitor** shows what your program prints, and lets you type to it.
- **Build messages** shows what the build and upload tools say.

### The tabs on the right

| Tab | When it is there | What it is for |
|---|---|---|
| **Build it yourself** | In a tutorial | The steps, one at a time |
| **Lesson** | In a lesson | Explains the code, and checks your work |
| **Bench** | Always | The simulated board and parts, current, multimeter and graph |
| **Wiring** | Always | The parts, their pins, the checks and the diagram |
| **Wire it up** | Always | Building on a breadboard, step by step |
| **Why isn't it working?** | After you press that button | What Voltwren checked and found |
| **Lights** | With a colour strip in the wiring | The light show designer |
| **Libraries** | In C++ projects | Code that other people wrote |
| **Two boards** | When an ESP32 project uses `talk.h` | Running two boards together |
| **Wireless** | When an ESP32 project uses `wireless.h` | Uploading over Wi-Fi |
| **Notes** | Always | Your words about the project. They go with it when you share it |
| **History** | Always | Earlier versions |
| **Log** | Always | The invention log. It is never shared |
| **Help** | Always | Help beside your code. **Read the manual** opens this manual there |

A red number on the **Wiring** tab counts the things to fix there.

### The More menu

![The More menu, open over the workspace.](images/menu.png)

| Choice | What it does |
|---|---|
| **Share…** | Saves the project as one file to send. See [Share a project](10-keep-and-share.md#share-a-project) |
| **Back up now** | Makes a locked backup of this project. See [Back up](10-keep-and-share.md#back-up) |
| **Copy for** another board**…** | Makes a new project with the same code for that board. C++ only |
| **Tidy the code** | Lines the code up neatly. C++ only |
| **Upload over Wi-Fi…** | ESP32 boards in C++. See [Upload over Wi-Fi](08-wireless-and-lights.md#upload-over-wi-fi) |
| **Two boards talking…** | ESP32 boards in C++. See [Make two boards talk](08-wireless-and-lights.md#make-two-boards-talk) |
| **Design a light show…** | Paints a pattern for a colour strip. See [Design a light show](08-wireless-and-lights.md#design-a-light-show) |
| **Go back to the last version that worked** | Undoes changes that broke the project. See [Go back to an earlier version](04-code.md#go-back-to-an-earlier-version) |
| **Print a build sheet…** | Parts, wires, diagram, sums and code on paper |
| **Send to KiCad…** | Saves the wiring as a starting point for a circuit board. See [Start a circuit board in KiCad](05-wiring.md#start-a-circuit-board-in-kicad) |
| **Print the code…** | The code alone |
| **Open terminal here** | Opens Windows PowerShell in the project's folder |
| **Settings** | Opens the Settings page |
| **Delete…** | Moves the project to the Recycle Bin |

You never need the terminal. Commands you type there act on your real files, and Voltwren doesn't check them.

## Keyboard shortcuts

| Keys | What they do |
|---|---|
| **Ctrl+K** | Search everything |
| **Ctrl+Enter** | Run in the simulator |
| **Ctrl+Shift+Enter** | Upload to the board |
| **F10** | Start running one line at a time, then run the next line |
| **Esc** | Stop |
| **Ctrl+S** | Save now |
| **F1** | Explain the line at the cursor |
| **Ctrl+Space** | Suggest a word |
| **Ctrl+/** | Turn lines into comments, or back |
| **Alt+Shift+F** | Tidy the code (C++ only) |
| **Ctrl+F** | Find |
| **Ctrl+Z**, **Ctrl+Y** | Undo, redo |

Apart from **Ctrl+K**, use these with the cursor in the editor. There, **Tab** moves text in. To leave the editor with the keyboard, press **Esc**, then **Tab**.

## Make it easier to read

Open **Settings**. Under **How it looks** you can change:

- **Colours**: the same as Windows, light or dark
- **Text size**: 80% to 200%
- OpenDyslexic, a font that some people with dyslexia prefer
- more space between lines, words and letters
- a line pattern on each wire as well as a colour. This is on from the start
- less movement on the screen

![The Settings page, with the choices for how Voltwren looks, and Secrets and Backup below.](images/settings.png)

Next: [4. Write code](04-code.md)
