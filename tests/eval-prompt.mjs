import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const apiKey = (process.env.GEMINI_API_KEY || "").trim();
if (!apiKey) {
  console.error("사용법: GEMINI_API_KEY=<내_API_키> node tests/eval-prompt.mjs");
  process.exit(1);
}

// background.js의 실제 analyzeComments()를 그대로 로드해 테스트 (프롬프트·스키마 중복 방지)
const bgSource = fs.readFileSync(path.join(rootDir, "background.js"), "utf8");
const sandbox = {
  console,
  fetch,
  AbortController,
  setTimeout,
  clearTimeout,
  encodeURIComponent,
  Set,
  Promise,
  JSON,
  Error,
  chrome: {
    runtime: {
      onMessage: { addListener() {} },
      lastError: null
    },
    storage: {
      local: {
        get(_defaults, cb) {
          cb({ geminiApiKey: apiKey });
        }
      }
    },
    tabs: {
      sendMessage(_tabId, msg, _opts, cb) {
        if (msg?.text) console.log(`[상태] ${msg.text}`);
        if (cb) cb();
      }
    }
  }
};

vm.createContext(sandbox);
vm.runInContext(`${bgSource}\nthis.__analyzeComments = analyzeComments;`, sandbox);
const analyzeComments = sandbox.__analyzeComments;

const cases = JSON.parse(fs.readFileSync(path.join(__dirname, "cases.json"), "utf8"));
const payload = cases.map((item, index) => ({
  index,
  postTitle: item.postTitle,
  content: item.content
}));

const BATCH_SIZE = 20;
const resultMap = new Map();

console.log(`총 ${cases.length}건 프롬프트 평가 시작...\n`);

for (let i = 0; i < payload.length; i += BATCH_SIZE) {
  const batch = payload.slice(i, i + BATCH_SIZE);
  const results = await analyzeComments(batch, null);
  results.forEach((r) => resultMap.set(r.index, r));
}

let passed = 0;
let falsePositives = 0;
let falseNegatives = 0;

cases.forEach((item, index) => {
  const res = resultMap.get(index);
  const actualAi = Boolean(res?.isAi);
  const ok = actualAi === item.expectedAi;

  if (ok) {
    passed++;
  } else if (actualAi && !item.expectedAi) {
    falsePositives++;
  } else {
    falseNegatives++;
  }

  const mark = ok ? "PASS" : "FAIL";
  const expLabel = item.expectedAi ? "AI   " : "HUMAN";
  const actLabel = actualAi ? "AI   " : "HUMAN";
  const reason = res?.reason || "(응답 없음)";

  console.log(`[${mark}] ${item.id.padEnd(26)} 기대:${expLabel} 실제:${actLabel} | ${reason}`);
  if (!ok) {
    console.log(`       메모: ${item.note}`);
    console.log(`       댓글: ${item.content}`);
  }
});

const accuracy = ((passed / cases.length) * 100).toFixed(1);
console.log("\n----------------------------------------");
console.log(`결과: ${passed}/${cases.length} 통과 (${accuracy}%)`);
console.log(`오탐(사람→AI): ${falsePositives}건 | 미탐(AI→사람): ${falseNegatives}건`);

if (passed !== cases.length) {
  process.exit(1);
}
