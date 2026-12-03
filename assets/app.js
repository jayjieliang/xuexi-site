// 首页：学习目录 + 共同留言区
(function () {
  const { esc, fmtTime } = window.Site;
  const $ = (id) => document.getElementById(id);
  $("year").textContent = new Date().getFullYear();

  // ---------- 学习目录 ----------
  let pages = [];
  let cat = "全部";
  function renderCatalog() {
    const q = $("search").value.trim().toLowerCase();
    const list = pages.filter((p) => {
      if (cat !== "全部" && p.category !== cat) return false;
      if (!q) return true;
      return [p.title, p.summary, p.category, ...(p.tags || [])].join(" ").toLowerCase().includes(q);
    });
    $("grid").innerHTML = list.length
      ? list.map((p) => {
          const ext = /^https?:/.test(p.url);
          return `<a class="card" href="${esc(p.url)}"${ext ? ' target="_blank" rel="noopener"' : ""}>
            <div class="icon">${esc(p.icon || "📘")}</div>
            <h3>${esc(p.title)}</h3>
            <p>${esc(p.summary)}</p>
            <div class="meta">
              <span class="tag cat">${esc(p.category || "综合")}</span>
              ${p.level ? `<span class="tag">${esc(p.level)}</span>` : ""}
              ${(p.tags || []).slice(0, 3).map((t) => `<span class="tag">${esc(t)}</span>`).join("")}
            </div>
          </a>`;
        }).join("")
      : `<div class="empty">没有找到匹配的页面，换个关键词试试。</div>`;
  }
  function renderChips() {
    const cats = ["全部", ...new Set(pages.map((p) => p.category || "综合"))];
    $("catChips").innerHTML = cats.map((c) => `<button class="chip${c === cat ? " on" : ""}" data-c="${esc(c)}">${esc(c)}</button>`).join("");
    $("catChips").querySelectorAll(".chip").forEach((b) => b.addEventListener("click", () => { cat = b.dataset.c; renderChips(); renderCatalog(); }));
  }
  fetch("catalog.json", { cache: "no-cache" })
    .then((r) => r.json())
    .then((d) => {
      pages = (d.pages || []).sort((a, b) => String(b.published || "").localeCompare(String(a.published || "")));
      $("statPages").textContent = pages.length;
      $("statCats").textContent = new Set(pages.map((p) => p.category || "综合")).size;
      renderChips();
      renderCatalog();
    })
    .catch(() => { $("grid").innerHTML = `<div class="empty">目录加载失败，请刷新重试。</div>`; });
  $("search").addEventListener("input", renderCatalog);

  // ---------- 留言区 ----------
  const sb = window.Site.sb;
  const PAGE = 20;
  let loaded = 0;
  let threads = [];

  if (!sb) {
    $("composerBox").innerHTML = `<div class="notice">留言区正在准备中，很快开放。学习页面已经可以免费浏览。</div>`;
    return;
  }

  $("loginBtn").addEventListener("click", () => window.Site.openLogin());
  $("logoutBtn").addEventListener("click", () => window.Site.logout());

  window.Site.onAuth((user) => {
    $("loginBtn").hidden = !!user;
    $("logoutBtn").hidden = !user;
    $("userChip").textContent = user ? "我的ID：" + window.Site.maskEmail(user.email) : "";
    renderComposer(user);
    renderMsgs();
  });

  function renderComposer(user) {
    if (!user) {
      $("composerBox").innerHTML = `<div class="composer"><div class="row" style="margin:0">
        <span>登录后即可留言、提问。浏览学习页面不需要登录。</span>
        <button class="btn primary" id="loginInline">登录 / 注册</button></div></div>`;
      $("loginInline").addEventListener("click", () => window.Site.openLogin());
      return;
    }
    $("composerBox").innerHTML = `<form class="composer" id="postForm">
      <textarea id="postBody" maxlength="2000" placeholder="写下你的想法、建议或问题……（提问会收到自动回复）" required></textarea>
      <div class="row">
        <span class="hint">将显示为：<b>${esc(window.Site.maskEmail(user.email))}</b></span>
        <button class="btn primary" type="submit" id="postBtn">发布留言</button>
      </div>
      <div class="error" id="postErr"></div>
    </form>`;
    $("postForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const body = $("postBody").value.trim();
      if (!body) return;
      $("postBtn").disabled = true;
      const { error } = await sb.from("comments").insert({ body });
      $("postBtn").disabled = false;
      if (error) { $("postErr").textContent = window.Site.zhError(error.message); return; }
      $("postBody").value = "";
      $("postErr").textContent = "";
      await reload();
    });
  }

  async function fetchThreads(from, to) {
    const { data: tops, error } = await sb.from("comments")
      .select("id,author,body,kind,is_question,created_at,user_id")
      .is("parent_id", null).order("created_at", { ascending: false }).range(from, to);
    if (error) throw error;
    if (!tops.length) return [];
    const { data: reps } = await sb.from("comments")
      .select("id,parent_id,author,body,kind,is_question,created_at,user_id")
      .in("parent_id", tops.map((t) => t.id)).order("created_at", { ascending: true });
    return tops.map((t) => ({ ...t, replies: (reps || []).filter((r) => r.parent_id === t.id) }));
  }

  async function reload() {
    try {
      threads = await fetchThreads(0, Math.max(loaded, PAGE) - 1);
      loaded = Math.max(loaded, PAGE);
      $("moreBtn").hidden = threads.length < loaded;
      renderMsgs();
    } catch (ex) {
      $("msgList").innerHTML = `<div class="empty">留言加载失败：${esc(window.Site.zhError(ex.message))}</div>`;
    }
  }
  $("moreBtn").addEventListener("click", async () => {
    const more = await fetchThreads(loaded, loaded + PAGE - 1);
    threads = threads.concat(more);
    loaded += PAGE;
    $("moreBtn").hidden = more.length < PAGE;
    renderMsgs();
  });

  function msgHtml(m, isReply) {
    const me = window.Site.user;
    const badge = m.kind === "auto" ? `<span class="badge auto">自动回复</span>`
      : m.kind === "admin" ? `<span class="badge admin">站长</span>`
      : m.is_question ? `<span class="badge q">提问</span>` : "";
    const mine = me && m.user_id === me.id;
    return `<div class="msg" data-id="${m.id}">
      <div class="msg-head"><span class="msg-author">${esc(m.author)}</span>${badge}<span>${fmtTime(m.created_at)}</span></div>
      <div class="msg-body">${esc(m.body)}</div>
      <div class="msg-actions">
        ${!isReply && me ? `<button class="linkbtn" data-reply="${m.id}">回复</button>` : ""}
        ${mine ? `<button class="linkbtn" data-del="${m.id}">删除</button>` : ""}
      </div>
      ${!isReply && m.replies?.length ? `<div class="replies">${m.replies.map((r) => msgHtml(r, true)).join("")}</div>` : ""}
      ${!isReply ? `<div class="reply-box" id="rb-${m.id}"></div>` : ""}
    </div>`;
  }

  function renderMsgs() {
    $("msgList").innerHTML = threads.length
      ? `<div class="board">${threads.map((t) => msgHtml(t, false)).join("")}</div>`
      : `<div class="empty">还没有留言，来写第一条吧。</div>`;
    $("msgList").querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", async () => {
      if (!confirm("确定删除这条留言？")) return;
      await sb.from("comments").delete().eq("id", b.dataset.del);
      reload();
    }));
    $("msgList").querySelectorAll("[data-reply]").forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.reply;
      const box = $("rb-" + id);
      if (box.innerHTML) { box.innerHTML = ""; return; }
      box.innerHTML = `<form class="composer" style="margin-top:10px"><textarea maxlength="2000" required placeholder="写下你的回复……"></textarea>
        <div class="row"><span class="error"></span><button class="btn primary small" type="submit">回复</button></div></form>`;
      const f = box.querySelector("form");
      f.addEventListener("submit", async (e) => {
        e.preventDefault();
        const body = f.querySelector("textarea").value.trim();
        if (!body) return;
        const { error } = await sb.from("comments").insert({ body, parent_id: Number(id) });
        if (error) { f.querySelector(".error").textContent = window.Site.zhError(error.message); return; }
        reload();
      });
    }));
  }

  reload();
})();
