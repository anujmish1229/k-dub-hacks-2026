/* global window */
// Same-site page changes cross-fade (@view-transition in src/index.css). When a page changes its own URL while it is
// being revealed or left (a redirect to /login, a sign-in that moves on, or /map becoming /map/cano-negro), the
// browser skips the fade and rejects the transition's promises. Nothing awaits them, so each one surfaced as
// "Uncaught (in promise) InvalidStateError: Transition was aborted". Skipping the fade is fine; this only handles
// those promises, on both sides of the change: the page being shown (pagereveal) and the one being left (pageswap).
// A classic script in <head>, not part of the app bundle: it has to be listening before the first paint, and the
// site's Content-Security-Policy allows only same-origin scripts, so it can't be inline.
(function () {
  var ignore = function () {};
  var handle = function (e) {
    var vt = e.viewTransition;
    if (!vt) return;
    vt.ready.catch(ignore);
    vt.finished.catch(ignore);
    vt.updateCallbackDone.catch(ignore);
  };
  window.addEventListener("pagereveal", handle);
  window.addEventListener("pageswap", handle);
})();
