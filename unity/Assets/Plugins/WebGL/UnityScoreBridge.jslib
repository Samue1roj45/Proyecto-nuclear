mergeInto(LibraryManager.library, {
  SaveUnityScoresToBrowser: function (jsonPtr) {
    var json = UTF8ToString(jsonPtr);
    var payload = {};

    try {
      payload = JSON.parse(json);
    } catch (error) {
      console.error("UnityScoreBridge: JSON invalido recibido desde Unity.", error, json);
      return;
    }

    try {
      if (typeof window.updateUnityScores === "function") {
        window.updateUnityScores(payload);
        return;
      }

      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: "UNITY_SCORE_UPDATE", payload: payload }, "*");
      }
    } catch (error) {
      console.error("UnityScoreBridge: fallo enviando puntajes al navegador.", error);
    }
  }
});
