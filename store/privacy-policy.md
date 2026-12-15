# Quotely: privacy policy

_Last updated: December 13, 2026_

Quotely is a Chrome extension for one class's shared news chronicle, a Google Doc where students post the articles they read. This policy covers what the extension handles and where that information goes.

## What the extension reads, and when

The extension reads a web page only when you ask it to: when you press one of its shortcuts. Unless you set your own shortcuts (see below), it never runs on pages you visit.

When you do, it reads from that one page:

- the page's address (URL)
- the page's title and site name
- up to 20,000 characters of the article's text

**Link previews (optional).** Some browsers open a link in a preview on top of the page. If you turn on **Link previews** in the extension's settings, Chrome asks you to let the extension read websites. With it on, when you press a shortcut or open the extension's window on a Google page or a search page, the extension checks the tabs opened from that page for a preview that is on screen, and reads the article in it the same way. It reads nothing else with this permission, and you can turn it off in settings at any time.

**Your own shortcuts (optional).** If you set your own shortcuts with the pencils in the extension's window, the extension needs the same permission to hear them, because Chrome only lets extensions change their shortcuts on its own settings page. It then runs a small listener on the websites you open. The listener looks only at key presses held with Ctrl, Alt/Option or Command and compares them with your shortcuts. It reads nothing from the page and sends nothing until you press one of your shortcuts; then the article is read and added as above. Turning Link previews off removes the permission, stops the listener and puts Chrome's shortcuts back.

## Where that information goes

1. **The class's web app.** The extension sends the address, title, site name and article text to the class's Google Apps Script web app. The class organizer set up the web app and runs it from their own Google account.
2. **The chronicle Google Doc.** The web app writes the headline, the link and the source name into the class's chronicle doc, which the class shares.
3. **Anthropic's Claude API.** The web app sends the headline, source, link and article text to Anthropic's Claude API, which writes a two-sentence summary. Anthropic handles that request under its own commercial terms and privacy policy.
4. **A summaries spreadsheet.** The web app saves the article's address, headline and summary in a Google Sheet owned by the class organizer, so the class website can show them. **The article text is not saved.**

The extension doesn't send your name, email address, Google account or browsing history anywhere. The doc records which articles were added, but not who added them.

## What is stored in your browser

- **Settings:** the web app link, the class code, your color choice and whether you have seen the welcome tour, kept in Chrome's synced extension storage.
- **Your own shortcuts:** the keys you chose for each section, saved in Chrome's sync storage like your other settings.
- **Recent tab numbers:** while Chrome is open, the ID numbers of your last 20 tabs (not their addresses), so a shortcut can find a link preview. Chrome clears them when it closes.

Removing the extension deletes all of it.

## What is not done

- No analytics, tracking, ads or cookies set by the extension.
- No selling or sharing of data with anyone except the services listed above, and only so the extension can do its job.
- No remote code. All of the extension's code ships inside the extension.

## Contact

Questions about this policy or the chronicle: contact the class organizer who shared the extension with you.
