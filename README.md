# Snaply

Privacy-first browser screenshot editor with OCR-powered text replacement, intelligent font matching, background reconstruction, and precise pixel editing.

## Features
 
- Drop an image or .ssproject anywhere in the window. Switch between Detected text and Changes to scroll each list. Changes show the most recently added items first.

- Automatic word and line detection using Tesseract.js and WebAssembly.
- Enhanced multi-resolution and dark-mode OCR, with a dedicated Small text tool.
- Click-to-edit text and numeric values, per-word typography matching, original-position preservation and original glyph reuse where compatible.
- Editable font, size, color, spacing, baseline and imported font files.
- Search, replace matching words, undo/redo, original comparison, individual restore and project save/reopen.
- PNG export with an EDITED MOCKUP footer.

All recognition and image editing run on the user's device in the browser. The static site serves application code, fonts, the OCR worker, WebAssembly and English language model. Images and editable project files are never sent to an OCR server. The optional browser cache contains the OCR language model only.

## Deploy to GitHub Pages
 
**Existing site** — Copy the extracted files into your existing repository root and commit to its Pages branch. The current repository name and URL can stay unchanged. Keep your .git directory. The following instructions are for new repositories.


This directory is a complete static website. There is no build step, Python API, Node server, subscription, or environment variable.

1. Create an **empty** public GitHub repository named `Snaply` (or use an approved organization repository). Do not upload any company screenshots or project files.
2. Place the contents of this directory at the repository root, including `index.html`, `.nojekyll`, `vendor/`, and `fonts/`.
3. Push to the `main` branch.
4. In GitHub, go to **Settings → Pages → Build and deployment**.
5. Choose **Deploy from a branch**, branch **main**, folder **/ (root)**, and save.
6. Open the published project URL, normally `https://<account>.github.io/Snaply/`.

For an existing empty repository, use these commands from the extracted project directory:

```bash
git init -b main
git add .
git commit -m "Add browser-based Snaply"
git remote add origin https://github.com/<account>/Snaply.git
git push -u origin main
```

Use your actual account name in the remote URL. If you prefer GitHub CLI, authenticate on your own computer and use `gh repo create Snaply --public --source=. --remote=origin --push` after committing, instead of adding a remote manually.

A public GitHub Pages website is accessible to anyone with its URL. If access must be restricted to employees, arrange an approved internal hosting or access-control solution.

## Local development

To preview without publishing, run a static file server in this directory:

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000/` in a recent browser. Python is only an optional development file server. The published editor needs no Python installed. Do not double-click index.html as a file URL, because browsers restrict Web Workers and loading WebAssembly in that context.

## Usage

Upload, paste or drag in an image. Wait for the OCR engine to initialize and detect text. Select a word or number, type the replacement and press Enter. Click **Small text** and drag around a missed area to run an enlarged, contrast-enhanced scan. Fine-tune typography or import the actual font when known. Save a local `.ssproject` project to reopen later, or export the labelled PNG.

The first visit downloads a few megabytes of static OCR assets. Subsequent scans reuse the local worker. Initial download and recognition speed depend on browser and device. English OCR is included. Exact source font identity cannot always be determined from raster pixels. OCR and font matches may need manual correction.

## Technology

HTML, CSS, JavaScript, Canvas, Tesseract.js 7.0.0, WebAssembly, Web Workers, English tessdata_fast and local project files.

See THIRD-PARTY-NOTICES.md for dependency licenses and TEST-REPORT.md for validation details.

## Number spacing and appearance

Leave **Typography → Lock original width** off to move the next words left or right as a number changes width. Select the number alone. Snaply moves adjacent detected text on the same row as a group, preserving its original pixels. Large gaps and separators end a group. A narrow area may require horizontal compression. Check Compare before export. Complex backgrounds, missed words, and tightly spaced columns can affect the result. This feature does not wrap paragraphs.

The moon switches themes. The split-panel button toggles compact inline editing. Use the full inspector for typography and matching controls. Command/Ctrl + F searches the detected list. Older Screenshot Studio .ssproject files retain their original format.
