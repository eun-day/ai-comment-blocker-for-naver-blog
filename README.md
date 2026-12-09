# AI Comment Blocker for Naver Blog

네이버 블로그 `[관리 > 글관리 > 댓글]` 페이지에서 Google Gemini API를 활용해 AI 자동화 스팸 댓글 및 구식 복붙 매크로를 판별하고, 내 댓글·이웃 댓글을 제외한 뒤 한 번에 `차단 후 삭제`할 수 있는 Chrome Extension (Manifest V3)입니다.

## 주요 기능

- **AI 댓글 & 복붙 매크로 판별**: `gemini-3.5-flash-lite` + Structured Output(`responseSchema`)으로 사유 라벨과 확률 점수(0~100점)를 표시
- **내 댓글 & 이웃 자동 제외**: 블로그 주인 ID 자동 추출 및 `BuddyListManage.naver` 이웃 목록 일괄 동기화(최대 300페이지, 병렬 배치 + 취소 지원)
- **다중 페이지 통합 스캔 (`1 / 3 / 5페이지`)**: 여러 페이지의 댓글을 한 표에 이어 붙여 20건 단위 배치로 스캔하고 한 번에 `차단 후 삭제`
- **로컬 API 키 관리**: 확장 프로그램 팝업(`popup.html`)에서 본인의 무료 Gemini API 키를 `chrome.storage.local`에 안전하게 저장

## 로컬 설치 방법

1. Chrome에서 `chrome://extensions` 접속 후 우측 상단 **개발자 모드** 활성화
2. **압축해제된 확장 프로그램을 로드합니다** 클릭 후 이 폴더 선택
3. 크롬 우측 상단 확장 프로그램 아이콘을 눌러 Gemini API 키 입력 후 저장

## 스토어 배포용 패키징

```bash
zip -r ai-comment-blocker-for-naver-blog-v1.0.2.zip \
  manifest.json background.js bridge.js content.js popup.html popup.js icons/ \
  -x "*.DS_Store"
```
