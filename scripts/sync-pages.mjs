// 从各作品的原仓库同步最新页面到 pages/<id>/index.html。
// catalog.json 中带 "source": "owner/repo" 的条目会被同步：
//   - 取原仓库默认分支的 index.html（或 "sourcePath" 指定的文件）
//   - 自动加上作品信息条脚本（返回按钮 + 作者/时间/地点）和页面描述
//   - "completed"（作品完成时间）更新为原仓库最后一次提交的日期（加州时间）
// 私有仓库需要环境变量 SYNC_TOKEN（有读取权限的 GitHub token）；公开仓库不需要。
// 用法：node scripts/sync-pages.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const root = new URL("../", import.meta.url);
const token = process.env.SYNC_TOKEN || process.env.GITHUB_TOKEN || "";
const headers = { "User-Agent": "xuexi-site-sync", Accept: "application/vnd.github+json" };
if (token) headers.Authorization = `Bearer ${token}`;

const catalogPath = new URL("catalog.json", root);
const catalog = JSON.parse(readFileSync(catalogPath, "utf8"));
const pacificDate = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date(iso));
const escAttr = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

let changed = [];
let failed = [];

for (const p of catalog.pages) {
  if (!p.source) continue;
  const file = p.sourcePath || "index.html";
  try {
    const commits = await fetch(`https://api.github.com/repos/${p.source}/commits?per_page=1&path=${encodeURIComponent(file)}`, { headers });
    if (!commits.ok) throw new Error(`读取提交记录失败 HTTP ${commits.status}`);
    const [last] = await commits.json();
    const raw = await fetch(`https://api.github.com/repos/${p.source}/contents/${file}`, {
      headers: { ...headers, Accept: "application/vnd.github.raw" },
    });
    if (!raw.ok) throw new Error(`读取 ${file} 失败 HTTP ${raw.status}`);
    let html = await raw.text();

    // 页面描述（原页面没有时才加）
    if (!/<meta\s+name=["']description["']/i.test(html) && p.summary) {
      const meta = `<meta name="description" content="${escAttr(p.title + "：" + p.summary + " 知新学习站免费学习页面。")}">`;
      html = /<meta charset[^>]*>/i.test(html) ? html.replace(/(<meta charset[^>]*>)/i, `$1\n${meta}`) : meta + "\n" + html;
    }
    // 作品信息条
    const tag = `<script src="../../assets/page-info.js" data-id="${p.id}"></script>`;
    if (!html.includes("assets/page-info.js")) {
      if (/<\/body>/i.test(html)) html = html.replace(/<\/body>/i, `${tag}\n</body>`);
      else if (/<\/html>/i.test(html)) html = html.replace(/<\/html>/i, `${tag}\n</html>`);
      else html += `\n${tag}\n`;
    }

    const outDir = new URL(`pages/${p.id}/`, root);
    mkdirSync(outDir, { recursive: true });
    const outFile = new URL("index.html", outDir);
    let old = "";
    try { old = readFileSync(outFile, "utf8"); } catch {}
    if (old !== html) { writeFileSync(outFile, html); changed.push(p.id); }

    if (last) {
      const d = pacificDate(last.commit.committer.date);
      if (p.completed !== d) { p.completed = d; if (!changed.includes(p.id)) changed.push(p.id); }
      p.sourceCommit = last.sha.slice(0, 7);
    }
    console.log(`✓ ${p.id} ← ${p.source}@${last ? last.sha.slice(0, 7) : "?"}`);
  } catch (e) {
    failed.push(p.id);
    console.log(`✗ ${p.id} ← ${p.source}: ${e.message}${token ? "" : "（私有仓库需要设置 SYNC_TOKEN）"}`);
  }
}

writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + "\n");
console.log(changed.length ? `已更新：${changed.join("、")}` : "所有页面都已是最新版本。");
if (failed.length) console.log(`未能同步：${failed.join("、")}`);
