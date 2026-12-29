# Bundled Stockfish WebAssembly engine

Chesslyte ships the single-threaded, lite Stockfish 19 WebAssembly build so
that analysis runs entirely in the browser without a native engine server.

| Item | Value |
| --- | --- |
| Engine | Stockfish 19 (official Stockfish, WebAssembly build by Stockfish.js) |
| Build | `lite-single` (single-threaded, small NNUE net) |
| Release | `v19.0.2` — <https://github.com/nmrugg/stockfish.js/releases/tag/v19.0.2> |
| Files | `stockfish-19-lite-single.js`, `stockfish-19-lite-single.wasm` |
| License | GNU GPL v3 — see `Stockfish-Copying.txt` |

Checksums (SHA-256):

```text
2ecba87750dc4dbd47085c1975610980f0cedba87ebab2e47a91f43ba5c3404c  stockfish-19-lite-single.js
ee4f115bdb2d32cadf96cada104a05b5ec257d7ad6f57582190b49bc71f096de  stockfish-19-lite-single.wasm
```

The engine is loaded by `src/modules/engine/stockfish-client.ts` through the
small bootstrap `chesslyte-stockfish-worker.js`. The bootstrap verifies that the
WASM asset is reachable, loads `stockfish-19-lite-single.js`, and reports
startup failures back to the UI as structured error messages.

The worker URL includes the WASM path as a hash fragment because the
Stockfish.js build resolves its `.wasm` file relative to `self.location`.

## Why the lite build?

The full build is roughly 94 MB and requires cross-origin isolation
(`SharedArrayBuffer`) for threading. The lite single-threaded build is about
1.8 MB, works on desktop and mobile browsers without special headers, and is
still far stronger than human play while remaining fast enough for interactive
analysis.

## Updating

1. Download the newer `stockfish-<version>-lite-single.js` and `.wasm` release
   assets from <https://github.com/nmrugg/stockfish.js/releases>.
2. Replace both files with the same basename (`stockfish-19-lite-single`).
3. Update the file name and checksums in this README and in
   `src/modules/engine/stockfish-client.ts` if the basename changes.
