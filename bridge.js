(() => {
  const originalConfirm = window.confirm;
  let autoConfirm = false;

  window.addEventListener("AI_BLOCKER_AUTO_CONFIRM", (e) => {
    autoConfirm = Boolean(e.detail?.enabled);
  });

  window.confirm = function (...args) {
    if (autoConfirm) return true;
    return originalConfirm.apply(this, args);
  };
})();