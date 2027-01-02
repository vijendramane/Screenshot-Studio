# Snaply browser checks

A separate local Chrome test page generated four 32 px Inter sentences, ran the bundled OCR worker, applied individual replacements, and measured the distance between the changed number and the next detected word in source-image pixels.

| Text after the number | Change | Gap before | Gap after | Following text moved |
|---|---|---:|---:|---:|
| open issues today | 4 to 100 | 12 | 12 | +35 |
| open issues today | 100 to 4 | 12 | 12 | −32 |
| pending reviews | 4 to 100 | 13 | 13 | +35 |
| pending reviews | 100 to 4 | 13 | 13 | −33 |

Undo reduced the edit count to three and redo restored four. In a separate SonarQube test, OCR found 103 regions. A change from 51 to 100 was previewed and applied in compact mode. Chrome reported a PNG download. These checks cover a desktop Chrome viewport. They do not guarantee exact font identity or reliable grouping on every screenshot.
