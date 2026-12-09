const inputEl = document.getElementById("api-key-input");
const toggleBtn = document.getElementById("toggle-visibility-btn");
const saveBtn = document.getElementById("save-btn");
const clearBtn = document.getElementById("clear-btn");
const badgeEl = document.getElementById("key-badge");
const statusEl = document.getElementById("status-msg");
const neighborInfoEl = document.getElementById("neighbor-info");
const supportToggleBtn = document.getElementById("support-toggle-btn");
const supportPanelEl = document.getElementById("support-panel");

function setBadge(hasKey) {
  badgeEl.textContent = hasKey ? "설정됨" : "미설정";
  badgeEl.className = `badge ${hasKey ? "ok" : "empty"}`;
}

function setStatus(message, type = "") {
  statusEl.textContent = message;
  statusEl.className = type ? `status ${type}` : "status";
}

function loadState() {
  chrome.storage.local.get({ geminiApiKey: "", neighborBlogIds: [] }, (data) => {
    const key = (data.geminiApiKey || "").trim();
    inputEl.value = key;
    setBadge(Boolean(key));

    const neighborCount = Array.isArray(data.neighborBlogIds) ? data.neighborBlogIds.length : 0;
    neighborInfoEl.textContent = `동기화된 이웃: ${neighborCount}명`;
  });
}

function saveKey() {
  const key = inputEl.value.trim();
  if (!key) {
    setStatus("API 키를 입력해주세요.", "error");
    inputEl.focus();
    return;
  }

  chrome.storage.local.set({ geminiApiKey: key }, () => {
    if (chrome.runtime.lastError) {
      setStatus(`저장 실패: ${chrome.runtime.lastError.message}`, "error");
      return;
    }
    setBadge(true);
    setStatus("API 키가 저장되었습니다.", "success");
  });
}

function clearKey() {
  chrome.storage.local.remove("geminiApiKey", () => {
    if (chrome.runtime.lastError) {
      setStatus(`삭제 실패: ${chrome.runtime.lastError.message}`, "error");
      return;
    }
    inputEl.value = "";
    setBadge(false);
    setStatus("저장된 API 키를 삭제했습니다.");
  });
}

toggleBtn.addEventListener("click", () => {
  const isPassword = inputEl.type === "password";
  inputEl.type = isPassword ? "text" : "password";
  toggleBtn.textContent = isPassword ? "숨기기" : "보기";
});

saveBtn.addEventListener("click", saveKey);
clearBtn.addEventListener("click", clearKey);
inputEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter") saveKey();
});

supportToggleBtn.addEventListener("click", () => {
  const isOpen = supportPanelEl.classList.toggle("open");
  supportToggleBtn.setAttribute("aria-expanded", String(isOpen));
  supportToggleBtn.textContent = isOpen
    ? "응원 QR 닫기"
    : "도움이 되셨다면 ☕ 커피 한 잔 응원하기";
});

loadState();
