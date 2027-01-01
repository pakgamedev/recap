# PakGameDev recap

The yearly recap of Pakistani game development, at `pakgamedev.com/recap/`.

Each year has its own address, such as `pakgamedev.com/recap/2026/`. The plain `/recap/` address opens the newest year.

## Edit a recap

You need Python 3 and a browser. There is nothing to install.

```bash
python3 recap.py
```

This opens the editor at `http://127.0.0.1:8026/`. It runs only on your computer and saves as you type. Use `--port` to pick another port and `--no-open` to keep the browser closed.

In the editor you can change the text, numbers, games and order of the slides, hide slides, and change the look. **Page** shows the finished web page on a computer or a phone.

## Publish

1. Press **Publish** in the editor. It draws every slide image and writes the finished page to `docs/<year>/`.
2. Check it at `http://127.0.0.1:8026/recap/`.
3. Commit and push. GitHub Pages serves the `docs` folder of the `main` branch.

Publish does not put anything online by itself.

## Start a new year

Choose **Start 2027** in the year menu at the top of the editor. The new year keeps the look of the last one.

Publishing a year changes only that year's folder, plus `docs/index.html` and `docs/years.json`, which list the years. Older pages carry their own copies of their styles, fonts and images, so later changes to the editor do not affect them.

If you change the name in a slide's address after publishing, links people already shared to that slide stop working.

## Folders

| Path | What it holds |
|------|------|
| `recap.py` | The local server behind the editor |
| `editor/` | The editor, slide drawing and styles |
| `editor/page/` | The styles and script of the public page |
| `years/<year>/` | The text, settings and images you edit |
| `docs/` | The published site. Publish writes this, so do not edit it by hand |

## Credits

- Fonts are under the SIL Open Font License. The licences are in `editor/fonts/licenses/`.
- Icons are from [Lucide](https://lucide.dev) (ISC licence) and [Simple Icons](https://simpleicons.org) (CC0).
- QR codes use [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) by Kazuhiko Arase (MIT licence).
- Game names and artwork belong to their developers.
