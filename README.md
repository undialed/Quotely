<div align="center">

<img src="extension/icons/icon-128.png" width="96" height="96" alt="Quotely icon">

# Quotely

**Add the article you're reading to the class news chronicle with one shortcut.**

A Chrome extension and a small Google Apps Script web app for a class news chronicle kept in Google Docs.

![Version](https://img.shields.io/badge/version-1.1.1-3E5889)
![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-3E5889?logo=googlechrome&logoColor=white)
![Apps Script](https://img.shields.io/badge/Google-Apps%20Script-EF6A45?logo=google&logoColor=white)
![Claude](https://img.shields.io/badge/summaries-Claude-EF6A45)
![No build step](https://img.shields.io/badge/build-none-1F2B45)

[Features](#features) · [How it works](#how-it-works) · [Install](#install-the-extension) · [Set up the web app](#set-up-the-web-app) · [Development](#development) · [Limits](#limits-worth-knowing)

<img src="assets/readme-welcome.jpg" width="49%" alt="The welcome screen: a glowing ivory Quotely on a blue-to-orange gradient"> <img src="assets/readme-tour.jpg" width="49%" alt="The welcome tour: a drawn browser with the headline outlined and a step box that says Open a news article">

</div>

## Features

- **One shortcut adds the article you're reading to the chronicle doc.** It goes under today's date, in the section you pick, in the same format the class already uses: the title as a blue link, then the source in brackets, like `Senate advances funding bill (The Guardian)`.
- **Hover summaries.** The chronicle website shows every headline in the doc. Hovering over one shows a 2–3 sentence note written by Claude.
- **Daily summary.** Each day gets a one-paragraph summary of the main stories.
- **A welcome tour on first run.** A short drawn demo, then it points at where Quotely sits in your browser.
- **Your own keys.** Each student can change the shortcuts from the extension.

| Shortcut | Section |
|---|---|
| `Alt+Shift+1` (Mac: `Option+Shift+1`) | International |
| `Alt+Shift+2` | National |
| `Alt+Shift+3` | Local / State |

Press the shortcut **on the article's tab**, not in the chronicle doc. The extension reads the tab in front of you, takes the headline from the page, and writes it into the doc as a link to that page. You don't paste anything. On a Google Docs, Drive or search page it refuses and tells you to switch to the article.

<details>
<summary><b>Changing the shortcuts</b></summary>

Each student can pick their own keys in the extension: click its icon, press **Change shortcuts**, click the pencil next to a section and press the new keys (Esc cancels; Delete goes back to Chrome's keys). Chrome doesn't let extensions change their own shortcuts, so Quotely listens for these keys itself with a small script on web pages (`extension/keys.js`). That needs the same optional permission as Link previews, which Chrome asks for the first time; it doesn't work on Chrome's own pages or PDFs. Keys can also be changed at `chrome://extensions/shortcuts`.

</details>

<details>
<summary><b>Link previews (Arc, Ardia)</b></summary>

Browsers like Ardia and Arc can open a link in a preview on top of the page (for example, clicking a link in the chronicle doc). Chrome sends the shortcut to the page underneath, so by default the extension refuses it there. Turn on **Link previews** in the extension's settings once (Chrome asks for permission to read websites; it's optional and off by default). After that, pressing a shortcut on a Google or search page adds the article in the preview open on top of it. The extension only picks a tab opened from that page that is on screen, so a link opened in a background tab is never added by mistake.

</details>

## How it works

```
Chrome extension ──(title, link, section, class code)──▶ Apps Script web app ──▶ Google Doc
        │                                                     │
        └──(article text, for the note)──▶ Claude API ◀───────┘──▶ Summaries spreadsheet
                                                              │
                         Chronicle website (served by the same web app) ◀── reads the doc
```

<details>
<summary><b>Details: who writes to the doc, speed, and how notes are made</b></summary>

- **The web app runs as the person who deploys it**, so only that person needs edit access to the doc. Every addition shows up in the doc's version history under that person's name.
- **Each article is checked against today's block first.** If the link is already there, nothing is added.
- **The web app reads only the newest days.** It uses Apps Script's DocumentApp, which opens this doc in about 3 seconds; the Google Docs API takes 20 to 40 seconds on a doc this long. Adding an article takes about 4 to 8 seconds from the shortcut to the doc.
- **New lines are added with DocumentApp too,** which edits the paragraphs it read rather than character positions, so a classmate typing at the same moment shouldn't shift where the line lands. (This hasn't been tested with two people editing at once.) They copy the line spacing of the lines around them and use the class's link style: blue, underlined, 12 pt.
- **If today's date isn't in the doc yet, the first article of the day creates it.** The new block goes above yesterday's, under the month heading, with International, National and Local / State sections. The section names are copied from the newest day.
- **Notes are written once, then shared.** Each one is saved in a spreadsheet and shown to everyone.
- **Extension notes come from the full article.** The extension sends the text from the student's own browser, so this works on sites the student is signed in to.
- **Links added by hand are fetched by the web app.** When a site blocks that, the note is based on the headline only and says so.

</details>

## Install the extension

For each student:

1. Clone this repo, or get the `extension` folder from whoever set it up.
2. Open `chrome://extensions`, turn on **Developer mode** (top right), click **Load unpacked** and choose the `extension` folder.
3. Pin it, click its icon, and enter the **web app link** and **class code**. **Save and test** confirms the connection by showing the doc's name.

### The welcome tour

The welcome tour opens once, the first time the icon is clicked. "Welcome to Quotely" lights up on the gradient; **Get started** then plays a short drawn demo, one step at a time: open an article, press the section's shortcut, see the message on the page, and find the headline in the doc. It ends by pointing at where Quotely sits in your browser. It reads the window's shape to tell a toolbar browser (Chrome, Edge, Brave) from a sidebar one (Arc, Ardia) and points at the right spot, and it checks whether Quotely is pinned. Next, Back and the arrow keys work at any time; Esc or **Skip** closes it. With the system's reduce-motion setting on, everything cross-fades instead of moving.

### How to use

After the tour, clicking the icon shows **How to use**: a short demo video (`extension/media/demo.webm`), three steps, and the shortcut for each section. The demo was staged with the real extension, a made-up article and a stand-in doc, so it shows no real class data. To use your own screen recording instead, save it as `extension/media/demo.webm` (WebM, 16:10, about 792×496). Adding is done only with the shortcuts.

## Set up the web app

One person does this once; it takes about 10 minutes.

### 1. Create the Apps Script project

1. Go to <https://script.google.com> and click **New project**. Name it "Quotely".
2. Create one file in the editor for each file in [`apps-script/`](apps-script/), with the same name, and paste in its contents:
   - `Code.gs`, `Core.gs`, `Store.gs` and `Claude.gs`, pasting from the `.js` file with the same name
   - `Index.html`, created with **+ > HTML**
3. Open **Project Settings** (the gear) and tick **Show "appsscript.json" manifest file in editor**. Then replace `appsscript.json` with [`apps-script/appsscript.json`](apps-script/appsscript.json). This sets the time zone to Pacific, which decides what "today" is. (It also turns on the Google Docs API service, which the app no longer needs for adding articles; it is kept for checking the doc while testing.)

   If you use [clasp](https://github.com/google/clasp), `clasp create --type standalone --rootDir apps-script` followed by `clasp push` does steps 2 and 3 for you.

### 2. Add the settings

In **Project Settings > Script properties**, add:

| Property | Value |
|---|---|
| `DOC_ID` | The long ID in the chronicle doc's link: `docs.google.com/document/d/`**`THIS_PART`**`/edit` |
| `ANTHROPIC_API_KEY` | A Claude API key from <https://platform.claude.com>. Leave it out to run without summaries. |

**Test on a copy first.** Make a copy of the doc and put the copy's ID in `DOC_ID`. When it works, change the ID to the real doc.

### 3. Run setup

In the editor, choose `setup` from the function menu and click **Run**. Approve the permissions it asks for. The log shows:

- the doc's name and its newest day, which confirms the app can read the doc
- the **class code**, which goes into the extension
- a link to the summaries spreadsheet it created

### 4. Deploy the web app

Click **Deploy > New deployment > Web app**:

- **Execute as:** Me
- **Who has access:** Anyone

Copy the **Web app URL**, the one ending in `/exec`. It's both the website link and the link the extension needs.

> **If the school account doesn't offer "Anyone":** Google Workspace admins sometimes restrict it. Pick "Anyone within" your school's organization instead. The extension sends the browser's Google sign-in with each request, so it should work for classmates signed in with their school account. This setup hasn't been tested, so check **Save and test** in the extension first. If that fails, deploy the web app from a personal Google account that has edit access to the doc.

**After changing the code later,** use **Deploy > Manage deployments > Edit > New version**. That keeps the same link.

## Project structure

```
Quotely/
├── extension/        Chrome extension (Manifest V3, no build step)
│   ├── background.js   shortcuts, talking to the web app, opening the tour
│   ├── popup.*         the window that opens from the icon
│   ├── welcome.*       the first-run tour
│   ├── keys.js         listens for custom shortcuts on pages
│   ├── page.js         the confirmation shown on the article
│   └── media/demo.webm the How to use video
├── apps-script/      web app: adds lines to the doc, notes, Claude summaries, the website
├── shared/           color palettes (palettes.json)
├── tools/            sync-palettes.mjs copies the palettes into the extension and website
├── tests/            Node tests for the web app logic and source names
├── store/            Chrome Web Store text and images
└── docs/             the design brief
```

## Development

### Tests

Runs with plain Node (checked on Node 24); there are no packages to install.

```sh
node tests/apps-script.test.js     # web app logic with fake Google services
node tests/sources.test.mjs        # source names, title and link clean-up
```

To check the parser against a real export of the doc, pass it in with `DOC_JSON=path/to/doc.json node tests/apps-script.test.js`. The file should be a Docs API `documents.get` response containing `revisionId` and `body`.

### Updating the extension

Raise `version` in `extension/manifest.json`, zip the `extension/` folder, and upload it under **Package** in the Chrome Web Store developer dashboard. Each update is reviewed again.

## Design

The site and the extension use the "Clay" soft brutalist design system from [`docs/design-prompt.md`](docs/design-prompt.md), and offer seven palettes. Each palette has five colors: paper, slab, ink, accent and signal. The default on both is **French Blue**: a French blue to burnt coral gradient behind chalk cards, with navy text and French blue buttons (burnt coral in dark mode). The icon, also used as the website logo, is a quote mark filled with the French blue to burnt coral gradient on an off-white tile. The app's name is set in ivory Instrument Serif with a soft white glow that brightens when the pointer is over it, matching the welcome screen. All text is set in Instrument Serif, bundled in `extension/fonts/` for the extension (including the confirmation note on article pages) and loaded from Google Fonts on the website.

<details>
<summary><b>The seven palettes</b></summary>

| Palette | Paper | Slab | Ink | Accent | Signal |
|---|---|---|---|---|---|
| French Blue (default) | gradient `#3E5889` → `#EF6A45` | `#F4F1ED` | `#1F2B45` | `#F7B9A6` | `#EF6A45` |
| Terracotta | `#F4EDDE` | `#FBF8F1` | `#28282A` | `#E8B5AA` | `#A54E46` |
| Clay | `#EADFD4` | `#FBF7F2` | `#2A1E17` | `#F2C46D` | `#C9644A` |
| Sage | `#DDE1D3` | `#F8F9F3` | `#1E2A22` | `#E9B949` | `#B8583A` |
| Harbor | `#D8DEE4` | `#F7F9FB` | `#17212C` | `#F2B872` | `#C0574A` |
| Plum | `#E9DDE0` | `#FCF7F8` | `#2A1823` | `#F4C76A` | `#B94E5C` |
| Newsprint | `#E4E1D9` | `#FAF9F5` | `#1D1C1A` | `#EDC55B` | `#C2412D` |

</details>

- **Switching palettes:** pick one on the website's **Colors** page or in the extension's settings.
- **Dark versions:** every palette has one, and both modes are checked for WCAG contrast.
- **Editing palettes:** the colors live in [`shared/palettes.json`](shared/palettes.json). After editing, run `node tools/sync-palettes.mjs` to copy them into the website and the extension.

## Limits worth knowing

- **Hover notes appear on the chronicle website, not inside Google Docs.** Google Docs has no way for an app to add custom pop-ups to its links.
- **The doc's format matters.** The app finds days by headings like `Friday, December 11, 2026` (extra words before them are fine) and sections by bold labels ending in a colon. Renaming "International:" to something else still works as long as it contains "International".
- **The website can fail for the person who deployed it if their browser is signed in to more than one Google account.** Google shows "Sorry, unable to open the file at this time." Open the site in a window signed in to only that account, or in a private window. Classmates and visitors aren't affected; the site was checked in a browser with no Google sign-in.
- **Notes are written by an AI model.** They can be wrong, so check anything important against the article.
- **Cost.** Each note is one Claude Opus 5.5 request at low effort, a fraction of a cent to a couple of cents depending on article length. Notes and day summaries are saved, so each article is summarized once.

## Chrome Web Store

- **Listing:** an **Unlisted** item (only people with the link can find it), item ID `cggaempghljphbpebjpelknbecknejea`, at https://chromewebstore.google.com/detail/cggaempghljphbpebjpelknbecknejea. It publishes automatically once Google approves it.
- **Versions:** 1.1.0 was submitted for review on December 14, 2026. 1.1.1 (the welcome tour and motion polish) goes up after 1.1.0's review is done.
- **Privacy policy:** served by the web app at `…/exec?page=privacy` (from `apps-script/Privacy.html`, generated from `store/privacy-policy.md`).
- **Store materials:** everything pasted into the store form is in [`store/LISTING.md`](store/LISTING.md); the images are in `store/`. Upload packages are built from `extension/` and aren't kept in the repo.

## Credits

- Quote icon shape from [Lucide](https://lucide.dev), ISC license (`extension/LICENSE-lucide.txt`).
- [Instrument Serif](https://github.com/Instrument/instrument-serif), SIL Open Font License (`extension/fonts/OFL-instrument-serif.txt`).
- Summaries and notes written by [Claude](https://www.anthropic.com/claude).
