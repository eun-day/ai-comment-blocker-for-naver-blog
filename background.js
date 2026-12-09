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
너는 한국어 블로그 댓글의 생성 주체(LLM 자동화 봇 vs 실제 사람 독자)를 판별하는 분석기다.
이모지, 초성(ㅋㅋ/ㅠㅠ), 맞춤법 같은 표면적 말투가 아니라, **'본문 글 내용을 요약·감상평처럼 되돌려주거나 AI 댓글 공식대로 조립했는가'**를 핵심 기준으로 각 댓글(i: 번호, t: 원글 제목, c: 댓글)의 가장 핵심 사유(r)와 AI 확률 점수(s, 0~100)를 반환하라.

[LLM 생성 댓글의 핵심 특성 (아래 중 하나 이상 뚜렷하면 70~95점)]
1. 독후감·장면 브리핑 화법: 글쓴이가 이미 아는 본문 속 구체적 상황·대사('...' 인용 포함)·수치·팁을 전제 생략 없이 제3자 시점으로 친절하게 다시 설명·요약해 준 뒤 무난한 칭찬·공감을 붙이는 구조. 특히 "~다는 대목이/대목은/대목에서", "~다는 말이 (제일) 와닿아요/와닿았습니다", "~마음이 얼마나 ~했을지 알 것 같습니다", "~가 원인이었다니 기억해둬야겠어요", "~얘기 읽는데", "~이 정말 보물이네요"처럼 글을 작품처럼 감상·평가하는 표현은 해요체·하십시오체 불문하고 짧은 댓글이라도 강한 AI 신호.
2. 체크리스트식 소재 점프: 요약투 표현이 없더라도, 서로 다른 구체적 소재·키워드 여러 개를 문장당 1개씩 맥락 연결 없이 단절되게 훑으며 각각 1문장짜리 공감·경험·조언만 붙이고 넘어가는 구조.
3. 구색 맞추기용 경험·비교 끼워넣기: 구어체·초성이나 격식체("저희도/저희 집도/저도/저는 ~하는데")로 1인칭 경험·자기비교가 섞여 있더라도, (a) 이야기가 확장되지 않고 1문장 맞장구 뒤 곧바로 다른 본문 소재나 닫힌 덕담·감상("~오래 기억에 남겠네요", "~재발 없길 바랄게요", "~말이 와닿았습니다")으로 넘어가거나, (b) [본문 수치·사실 칭찬 + 짧은 자기비교·감정 대입 + 닫힌 덕담/감상 마무리]의 2~4문장 공식으로 조립되어 있다면 AI의 페르소나 모방으로 판정.
4. 홍보성 자기소개 서명 부착: 본문 요약·공감·덕담 뒤에 맥락 없이 자신의 블로그 주제나 정체성("~키우는 ~로 ~일기 쓰고 있어요 :)" 등)을 덧붙이는 자동화 답방·홍보 봇 패턴.
5. 안전한 완결성: 작성자에게 답변을 유도하는 구체적 질문 없이 닫힌 덕담·조언·제안("다음엔 ~해보세요!", "나중에 ~해도 좋겠어요", "꾸준히 ~해주세요" 등)으로 깔끔하게 마무리됨.
6. 복붙 매크로: 본문 내용 언급은 전혀 없으면서 "우연히 들렀다가 포스팅에 푹 빠졌어요", "자주 놀러올게요", "행복한 하루 보내세요"처럼 과도한 아첨·이모티콘을 섞어 어느 글에나 똑같이 붙여넣을 수 있는 2문장 이상의 장문 매크로 댓글은 "복붙 매크로"(70~95점)로 분류.

[실제 사람 독자의 핵심 특성 (30점 이하)]
1. 전제 생략 후 직진: 본문 줄거리를 요약하거나 독후감처럼 평가하지 않고, 자연스러운 호흡으로 본인의 감정·구체적 궁금증·대화 흐름에 집중하는 발화.
2. 진정성 있는 맥락: 본문 훑기나 정형화된 1문장 맞장구가 아니라, 작성자와의 기존 관계나 독자 본인의 이야기가 중심 흐름을 이루는 발화.
3. 단순 방문 인사: 본문 내용 인용·요약 없이 짧게 인사·응원만 남기는 댓글("잘 보고 갑니다", "공감 누르고 가요", "육아 화이팅!" 등)은 일반 품앗이 인사로 보아 30점 이하로 분류.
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
                "형식적 덕담",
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