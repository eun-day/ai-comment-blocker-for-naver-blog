# 개인정보처리방침 (Privacy Policy)

**AI Comment Blocker for Naver Blog** (이하 "본 확장 프로그램")는 사용자의 개인정보를 소중히 여기며, 불필요한 데이터를 수집하거나 외부 서버로 전송하지 않습니다.

## 1. 수집 및 저장하는 정보 (로컬 저장소 전용)
본 확장 프로그램은 브라우저의 로컬 저장소(`chrome.storage.local`)에만 아래 정보를 저장하며, 개발자의 별도 서버로 전송하지 않습니다.
- 사용자가 직접 입력한 **Gemini API 키**
- 사용자가 동기화한 **네이버 블로그 이웃 ID 목록** 및 필터 설정(`이웃 제외` 여부)

저장된 정보는 사용자가 확장 프로그램 팝업에서 삭제하거나 확장 프로그램을 제거하면 즉시 삭제됩니다.

## 2. 외부 서비스 전송 (Google Gemini API)
사용자가 네이버 블로그 댓글 관리 페이지에서 **[AI 댓글 스캔]** 버튼을 클릭할 때에 한하여, 스캔 대상 댓글의 **원글 제목과 댓글 텍스트**가 사용자가 입력한 본인 API 키를 통해 Google Gemini API(`https://generativelanguage.googleapis.com`)로 직접 전송됩니다.
- 전송된 데이터는 AI 스팸 댓글 판별 목적 외에는 사용되지 않습니다.
- Google Gemini API의 데이터 처리 정책은 [Google AI Studio / Gemini API 약관](https://ai.google.dev/gemini-api/terms)을 따릅니다.

## 3. 제3자 제공 및 판매 금지
본 확장 프로그램은 사용자의 데이터를 어떠한 제3자에게도 판매, 공유 또는 제공하지 않으며, 광고·추적 목적의 분석 도구를 포함하지 않습니다.

## 4. 문의
본 개인정보처리방침에 대한 문의는 스토어 지원 이메일 또는 GitHub 저장소 이슈를 통해 연락해 주세요.

---

# Privacy Policy (English Summary)

**AI Comment Blocker for Naver Blog** does not collect, store, or transmit any user data to developer-owned servers.

- **Local Storage Only:** Your Gemini API key, synced Naver Blog neighbor IDs, and filter preferences are stored exclusively in your browser's `chrome.storage.local`.
- **Direct API Request:** Only when you manually click "AI 댓글 스캔", the post titles and comment texts of the selected comments are sent directly to the Google Gemini API (`https://generativelanguage.googleapis.com`) using your own API key solely to classify AI-generated spam comments.
- **No Tracking or Data Sales:** We do not sell, transfer, or share user data with third parties, nor do we include any analytics or tracking scripts.
