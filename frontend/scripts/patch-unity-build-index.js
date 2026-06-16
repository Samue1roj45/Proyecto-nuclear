const fs = require('fs');
const path = require('path');

const indexPath = path.resolve(__dirname, '..', 'public', 'unity-build', 'index.html');

if (!fs.existsSync(indexPath)) {
  console.error(`No existe ${indexPath}`);
  process.exit(1);
}

let html = fs.readFileSync(indexPath, 'utf8');

const bridgeCode = `
      // Mision Psicosocial bridge: focus, keyboard input and result forwarding.
      var unityInstanceRef = null;
      var unityInputBridgeInstalled = false;
      var unityKeys = { h: 0, v: 0 };
      var unityKeyState = {};
      var unityMovementTick = 0;
      var unityPendingAttemptPayload = unityReadAttemptPayloadFromUrl();
      var unityAttemptRetryTimer = null;

      function unityReadAttemptPayloadFromUrl() {
        var query = new URLSearchParams(window.location.search);
        var used = query.get("used");
        var max = query.get("max");
        var can = query.get("can");

        if (used !== null && max !== null && can !== null) {
          return used + "," + max + "," + can;
        }

        return null;
      }

      if (typeof window.saveUnityResult !== "function") {
        window.saveUnityResult = function (result) {
          var payload = typeof result === "string" ? JSON.parse(result) : result;

          if (typeof window.updateUnityScores === "function") {
            window.updateUnityScores(payload);
          }

          if (window.parent && window.parent !== window) {
            window.parent.postMessage({ type: "UNITY_RESULT", payload: payload }, "*");
            return;
          }

          console.warn("Mision Psicosocial: resultado Unity generado fuera de Angular; no se guarda para evitar descoordinar usuario e intentos.", payload);
        };
      }

      window.updateUnityScores = function (rawScores) {
        var payload = typeof rawScores === "string" ? JSON.parse(rawScores) : rawScores;

        if (window.parent && window.parent !== window) {
          window.parent.postMessage({ type: "UNITY_SCORE_UPDATE", payload: payload }, "*");
        }
      };

      function unityFocusCanvas() {
        if (!canvas) return;
        canvas.setAttribute("tabindex", "0");
        canvas.focus({ preventScroll: true });
      }

      function unitySendMessage(objectName, methodName, payload) {
        if (!unityInstanceRef || typeof unityInstanceRef.SendMessage !== "function") {
          return false;
        }

        try {
          unityInstanceRef.SendMessage(objectName, methodName, payload || "");
          return true;
        } catch (error) {
          // Unity may not have created the persistent bridge yet on the first frames.
          return false;
        }
      }

      window.syncUnityAttempts = function (payload) {
        unityPendingAttemptPayload = payload || unityPendingAttemptPayload || "0,2,1";
        unityFlushAttemptSync();
      };

      window.addEventListener("message", function (event) {
        if (!event.data || event.data.type !== "UNITY_ATTEMPT_STATE") {
          return;
        }

        window.syncUnityAttempts(event.data.payload);
      });

      function unityFlushAttemptSync() {
        if (!unityPendingAttemptPayload) return false;
        return unitySendMessage("WebGLInputBridge", "SyncAttemptState", unityPendingAttemptPayload);
      }

      function unityStartAttemptSyncRetry() {
        var attempts = 0;

        if (unityAttemptRetryTimer !== null) {
          clearInterval(unityAttemptRetryTimer);
        }

        unityAttemptRetryTimer = setInterval(function () {
          attempts += 1;
          unityFlushAttemptSync();

          if (attempts >= 40) {
            clearInterval(unityAttemptRetryTimer);
            unityAttemptRetryTimer = null;
          }
        }, 500);
      }

      function unityUpdateMovementInput() {
        var horizontal = 0;
        var vertical = 0;

        if (unityKeyState["KeyA"] || unityKeyState["ArrowLeft"]) horizontal -= 1;
        if (unityKeyState["KeyD"] || unityKeyState["ArrowRight"]) horizontal += 1;
        if (unityKeyState["KeyW"] || unityKeyState["ArrowUp"]) vertical += 1;
        if (unityKeyState["KeyS"] || unityKeyState["ArrowDown"]) vertical -= 1;

        unityKeys.h = horizontal;
        unityKeys.v = vertical;
      }

      function unityInstallInputBridge() {
        if (unityInputBridgeInstalled) return;
        unityInputBridgeInstalled = true;

        unityFocusCanvas();
        canvas.addEventListener("click", unityFocusCanvas);
        window.addEventListener("click", unityFocusCanvas);

        window.addEventListener("keydown", function (event) {
          if (["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyE"].indexOf(event.code) === -1) {
            return;
          }

          event.preventDefault();
          unityFocusCanvas();

          if (event.code === "KeyE" && !event.repeat) {
            unitySendMessage("WebGLInputBridge", "TriggerWebInteract", "");
            return;
          }

          unityKeyState[event.code] = true;
          unityUpdateMovementInput();
        }, { passive: false });

        window.addEventListener("keyup", function (event) {
          if (["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].indexOf(event.code) === -1) {
            return;
          }

          event.preventDefault();
          unityKeyState[event.code] = false;
          unityUpdateMovementInput();
        }, { passive: false });

        setInterval(function () {
          if (!unityInstanceRef) return;
          unityMovementTick = (unityMovementTick + 1) % 3;
          var horizontal = unityKeys.h;
          var vertical = unityKeys.v;

          // Unity normalizes movement internally, so smaller values do not reduce speed.
          // A short duty cycle slows WebGL movement without requiring a new Unity build.
          if ((horizontal !== 0 || vertical !== 0) && unityMovementTick !== 0) {
            horizontal = 0;
            vertical = 0;
          }

          unitySendMessage(
            "WebGLInputBridge",
            "SetWebMovementInput",
            horizontal.toFixed(2) + "," + vertical.toFixed(2)
          );
        }, 33);

        console.log("Mision Psicosocial: puente WebGL de teclado instalado.");
      }
`;

