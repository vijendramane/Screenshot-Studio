# Browser edition validation

The editor was converted from Screenshot Studio 5 without the Python server or native Tesseract CLI. The user-provided test screenshots are excluded from this repository.

| Test | Result |
|---|---|
| Browser OCR application bundle | Tesseract.js 7 browser distribution loaded successfully |
| SIMD WebAssembly worker | Actual browser worker bundle executed with local SIMD LSTM WASM and English model |
| Generic WebAssembly fallback | Actual browser worker bundle executed with local scalar LSTM WASM and English model |
| GitHub Pages-style path | All assets resolved under /Screenshot-Studio/ on a static file server |
| Network behavior | OCR worker fetched only same-origin static assets using GET; image recognition passed bytes to the worker in memory |
| Dark-theme small-text screenshot | All 12 metadata tokens detected, including 4.6k, Version, 10, minutes and ago |
| Scan small text | Recovered all 12 tokens after simulating missed OCR regions, retaining existing edited pixels |
| Full screenshot | 103 detected regions; target values and both project names recognized |
| Image edits | After numeric edits, no pixels outside the two selected number regions changed |
| Compare original | Original and edited canvas pixels matched expected snapshots |
| Static asset serving | HTML, CSS, JavaScript, worker, WebAssembly, model and font assets accessible at nested project URL |

The tests ran the actual bundled browser worker JavaScript and WebAssembly via a browser-API harness backed by Node worker threads, using a native Canvas renderer and a local static HTTP server. This is more than a mocked OCR test, but is not a full Chrome/Safari UI test. A browser binary was unavailable in the executor. Full interactive macOS testing, live GitHub Pages deployment, and exact identification of arbitrary rasterized fonts remain unverified.
