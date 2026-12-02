// 每周留言汇总：读取最近 N 天的公开留言，生成 Markdown。
// 用法：node scripts/digest.mjs [天数=7] [输出文件]
// 只用 anon（公开）密钥，读到的与网页上公开显示的一致（邮箱已打码）。
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const days = Number(process.argv[2] || 7);
const out = process.argv[3];
const cfgText = readFileSync(new URL("../assets/config.js", import.meta.url), "utf8");
const pick = (k) => (cfgText.match(new RegExp(k + '\\s*:\\s*"([^"]*)"')) || [])[1] || "";
const url = process.env.SUPABASE_URL || pick("supabaseUrl");
const key = process.env.SUPABASE_ANON_KEY || pick("supabaseAnonKey");

const end = new Date();
const start = new Date(end - days * 864e5);
const d = (t) => new Date(t).toISOString().slice(0, 10);
let md = `# 留言周报 ${d(start)} ～ ${d(end)}\n\n`;

if (!url || !key) {
  md += "留言区尚未连接 Supabase（assets/config.js 未填写），本周没有可汇总的留言。\n";
} else {
  const q = `${url}/rest/v1/comments?select=id,parent_id,author,body,kind,is_question,created_at&created_at=gte.${start.toISOString()}&order=created_at.asc`;
  const res = await fetch(q, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${await res.text()}`);
  const rows = await res.json();
  const user = rows.filter((r) => r.kind === "user");
  const qs = user.filter((r) => r.is_question);
  const replied = new Set(rows.filter((r) => r.kind === "admin").map((r) => r.parent_id));
  const pending = qs.filter((r) => !replied.has(r.id));
  const people = new Set(user.map((r) => r.author));
  const line = (r) => `- **${r.author}**（${d(r.created_at)}，#${r.id}）：${r.body.replace(/\s+/g, " ").slice(0, 300)}`;

  md += `| 项目 | 数量 |\n|---|---|\n| 新留言 | ${user.length} |\n| 留言人数 | ${people.size} |\n| 提问 | ${qs.length} |\n| 待站长回复的提问 | ${pending.length} |\n| 自动回复 | ${rows.filter((r) => r.kind === "auto").length} |\n\n`;
  md += `## 待站长回复的提问\n\n${pending.length ? pending.map(line).join("\n") : "无"}\n\n`;
  md += `## 其他留言\n\n${user.filter((r) => !r.is_question).map(line).join("\n") || "无"}\n\n`;
  md += `> 已自动回复的提问也列在上面，自动回复只是初步答复；在后台 admin.html 可以以“站长”身份补充回复。\n`;
}

if (out) { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, md); }
console.log(md);
