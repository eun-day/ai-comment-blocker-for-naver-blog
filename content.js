(() => {
  let cachedNeighborIds = [];
  let excludeNeighbors = true;
  let scanPageCount = 1;
  let isSyncing = false;
  let syncCancelled = false;

  const SYNC_MAX_PAGES = 300;
  const SYNC_BATCH_SIZE = 4;
  const SYNC_BATCH_DELAY_MS = 120;
  const ANALYZE_BATCH_SIZE = 20;

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function getCommentRows() {
    return Array.from(document.querySelectorAll("tr")).filter((tr) =>
      tr.querySelector("input[name='commentKey']")
    );
  }

  function getOwnerBlogId() {
    const paramBlogId = new URLSearchParams(location.search).get("blogId");
    if (paramBlogId) return paramBlogId.trim();

    for (const row of getCommentRows()) {
      const link = row.querySelector("a.link[href*='blog.naver.com/']");
      if (!link) continue;
      try {
        const firstSegment = new URL(link.href).pathname.split("/").filter(Boolean)[0];
        if (firstSegment) return firstSegment.trim();
      } catch {
        // ignore invalid URL
      }
    }
    return "";
  }

  function sendRuntimeMessage(payload) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage(payload, (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        resolve(response);
      });
    });
  }

  function extractBuddyIdsFromHtml(html) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const links = doc.querySelectorAll("td.buddy a[href*='blog.naver.com/']");
    const ids = [];

    links.forEach((a) => {
      try {
        const href = a.getAttribute("href");
        if (!href) return;
        const firstSegment = new URL(href, "https://blog.naver.com").pathname
          .split("/")
          .filter(Boolean)[0];
        if (firstSegment) ids.push(firstSegment.trim().toLowerCase());
      } catch {
        // ignore invalid URL
      }
    });

    return ids;
  }

  function updateNeighborToggleLabel() {
    const labelEl = document.getElementById("ai-exclude-neighbors-label");
    if (labelEl) {
      labelEl.textContent = `이웃 제외 (${cachedNeighborIds.length}명)`;
    }
  }

  function loadSettings() {
    return new Promise((resolve) => {
      chrome.storage.local.get(
        { neighborBlogIds: [], excludeNeighbors: true, scanPageCount: 1 },
        (data) => {
          cachedNeighborIds = Array.isArray(data.neighborBlogIds) ? data.neighborBlogIds : [];
          excludeNeighbors = Boolean(data.excludeNeighbors);
          scanPageCount = [1, 3, 5].includes(Number(data.scanPageCount))
            ? Number(data.scanPageCount)
            : 1;

          const toggle = document.getElementById("ai-exclude-neighbors-toggle");
          if (toggle) toggle.checked = excludeNeighbors;
          const pageSelect = document.getElementById("ai-page-count-select");
          if (pageSelect) pageSelect.value = String(scanPageCount);
          updateNeighborToggleLabel();

          resolve({ neighborBlogIds: cachedNeighborIds, excludeNeighbors, scanPageCount });
        }
      );
    });
  }

  function getCurrentCommentPage() {
    const hiddenInput = document.querySelector("input[name='paging.currentPage']");
    const fromInput = Number(hiddenInput?.value);
    if (Number.isInteger(fromInput) && fromInput > 0) return fromInput;

    const fromUrl = Number(new URLSearchParams(location.search).get("paging.currentPage"));
    if (Number.isInteger(fromUrl) && fromUrl > 0) return fromUrl;

    return 1;
  }

  function buildCommentPageUrl(targetPage) {
    const sampleLink = document.querySelector(".paginate a[href*='paging.currentPage=']");
    if (!sampleLink) return null;

    try {
      const url = new URL(sampleLink.getAttribute("href"), location.origin);
      url.searchParams.set("paging.currentPage", String(targetPage));
      return url.toString();
    } catch {
      return null;
    }
  }

  function resizeParentIframe() {
    try {
      const frame = window.frameElement;
      if (!frame) return;
      const wrap = document.getElementById("wrap");
      const wrapBottom = wrap ? Math.ceil(wrap.getBoundingClientRect().bottom + window.scrollY) : 0;
      const contentHeight =
        Math.max(
          wrapBottom,
          wrap ? wrap.scrollHeight : 0,
          document.documentElement.scrollHeight,
          document.body.scrollHeight
        ) + 120;
      frame.style.height = `${contentHeight}px`;
      frame.setAttribute("height", String(contentHeight));

      // 부모 컨테이너에 고정 height가 걸려 하단 푸터와 겹치는 현상 방지
      let ancestor = frame.parentElement;
      for (let depth = 0; ancestor && depth < 4; depth++) {
        if (ancestor.tagName === "BODY" || ancestor.tagName === "HTML") break;
        const computed = window.parent.getComputedStyle(ancestor);
        const computedHeight = parseFloat(computed.height);
        if (
          (ancestor.style.height && ancestor.style.height.endsWith("px")) ||
          (!Number.isNaN(computedHeight) && computedHeight > 0 && computedHeight < contentHeight)
        ) {
          ancestor.style.height = "auto";
          ancestor.style.minHeight = `${contentHeight}px`;
        }
        ancestor = ancestor.parentElement;
      }
    } catch {
      // ignore if cross-origin
    }
  }

  function clearExtraPageRows() {
    document
      .querySelectorAll("tr[data-ai-extra-row='true'], tr[data-ai-page-divider='true']")
      .forEach((el) => el.remove());
    resizeParentIframe();
  }

  async function appendExtraCommentPages(pageCount, statusEl) {
    clearExtraPageRows();
    if (pageCount <= 1) return 1;

    const tbody =
      document.getElementById("tableListById") || getCommentRows()[0]?.closest("tbody");
    if (!tbody) return 1;

    const startPage = getCurrentCommentPage();
    const seenKeys = new Set(
      getCommentRows()
        .map((tr) => tr.querySelector("input[name='commentKey']")?.value)
        .filter(Boolean)
    );

    let loadedPages = 1;

    for (let offset = 1; offset < pageCount; offset++) {
      const targetPage = startPage + offset;
      const url = buildCommentPageUrl(targetPage);
      if (!url) break;

      if (statusEl) {
        statusEl.textContent = `댓글 페이지 불러오는 중... (${offset + 1}/${pageCount}페이지)`;
      }

      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) break;

      const html = await res.text();
      const doc = new DOMParser().parseFromString(html, "text/html");
      const fetchedRows = Array.from(doc.querySelectorAll("tr")).filter((tr) =>
        tr.querySelector("input[name='commentKey']")
      );

      const newRows = [];
      fetchedRows.forEach((tr) => {
        const key = tr.querySelector("input[name='commentKey']")?.value;
        if (!key || seenKeys.has(key)) return;
        seenKeys.add(key);
        newRows.push(tr);
      });

      if (newRows.length === 0) break;

      const divider = document.createElement("tr");
      divider.dataset.aiPageDivider = "true";
      divider.innerHTML = `
        <td colspan="3" style="padding: 6px 12px; background: #f1f3f5; color: #868e96; font-size: 11px; font-weight: 600; text-align: center; border-top: 1px solid #dee2e6; border-bottom: 1px solid #dee2e6;">
          ── ${targetPage}페이지 (${newRows.length}건) ──
        </td>
      `;
      tbody.appendChild(divider);

      newRows.forEach((tr) => {
        const imported = document.importNode(tr, true);
        imported.classList.remove("f");
        imported.dataset.aiExtraRow = "true";
        tbody.appendChild(imported);
      });

      loadedPages++;
    }

    resizeParentIframe();
    return loadedPages;
  }

  function setSyncButtonState(syncing) {
    const syncBtn = document.getElementById("ai-sync-neighbors-btn");
    if (!syncBtn) return;
    syncBtn.textContent = syncing ? "동기화 취소" : "이웃 동기화";
    syncBtn.style.color = syncing ? "#c92a2a" : "#343a40";
    syncBtn.style.borderColor = syncing ? "#ffa8a8" : "#ced4da";
  }

  async function syncNeighbors(statusEl) {
    const ownerBlogId = getOwnerBlogId();
    if (!ownerBlogId) {
      throw new Error("내 블로그 ID를 찾을 수 없습니다.");
    }

    isSyncing = true;
    syncCancelled = false;
    setSyncButtonState(true);

    try {
      const allIds = new Set();

      for (let startPage = 1; startPage <= SYNC_MAX_PAGES; startPage += SYNC_BATCH_SIZE) {
        if (syncCancelled) {
          throw new Error("CANCELLED");
        }

        const pages = [];
        for (let p = startPage; p < startPage + SYNC_BATCH_SIZE && p <= SYNC_MAX_PAGES; p++) {
          pages.push(p);
        }

        if (statusEl) {
          const endPage = pages[pages.length - 1];
          statusEl.textContent = `이웃 목록 동기화 중... (${startPage}~${endPage}페이지, ${allIds.size}명)`;
        }

        const responses = await Promise.all(
          pages.map((page) =>
            sendRuntimeMessage({
              type: "FETCH_NEIGHBOR_PAGE",
              blogId: ownerBlogId,
              page
            })
          )
        );

        if (syncCancelled) {
          throw new Error("CANCELLED");
        }

        let reachedEnd = false;
        for (const res of responses) {
          if (!res?.success) {
            throw new Error(res?.error || "이웃 목록을 불러오지 못했습니다.");
          }

          const pageIds = extractBuddyIdsFromHtml(res.html);
          if (pageIds.length === 0) {
            reachedEnd = true;
            break;
          }

          let addedCount = 0;
          pageIds.forEach((id) => {
            if (!allIds.has(id)) {
              allIds.add(id);
              addedCount++;
            }
          });

          if (addedCount === 0) {
            reachedEnd = true;
            break;
          }
        }

        if (reachedEnd) break;
        await sleep(SYNC_BATCH_DELAY_MS);
      }

      cachedNeighborIds = Array.from(allIds);
      await new Promise((resolve) => {
        chrome.storage.local.set({ neighborBlogIds: cachedNeighborIds }, resolve);
      });
      updateNeighborToggleLabel();

      return cachedNeighborIds;
    } finally {
      isSyncing = false;
      syncCancelled = false;
      setSyncButtonState(false);
    }
  }

  function init() {
    if (document.getElementById("ai-blocker-toolbar")) return;

    const rows = getCommentRows();
    if (rows.length === 0) return;

    const table = rows[0].closest("table");
    if (!table) return;

    injectToolbar(table);
  }

  function injectToolbar(table) {
    const bar = document.createElement("div");
    bar.id = "ai-blocker-toolbar";
    bar.style.cssText = `
      display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 12px 16px;
      margin-bottom: 12px; background: #f8f9fa; border: 1px solid #dee2e6;
      border-radius: 6px; font-size: 13px; z-index: 9999;
    `;

    bar.innerHTML = `
      <select id="ai-page-count-select" title="스캔할 페이지 수" style="padding: 5px 8px; background: #fff; color: #343a40; border: 1px solid #ced4da; border-radius: 4px; font-size: 13px; cursor: pointer;">
        <option value="1">1페이지</option>
        <option value="3">3페이지</option>
        <option value="5">5페이지</option>
      </select>
      <button type="button" id="ai-scan-btn" style="padding: 6px 12px; background: #03c75a; color: #fff; border: none; border-radius: 4px; font-weight: 600; cursor: pointer;">
        AI 댓글 스캔
      </button>
      <button type="button" id="ai-bulk-block-btn" disabled style="padding: 6px 12px; background: #e03131; color: #fff; border: none; border-radius: 4px; font-weight: 600; cursor: pointer; opacity: 0.5;">
        선택 항목 차단 후 삭제 (0건)
      </button>
      <button type="button" id="ai-sync-neighbors-btn" style="padding: 6px 10px; background: #fff; color: #343a40; border: 1px solid #ced4da; border-radius: 4px; font-weight: 500; cursor: pointer;">
        이웃 동기화
      </button>
      <label style="display: inline-flex; align-items: center; gap: 5px; color: #343a40; cursor: pointer; user-select: none;">
        <input type="checkbox" id="ai-exclude-neighbors-toggle" checked style="cursor: pointer;">
        <span id="ai-exclude-neighbors-label">이웃 제외 (0명)</span>
      </label>
      <span id="ai-blocker-status" style="color: #495057;"></span>
    `;

    table.parentElement.insertBefore(bar, table);

    document.getElementById("ai-page-count-select").addEventListener("change", (e) => {
      scanPageCount = Number(e.target.value) || 1;
      chrome.storage.local.set({ scanPageCount });
    });
    document.getElementById("ai-scan-btn").addEventListener("click", handleScan);
    document.getElementById("ai-bulk-block-btn").addEventListener("click", handleBulkBlock);
    document.getElementById("ai-sync-neighbors-btn").addEventListener("click", handleSyncNeighbors);
    document.getElementById("ai-exclude-neighbors-toggle").addEventListener("change", (e) => {
      excludeNeighbors = e.target.checked;
      chrome.storage.local.set({ excludeNeighbors });
    });

    if (!table.dataset.aiChangeListenerAttached) {
      table.addEventListener("change", (e) => {
        if (e.target?.type !== "checkbox") return;
        setTimeout(() => {
          syncAllRowHighlights();
          updateBlockButtonCount();
        }, 0);
      });
      table.dataset.aiChangeListenerAttached = "true";
    }

    loadSettings();
    updateBlockButtonCount();
  }

  async function handleSyncNeighbors() {
    const statusEl = document.getElementById("ai-blocker-status");
    const scanBtn = document.getElementById("ai-scan-btn");

    if (isSyncing) {
      syncCancelled = true;
      statusEl.textContent = "이웃 동기화 취소 중...";
      return;
    }

    if (scanBtn) scanBtn.disabled = true;
    try {
      const ids = await syncNeighbors(statusEl);
      statusEl.textContent = `이웃 목록 동기화 완료 (${ids.length}명)`;
    } catch (err) {
      if (err.message === "CANCELLED") {
        statusEl.textContent = "이웃 동기화가 취소되었습니다.";
      } else {
        statusEl.textContent = `이웃 동기화 실패: ${err.message}`;
      }
    } finally {
      if (scanBtn) scanBtn.disabled = false;
    }
  }

  function formatSkipSummary(skippedMine, skippedNeighbor) {
    const parts = [];
    if (skippedMine > 0) parts.push(`내 댓글 ${skippedMine}건`);
    if (skippedNeighbor > 0) parts.push(`이웃 ${skippedNeighbor}건`);
    return parts.length > 0 ? ` (제외: ${parts.join(", ")})` : "";
  }

  function resetRowStates(rows) {
    rows.forEach((rowEl) => {
      const checkbox = rowEl.querySelector("input[name='commentKey']");
      if (checkbox?.checked) {
        checkbox.click();
      }
      rowEl.style.backgroundColor = "";
      rowEl.querySelector(".ai-blocker-badge")?.remove();
    });
    updateBlockButtonCount();
  }

  async function handleScan() {
    if (isSyncing) return;

    const statusEl = document.getElementById("ai-blocker-status");
    const scanBtn = document.getElementById("ai-scan-btn");
    const syncBtn = document.getElementById("ai-sync-neighbors-btn");
    const pageSelect = document.getElementById("ai-page-count-select");

    clearExtraPageRows();
    resetRowStates(getCommentRows());
    scanBtn.disabled = true;
    if (pageSelect) pageSelect.disabled = true;

    try {
      await loadSettings();

      const ownerBlogId = getOwnerBlogId().toLowerCase();
      if (excludeNeighbors && cachedNeighborIds.length === 0 && ownerBlogId) {
        await syncNeighbors(statusEl);
      }

      if (syncBtn) syncBtn.disabled = true;

      const loadedPages = await appendExtraCommentPages(scanPageCount, statusEl);
      const rows = getCommentRows();

      const neighborSet = new Set(cachedNeighborIds.map((id) => id.toLowerCase()));
      let skippedMine = 0;
      let skippedNeighbor = 0;
      const scannedRows = [];

      rows.forEach((rowEl) => {
        const checkbox = rowEl.querySelector("input[name='commentKey']");
        const postTitle = rowEl.querySelector("._titleContents")?.textContent.trim() || "";
        const author = rowEl.querySelector("._writerNickname, .nickname")?.textContent.trim() || "";
        const blogId = rowEl.querySelector("._writerId, .blogid")?.textContent.trim() || "";
        // 잘리지 않은 전체 댓글(_replyRealContents) 우선 추출
        const content =
          rowEl.querySelector("._replyRealContents")?.textContent.trim() ||
          rowEl.querySelector("._replyContents")?.textContent.trim() ||
          "";

        if (!content || !checkbox) return;

        const normalizedBlogId = blogId.toLowerCase();
        if (ownerBlogId && normalizedBlogId === ownerBlogId) {
          skippedMine++;
          rowEl.querySelector(".ai-blocker-badge")?.remove();
          return;
        }

        if (excludeNeighbors && normalizedBlogId && neighborSet.has(normalizedBlogId)) {
          skippedNeighbor++;
          rowEl.querySelector(".ai-blocker-badge")?.remove();
          return;
        }

        scannedRows.push({
          index: scannedRows.length,
          rowEl,
          checkbox,
          postTitle,
          author,
          blogId,
          content
        });
      });

      const skipSummary = formatSkipSummary(skippedMine, skippedNeighbor);
      const pagePrefix = loadedPages > 1 ? `[${loadedPages}페이지] ` : "";

      if (scannedRows.length === 0) {
        statusEl.textContent = `${pagePrefix}스캔할 댓글이 없습니다.${skipSummary}`;
        return;
      }

      const totalBatches = Math.ceil(scannedRows.length / ANALYZE_BATCH_SIZE);
      let aiCount = 0;

      for (let batchIdx = 0; batchIdx < totalBatches; batchIdx++) {
        const start = batchIdx * ANALYZE_BATCH_SIZE;
        const batchItems = scannedRows.slice(start, start + ANALYZE_BATCH_SIZE);
        const batchNote = totalBatches > 1 ? ` (${batchIdx + 1}/${totalBatches})` : "";

        statusEl.textContent = `${pagePrefix}댓글 ${scannedRows.length}건 분석 중...${batchNote}${skipSummary}`;

        const payload = batchItems.map(({ index, postTitle, author, content }) => ({
          index,
          postTitle,
          author,
          content
        }));

        const response = await sendRuntimeMessage({ type: "ANALYZE_COMMENTS", comments: payload });
        if (!response?.success) {
          statusEl.textContent = `분석 실패: ${response?.error || "알 수 없는 오류"}`;
          return;
        }

        const resultMap = new Map(response.results.map((r) => [r.index, r]));
        batchItems.forEach((item) => {
          const res = resultMap.get(item.index);
          const isAi = Boolean(res?.isAi);
          if (isAi) aiCount++;

          applyRowState(item, isAi, res?.reason || "");
        });

        updateBlockButtonCount();
        resizeParentIframe();
      }

      statusEl.textContent = `${pagePrefix}완료: ${scannedRows.length}건 중 AI 의심 ${aiCount}건 선택됨${skipSummary}`;
    } catch (err) {
      if (err.message === "CANCELLED") {
        statusEl.textContent = "이웃 동기화가 취소되었습니다.";
      } else {
        statusEl.textContent = `분석 실패: ${err.message}`;
      }
    } finally {
      scanBtn.disabled = false;
      if (syncBtn) syncBtn.disabled = false;
      if (pageSelect) pageSelect.disabled = false;
    }
  }

  function applyRowState(item, isAi, reason) {
    const { rowEl, checkbox } = item;

    // 네이버 기본 체크박스 상태 동기화
    if (checkbox.checked !== isAi) {
      checkbox.click();
    }
    rowEl.style.backgroundColor = isAi ? "#fff5f5" : "";

    // 기존 배지 제거 후 재삽입
    rowEl.querySelector(".ai-blocker-badge")?.remove();

    if (isAi && reason) {
      const descEl = rowEl.querySelector("p.desc1");
      if (descEl) {
        const badge = document.createElement("span");
        badge.className = "ai-blocker-badge";
        badge.textContent = `AI 의심: ${reason}`;
        badge.style.cssText = `
          display: inline-block; margin-left: 8px; padding: 2px 6px;
          background: #ffe3e3; color: #c92a2a; border-radius: 4px;
          font-size: 11px; font-weight: 600; vertical-align: middle;
        `;
        descEl.appendChild(badge);
      }
    }
  }

  function getCheckedCommentRows() {
    return getCommentRows()
      .map((rowEl) => {
        const checkbox = rowEl.querySelector("input[name='commentKey']");
        const blogId = rowEl.querySelector("._writerId, .blogid")?.textContent.trim() || "";
        return { rowEl, checkbox, blogId };
      })
      .filter((item) => item.checkbox?.checked);
  }

  function syncAllRowHighlights() {
    getCommentRows().forEach((rowEl) => {
      const checkbox = rowEl.querySelector("input[name='commentKey']");
      rowEl.style.backgroundColor = checkbox?.checked ? "#fff5f5" : "";
    });
  }

  function updateBlockButtonCount() {
    const checkedCount = getCheckedCommentRows().length;

    const bulkBtn = document.getElementById("ai-bulk-block-btn");
    if (!bulkBtn) return;
    bulkBtn.textContent = `선택 항목 차단 후 삭제 (${checkedCount}건)`;
    bulkBtn.disabled = checkedCount === 0;
    bulkBtn.style.opacity = checkedCount === 0 ? "0.5" : "1";
  }

  async function handleBulkBlock() {
    const targets = getCheckedCommentRows();
    if (targets.length === 0) return;

    const statusEl = document.getElementById("ai-blocker-status");

    // 네이버 표 상단/하단의 기본 '차단후 삭제' 버튼 탐색
    const naverDeleteBlockBtn =
      document.querySelector("._registBlackAndDelete") ||
      Array.from(
        document.querySelectorAll("a, button, input[type='button'], input[type='submit']")
      ).find((el) => {
        if (el.id === "ai-bulk-block-btn") return false;
        const label = (el.value || el.textContent || "").replace(/\s+/g, "");
        return label === "차단후삭제" || label === "삭제후차단";
      });

    if (naverDeleteBlockBtn) {
      window.dispatchEvent(new CustomEvent("AI_BLOCKER_AUTO_CONFIRM", { detail: { enabled: true } }));
      naverDeleteBlockBtn.click();
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent("AI_BLOCKER_AUTO_CONFIRM", { detail: { enabled: false } }));
      }, 1000);
      statusEl.textContent = `${targets.length}건 차단 후 삭제 요청 완료`;
    } else {
      statusEl.textContent = "체크박스 선택 완료 — 네이버 기본 [차단후 삭제] 버튼을 눌러주세요.";
    }
  }

  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === "ANALYZE_STATUS" && message.text) {
      const statusEl = document.getElementById("ai-blocker-status");
      if (statusEl) statusEl.textContent = message.text;
    }
  });

  const observer = new MutationObserver(() => init());
  observer.observe(document.body, { childList: true, subtree: true });
  init();
})();