const bridgeStart = html.indexOf('      // Mision Psicosocial bridge: focus, keyboard input and result forwarding.');
const bridgeEnd = html.indexOf('      // Shows a temporary message banner', bridgeStart);

if (bridgeStart !== -1 && bridgeEnd !== -1) {
  html = html.slice(0, bridgeStart) + bridgeCode + '\n' + html.slice(bridgeEnd);
} else {
  html = html.replace(
    '      var warningBanner = document.querySelector("#unity-warning");',
    '      var warningBanner = document.querySelector("#unity-warning");\n' + bridgeCode
  );
}

const resultBridgeCode = `

      if (typeof window.saveUnityResult !== "function") {
        window.saveUnityResult = function (result) {
          var payload = typeof result === "string" ? JSON.parse(result) : result;

          if (window.parent && window.parent !== window) {
            window.parent.postMessage({ type: "UNITY_RESULT", payload: payload }, "*");
            return;
          }

          console.warn("Mision Psicosocial: resultado Unity generado fuera de Angular; no se guarda para evitar descoordinar usuario e intentos.", payload);
        };
      }
`;

if (!html.includes('window.saveUnityResult')) {
  html = html.replace('      var unityKeyState = {};\n', '      var unityKeyState = {};\n' + resultBridgeCode);
}

html = html.replace(/<canvas id="unity-canvas"([^>]*)tabindex="-1"([^>]*)><\/canvas>/, '<canvas id="unity-canvas"$1tabindex="0"$2></canvas>');

html = html.replace(
  /canvas\.style\.height = "600px";/,
  'canvas.style.height = "600px";\n        canvas.style.outline = "none";'
);

html = html.replace(
  /loadingBar\.style\.display = "none";(?:\s*\n\s*(?:unityInstanceRef = unityInstance;|window\.unityInstance = unityInstance;|unityInstallInputBridge\(\);|unityStartAttemptSyncRetry\(\);))*/g,
  'loadingBar.style.display = "none";\n                unityInstanceRef = unityInstance;\n                window.unityInstance = unityInstance;\n                unityInstallInputBridge();\n                unityStartAttemptSyncRetry();'
);

fs.writeFileSync(indexPath, html, 'utf8');
console.log(`Unity WebGL index parcheado: ${indexPath}`);
