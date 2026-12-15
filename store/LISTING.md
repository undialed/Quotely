# Chrome Web Store submission: what to paste where

**Version 1.1.0 (update):** open the existing item at https://chrome.google.com/webstore/devconsole → **Package** → **Upload new package**, and choose `store/quotely-1.1.0.zip`. Then replace the screenshots and promo tile on the Store listing tab with the files below, check the text, and **Submit for review**.

(Version 1.0.0 was first uploaded as `store/news-chronicle-1.0.0.zip` through **New item**.)

## Store listing tab

**Description**

```
Quotely is for a class that keeps a shared news chronicle in Google Docs.

Press a shortcut on any news article and it's added to the class doc under today's date, in the right section, as a linked headline with the source in brackets. Nobody has to copy and paste links or fix the formatting.

• Option+Shift+1 (Windows: Alt+Shift+1): International
• Option+Shift+2: National
• Option+Shift+3: Local / State

Click the extension icon for a short how-to video and your shortcuts. To pick different keys, press Change shortcuts and use the pencil next to a section. The class site shows a summary of each day and a short note on every headline when you hover over it. Claude writes the summaries.

You need the web app link and class code from your class organizer to set it up.
```

**Category:** Education (or Productivity)

**Language:** English

**Graphic assets**

- Store icon (128×128): `extension/icons/icon-128.png`
- Screenshots (1280×800), in this order:
  1. `store/screenshot-1-shortcut.png`
  2. `store/screenshot-2-popup.png`
  3. `store/screenshot-3-site.png`
- Small promo tile (440×280): `store/promo-small-440x280.png`

## Privacy practices tab

**Single purpose**

```
Adds the news article in the current tab to a class's shared news chronicle (a Google Doc) as a linked headline.
```

**Permission justifications**

| Permission | Paste this |
|---|---|
| activeTab | `Reads the title, address and text of the tab the user is on, only when they press one of the extension's shortcuts, so that article can be added to the class doc.` |
| scripting | `Runs a one-time script in the active tab, after the user presses a shortcut, to read the article's headline and text and to show a small "Added" confirmation on the page. If the user sets their own shortcut keys in the popup, it also registers a small content script that listens for those keys (see the optional host permission).` |
| storage | `Saves the user's settings (web app link, class code, color choice, whether they have seen the welcome tour, and their own shortcut keys if they set any). While the browser is open, it also keeps the ID numbers of the last 20 tabs (not their addresses) so a shortcut can find a link preview opened from the current page.` |
| Optional host permission (all http and https sites) | `Off unless the user turns on "Link previews" in settings. Some browsers (Ardia, Arc) open links in a preview tab on top of the page, and Chrome sends the shortcut to the page underneath. With this on, when the shortcut is pressed on a Google or search page, the extension finds the preview opened from that page and reads its article, the same way activeTab reads the current tab. It reads no other pages. The same permission is used if the user sets their own shortcut keys with the pencils in the popup: Chrome doesn't let extensions change their own shortcuts, so a small content script listens on web pages for key presses held with Ctrl, Alt/Option or Command, compares them with the user's keys, and reads nothing else. It only runs while the user has their own keys set.` |
| Host permission (script.google.com, script.googleusercontent.com) | `The extension sends the article to the class's Google Apps Script web app, which writes it into the class's Google Doc. Apps Script answers from script.googleusercontent.com.` |

**Remote code:** No, I am not using remote code.

**Data usage:** tick **Website content** only (the article's title, address and text, sent when the user adds an article). Leave everything else unticked. Then tick all three certifications:
- I do not sell or transfer user data to third parties, apart from the approved use cases
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL:** `https://script.google.com/macros/s/<your-deployment-id>/exec?page=privacy` (served by the class web app from `apps-script/Privacy.html`).

## Distribution tab

**Visibility:** Unlisted. Only people with the link can find and install it.
