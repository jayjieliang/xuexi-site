// 学习页面信息条：返回首页 + 作者 / 完成时间 / 上线时间 / 地点。
// 用法：在学习页面末尾加一行
//   <script src="../../assets/page-info.js" data-id="页面id"></script>
// 信息从 catalog.json 中同 id 的条目读取（completed、published、author、location）。
(function () {
  const me = document.currentScript;
  const id = me && me.dataset.id;
  const root = new URL("../", me.src).href; // 站点根目录
  const DEFAULTS = { author: "Jay Liang", location: "Fremont, California" };

  const css = `
  .xx-info{position:fixed;left:12px;bottom:12px;z-index:2147483000;max-width:calc(100vw - 24px);
    background:#1f6f5c;color:#fff;border-radius:14px;box-shadow:0 4px 16px rgba(0,0,0,.28);
    font:13px/1.55 -apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;}
  .xx-info a{color:#fff;text-decoration:none;font-weight:600;font-size:14px}
  .xx-info .xx-top{display:flex;align-items:center;gap:10px;padding:6px 8px 6px 12px}
  .xx-info button{all:unset;cursor:pointer;opacity:.8;padding:0 6px;font-size:16px;line-height:1}
  .xx-info button:hover{opacity:1}
  .xx-info .xx-meta{padding:0 12px 8px;opacity:.92;border-top:1px solid rgba(255,255,255,.2);padding-top:6px}
  .xx-info .xx-meta div{white-space:nowrap}
  .xx-info.xx-min .xx-meta{display:none}
  .xx-foot{margin:48px auto 72px;padding:14px 16px;max-width:720px;border-top:1px solid rgba(127,127,127,.35);
    color:inherit;opacity:.75;text-align:center;font:13px/1.8 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif}
  @media print{.xx-info{display:none}}`;

  function render(p) {
    const info = Object.assign({}, DEFAULTS, p || {});
    const rows = [
      ["作者", info.author],
      ["作品完成时间", info.completed],
      ["作品上线时间", info.published],
      ["地点", info.location],
    ].filter((r) => r[1]);
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

    const st = document.createElement("style");
    st.textContent = css;
    document.head.appendChild(st);

    const box = document.createElement("div");
    box.className = "xx-info";
    box.innerHTML = `<div class="xx-top"><a href="${root}">← 返回知新学习站</a>
      <button type="button" aria-label="收起或展开作品信息" title="收起 / 展开">–</button></div>
      <div class="xx-meta">${rows.map((r) => `<div>${r[0]}：${esc(r[1])}</div>`).join("")}</div>`;
    const btn = box.querySelector("button");
    let min = false;
    try { min = localStorage.getItem("xx-info-min") === "1"; } catch (e) {}
    const apply = () => { box.classList.toggle("xx-min", min); btn.textContent = min ? "ⓘ" : "–"; };
    btn.addEventListener("click", () => { min = !min; apply(); try { localStorage.setItem("xx-info-min", min ? "1" : "0"); } catch (e) {} });
    apply();
    document.body.appendChild(box);

    const foot = document.createElement("div");
    foot.className = "xx-foot";
    foot.innerHTML = rows.map((r) => `${r[0]}：${esc(r[1])}`).join(" · ") +
      `<br><a href="${root}" style="color:inherit">知新学习站</a> · 免费开放浏览`;
    document.body.appendChild(foot);
  }

  function start() {
    fetch(root + "catalog.json", { cache: "no-cache" })
      .then((r) => r.json())
      .then((d) => render((d.pages || []).find((p) => p.id === id)))
      .catch(() => render(null));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
