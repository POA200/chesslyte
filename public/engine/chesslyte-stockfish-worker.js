/*
 * Chesslyte Stockfish worker bootstrap.
 *
 * Loads the bundled Stockfish WebAssembly engine after checking that the WASM
 * asset is reachable, and reports startup failures back to the main thread as
 * structured messages so the UI can show an error state immediately instead of
 * waiting for the initialization timeout.
 *
 * The worker URL must include the engine's WASM path as a hash fragment:
 *   /engine/chesslyte-stockfish-worker.js#/engine/stockfish-19-lite-single.wasm
 */
(function () {
  var WASM_URL = "/engine/stockfish-19-lite-single.wasm";
  var ENGINE_URL = "/engine/stockfish-19-lite-single.js";

  var queuedMessages = [];
  var buffering = true;
  var bufferListener = function (event) {
    if (buffering) queuedMessages.push(event.data);
  };
  self.addEventListener("message", bufferListener);

  function reportError(error) {
    var message =
      error && error.message
        ? error.message
        : String(error || "Stockfish failed to start.");
    try {
      self.postMessage({ __chesslyteEngineError: true, message: message });
    } catch (_error) {
      // The worker may already be closing.
    }
  }

  self.addEventListener("error", function (event) {
    reportError(
      event.error ||
        new Error(event.message || "The Stockfish worker crashed."),
    );
  });
  self.addEventListener("unhandledrejection", function (event) {
    reportError(
      event.reason || new Error("The Stockfish worker failed to start."),
    );
  });

  fetch(WASM_URL, { method: "HEAD" })
    .then(function (response) {
      if (!response.ok) {
        throw new Error(
          "Stockfish WASM failed to load (HTTP " + response.status + ").",
        );
      }
      self.importScripts(ENGINE_URL);
      buffering = false;
      self.removeEventListener("message", bufferListener);
      var handler = self.onmessage;
      for (var index = 0; index < queuedMessages.length; index += 1) {
        if (typeof handler === "function") {
          handler({ data: queuedMessages[index] });
        }
      }
      queuedMessages = [];
    })
    .catch(function (error) {
      reportError(error);
    });
})();
