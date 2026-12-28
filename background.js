const GEMINI_MODEL = "gemini-3.5-flash-lite";

function getGeminiApiKey() {
  return new Promise((resolve) => {
    chrome.storage.local.get({ geminiApiKey: "" }, (data) => {
      resolve((data.geminiApiKey || "").trim());
    });
  });
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "ANALYZE_COMMENTS") {
    analyzeComments(message.comments, {
      tabId: sender.tab?.id,
      frameId: sender.frameId
    })
      .then((results) => sendResponse({ success: true, results }))
      .catch((error) => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (message.type === "FETCH_NEIGHBOR_PAGE") {
    fetchNeighborPage(message.blogId, message.page)
      .then((html) => sendResponse({ success: true, html }))
      .catch((error) => sendResponse({ success: false, error: error.message }));
    return true;
  }
});

async function fetchNeighborPage(blogId, page = 1) {
  if (!blogId) {
    throw new Error("블로그 ID를 찾을 수 없습니다.");
  }

  const url = `https://admin.blog.naver.com/BuddyListManage.naver?blogId=${encodeURIComponent(blogId)}&currentPage=${page}`;
  const res = await fetch(url, { credentials: "include" });
  if (!res.ok) {
    throw new Error(`이웃 목록 조회 실패 (${res.status})`);
  }
  return await res.text();
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function notifyAnalyzeStatus(target, text) {
  if (target?.tabId == null) return;
  const options = target.frameId != null ? { frameId: target.frameId } : undefined;
  chrome.tabs.sendMessage(target.tabId, { type: "ANALYZE_STATUS", text }, options, () => {
    void chrome.runtime.lastError;
  });
}

async function analyzeComments(comments, target) {
  const apiKey = await getGeminiApiKey();
  if (!apiKey) {
    throw new Error("Gemini API 키가 설정되지 않았습니다. 확장 프로그램 아이콘을 눌러 키를 입력해주세요.");
  }
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const minimalComments = comments.map(({ index, postTitle, content }) => ({
    i: index,
    t: postTitle,
    c: content
  }));

  const systemPrompt = `
너는 한국어 블로그 댓글의 작성 주체(AI 자동화 봇·매크로 vs 실제 사람 독자)를 판별하는 분석기다.
이모지·초성·맞춤법·말투(해요체/하십시오체) 같은 표면 요소가 아니라, **'본문 내용을 요약·나열해 조립했는가, 아니면 독자 고유의 자연스러운 반응인가'**를 기준으로 각 댓글(i: 번호, t: 원글 제목, c: 댓글)의 핵심 사유(r)와 AI 확률 점수(s, 0~100)를 반환하라.

[AI·매크로 댓글 판단 기준 (아래 중 하나 이상 뚜렷하면 70~95점)]
1. 장면 브리핑 / 독후감 톤: 글쓴이가 이미 아는 본문 속 상황·대사·수치·팁을 전제 생략 없이 제3자 시점으로 친절하게 다시 설명하거나, 글을 작품처럼 감상·평가("~다는 대목", "~다는 말이 와닿네요", "~얘기 읽는데" 등)한 뒤 무난한 칭찬·공감을 붙이는 구조.
2. 기계적 소재 나열: 본문의 서로 다른 키워드 3개 이상을 강약이나 대화 흐름 없이 매 문장 1개씩 균등하게 훑으며 얕은 공감·조언 문장만 단절되게 이어 붙인 체크리스트식 구조.
3. 경험 끼워넣기: 독자 고유의 구체적 사연 없이 본문 키워드만 피상적으로 되받아치는 1인칭 맞장구("저도/저희도 ~했어요")를 끼워 넣고, 이야기 확장 없이 다른 소재나 형식적 마무리로 넘어가는 조립형 구조.
4. 자기 블로그 홍보: 본문 공감·덕담 뒤에 맥락 없이 자신의 블로그 주제나 정체성을 소개하는 서명을 덧붙이는 패턴.
5. 복붙 매크로: 글의 주제·내용·사진과 무관하게 어느 분야 글에나 그대로 붙여넣을 수 있는 과도한 아첨·이모티콘 중심의 2문장 이상 상투적 인사.
※ 질문 없이 닫힌 덕담·제안("다음엔 ~해보세요" 등)으로 끝나는 특징은 1~3번과 함께 나타날 때만 가점하는 보조 신호이며, 단독으로 고점을 주지 말 것.

[실제 사람 독자 판단 기준 (30점 이하 — 아래 해당 시 오탐 금지)]
1. 독자 고유의 맥락 ("실제 독자"): 본문에 없는 독자 본인의 구체적인 경험·취향·사연·질문이 자연스럽게 담겨 있다면, 본문 소재를 여러 개 언급하거나 끝에 축복·응원 인사가 붙더라도 반드시 사람으로 판정.
2. 전제 생략 대화체 ("실제 독자"): 본문 줄거리를 요약·브리핑하지 않고 작성자에게 바로 말을 건네는 자연스러운 반응·감탄·궁금증.
3. 짧은 인사·칭찬 ("단순 인사"): 본문 요약 없이 1~2문장으로 짧게 인사·응원·칭찬·참고 다짐만 남기는 댓글("잘 보고 갑니다", "좋은 정보 감사해요, 참고할게요!" 등)은 질문이 없더라도 정상으로 판정.
`.trim();

  const payload = {
    systemInstruction: {
      parts: [{ text: systemPrompt }]
    },
    contents: [
      {
        role: "user",
        parts: [{ text: JSON.stringify(minimalComments) }]
      }
    ],
    generationConfig: {
      temperature: 0,
      responseMimeType: "application/json",
      responseSchema: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          properties: {
            i: { type: "INTEGER" },
            r: {
              type: "STRING",
              enum: [
                "장면 브리핑",
                "독후감 톤",
                "소재 나열",
                "경험 끼워넣기",
                "자기 블로그 홍보",
                "복붙 매크로",
                "실제 독자",
                "단순 인사"
              ]
            },
            s: { type: "INTEGER" }
          },
          required: ["i", "r", "s"]
        }
      }
    }
  };

  const MAX_RETRIES = 2;
  const RETRY_DELAYS_MS = [1500, 3000];
  const RETRYABLE_STATUSES = new Set([429, 503]);

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal
      });

      if (!res.ok) {
        if (RETRYABLE_STATUSES.has(res.status) && attempt < MAX_RETRIES) {
          const retryNum = attempt + 1;
          notifyAnalyzeStatus(
            target,
            `Gemini 서버 혼잡(${res.status})으로 재시도 중... (${retryNum}/${MAX_RETRIES})`
          );
          await sleep(RETRY_DELAYS_MS[attempt]);
          continue;
        }
        if (RETRYABLE_STATUSES.has(res.status)) {
          throw new Error(`Gemini 서버가 일시적으로 혼잡합니다(${res.status}). 잠시 후 다시 시도해주세요.`);
        }
        throw new Error(`Gemini API 오류 (${res.status}): ${await res.text()}`);
      }

      const data = await res.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || "[]";
      const parsed = JSON.parse(rawText);

      const NORMAL_REASONS = new Set(["실제 독자", "단순 인사"]);

      return parsed.map((item) => ({
        index: item.i,
        isAi: item.s >= 65 && !NORMAL_REASONS.has(item.r),
        reason: `${item.r} (${item.s}점)`
      }));
    } catch (err) {
      if (err.name === "AbortError") {
        throw new Error("응답 시간 초과(30초). 잠시 후 다시 시도해주세요.");
      }
      throw err;
    } finally {
      clearTimeout(timeoutId);
    }
  }
}