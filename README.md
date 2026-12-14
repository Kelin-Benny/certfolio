# CertFolio

A portfolio site for showing off your certifications and badges, and for keeping track of them.
It is plain HTML, CSS and JavaScript: there is no build step and no backend.

## Run it

Double-click `index.html` to open it, or serve the folder so that `data.json` publishing works:

```bash
python -m http.server 8000   # then open http://localhost:8000
```

## Use it

- **Manage** (or press `M`) switches on edit mode.
  - Click **Add** or press `N` to create an entry. You can upload an image or a PDF (the first page is used).
  - Use the ‹ › buttons on a card to move it left or right.
  - ★ marks an entry as featured, ✎ edits it, and 🗑 deletes it (you can undo a delete).
  - Click your name or headline to edit them in place.
- **Showcase** is the default view. Click a card to see its full details and step through entries with ← →.
  Press `/` to search. You can filter by type, status, or skill, or click a stat tile.
- A notice appears when a credential expires within 60 days.

Your data is saved in your browser (localStorage). Use **⋯ → Export backup** often, and
**Import** to restore it or move it to another browser.

## How the code is organised

Everything is in three files: `index.html` (the page layout), `styles.css` (the look) and `app.js` (the behaviour).
`app.js` is split into numbered sections. The main idea: all your information is in one `data` object.
When something changes, the code updates `data`, calls `save()`, then calls `render()` to redraw the page.

## Publish it

1. Choose **⋯ → Export for publishing**. This downloads `data.json`.
2. Put `data.json` next to `index.html` and host the folder on a static host such as GitHub Pages, Netlify or Vercel.
3. Visitors see a read-only showcase. To edit locally against that file, open `index.html?edit`.

Tip: uploaded images are stored inside the data. To keep `data.json` small, use image URLs, for example from your Credly or issuer pages.
