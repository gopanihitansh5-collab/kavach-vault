// Regenerate the committed judge console snapshot (proof/judge_page.html) from the proof pack.
// Usage: npx tsx scripts/build_judge_page.ts
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildJudgeModel, renderJudgeHtml } from "../app/src/judge.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const html = renderJudgeHtml(buildJudgeModel(root));
fs.writeFileSync(path.join(root, "proof/judge_page.html"), html);
console.log(`proof/judge_page.html written (${html.length} bytes)`);
