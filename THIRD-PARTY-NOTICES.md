# Third-party components

- Tesseract.js 7.0.0, Apache License 2.0. Upstream: https://github.com/naptha/tesseract.js. The browser and worker distributions are bundled unmodified; license and bundler notices are in vendor/ocr/.
- Tesseract.js-core 7.0.0, Apache License 2.0. Upstream: https://github.com/naptha/tesseract.js-core. Generic LSTM and SIMD LSTM WebAssembly builds and JavaScript loaders are bundled unmodified. License: vendor/ocr/Tesseract-core-LICENSE.txt.
- English tessdata_fast recognition model, distributed with Debian tesseract-ocr-eng, Apache License 2.0. Upstream: https://github.com/tesseract-ocr/tessdata_fast. The traineddata is gzip-compressed without changes to its contents. Copyright and license notice: vendor/ocr/lang/LICENSE-and-COPYRIGHT.txt. The full Apache license text is also included in vendor/ocr/Tesseract-core-LICENSE.txt.
- Inter, Roboto, Lato and Open Sans fonts are included with their respective license notices in fonts/.

The editor loads these files from the same host serving the application. No third-party CDN is required.
