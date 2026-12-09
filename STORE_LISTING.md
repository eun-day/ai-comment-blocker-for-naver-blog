# 크롬 웹스토어 등록 가이드 & 문구 초안

## 1. 스토어 기본 정보
- **이름:** `AI Comment Blocker for Naver Blog`
- **홈페이지 / 지원 URL:** `https://blog.naver.com/loveprotocol/224506449395`
- **한 줄 요약 (132자 이내):**
  `네이버 블로그 댓글 관리 페이지에서 AI 자동화 스팸 댓글을 판별하고, 이웃·내 댓글을 제외한 뒤 한 번에 차단·삭제합니다.`
- **카테고리:** 생산성 (Productivity) 또는 도구 (Tools)

---

## 2. 상세 설명 (복사해서 사용)

네이버 블로그에 쏟아지는 AI 자동화 댓글(독후감식 요약, 블로그 홍보, 기계적 맞장구 등)을 빠르게 걸러내고 한 번에 정리할 수 있는 크롬 확장 프로그램입니다.

### 주요 기능
- **AI 댓글 자동 판별:** Google Gemini API를 활용해 본문 요약·장면 브리핑·소재 나열·블로그 홍보 등 AI 자동 댓글 패턴을 분석하고 사유와 점수(0~100점)를 배지로 표시합니다.
- **내 댓글 & 이웃 자동 제외:** 내가 쓴 댓글/대댓글은 자동으로 스캔에서 제외되며, 네이버 블로그 이웃 목록을 동기화해 이웃 댓글을 오탐 없이 보호할 수 있습니다. (토글로 언제든 켜고 끌 수 있습니다.)
- **원클릭 차단 후 삭제:** 선택된 댓글 건수를 확인한 뒤 버튼 한 번으로 네이버 기본 '차단후 삭제'까지 깔끔하게 처리합니다.
- **안전한 로컬 키 관리:** 개발자 서버를 거치지 않으며, 사용자가 입력한 본인의 Gemini API 키는 브라우저 로컬 저장소에만 안전하게 보관됩니다.

### 사용 방법
1. 확장 프로그램 설치 후 크롬 우측 상단 아이콘을 클릭합니다.
2. Google AI Studio에서 무료 Gemini API 키를 발급받아 입력하고 **저장**을 누릅니다.
3. 네이버 블로그 **[관리 > 글관리 > 댓글]** 페이지로 이동합니다.
4. 상단 툴바에서 **[AI 댓글 스캔]**을 눌러 결과를 확인한 뒤 **[선택 항목 차단 후 삭제]**로 정리합니다.

※ 본 확장 프로그램은 네이버(NAVER)의 공식 제품이 아니며, 개인 블로거의 편의를 위해 제작된 비공식 도구입니다.

---

## 3. 크롬 웹스토어 심사 — 권한 소명 답변 초안 (Privacy 탭)

크롬 웹스토어 제출 시 각 권한을 왜 쓰는지 한국어 또는 영문으로 간단히 적어야 합니다. 아래 문구를 그대로 붙여넣으시면 됩니다.

- **Single Purpose (단일 목적):**
  - 한글: `네이버 블로그 댓글 관리 페이지에서 AI 자동화 스팸 댓글을 판별하고, 블로그 운영자가 이를 일괄 차단 및 삭제할 수 있도록 돕습니다.`
  - 영문: `Detects AI-generated spam comments on the Naver Blog comment management page and helps the blog owner bulk-block and delete them.`

- **storage 권한 사유:**
  - 한글: `사용자가 입력한 Gemini API 키, 동기화된 네이버 블로그 이웃 ID 목록, 그리고 이웃 제외 필터 설정을 브라우저 로컬 저장소(chrome.storage.local)에 보관하기 위해 사용합니다.`
  - 영문: `Stores the user's Gemini API key, synced Naver Blog neighbor ID list, and filter toggle preference locally in chrome.storage.local.`

- **host_permissions (`https://admin.blog.naver.com/*`, `https://generativelanguage.googleapis.com/*`) 사유:**
  - `https://admin.blog.naver.com/*`
    - 한글: `네이버 블로그 댓글 관리 페이지에 스캔·차단 툴바를 표시하고, 사용자가 요청할 때 본인 계정의 이웃 목록(BuddyListManage.naver)을 불러와 이웃 댓글을 스캔에서 제외하기 위해 사용합니다.`
    - 영문: `Injects the scan/block toolbar into the Naver Blog comment management page and fetches the user's own neighbor list from BuddyListManage.naver when requested by the user.`
  - `https://generativelanguage.googleapis.com/*`
    - 한글: `사용자가 입력한 본인의 API 키를 통해 댓글 텍스트를 Google Gemini API로 직접 전송하여 AI 스팸 댓글 여부를 판별하기 위해 사용합니다.`
    - 영문: `Sends comment texts directly to the Google Gemini API using the user's own API key to classify AI-generated spam comments.`

- **Remote code (원격 코드 사용 여부):**
  - `아니요, 원격 코드를 사용하지 않습니다.` (`No, I am not using remote code.`)
