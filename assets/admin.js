// 站长后台：查看 / 隐藏 / 删除留言，以站长身份回复，管理自动回复规则，查看用户
(function () {
  const { sb, esc, fmtTime, zhError } = window.Site;
  const $ = (id) => document.getElementById(id);
  let rows = [];

  if (!sb) {
    $("gate").innerHTML = "还没有配置 Supabase。请先按 README 的步骤填写 <code>assets/config.js</code>。";
    return;
  }
  $("loginBtn").addEventListener("click", () => window.Site.openLogin("login"));
  $("logoutBtn").addEventListener("click", () => window.Site.logout());

  window.Site.onAuth(async (user) => {
    $("loginBtn").hidden = !!user;
    $("logoutBtn").hidden = !user;
    $("who").textContent = user ? user.email : "";
    $("panel").hidden = true;
    if (!user) { $("gate").hidden = false; $("gate").textContent = "请先用管理员邮箱登录。"; return; }
    const { data: ok } = await sb.rpc("is_admin");
    if (!ok) {
      $("gate").hidden = false;
      $("gate").innerHTML = `当前账号 <b>${esc(user.email)}</b> 不是管理员。请在 Supabase SQL Editor 运行：<br><code>insert into public.admins (email) values ('${esc(user.email)}');</code>`;
      return;
    }
    $("gate").hidden = true;
    $("panel").hidden = false;
    loadAll();
  });

  document.querySelectorAll("#tabs button").forEach((b) => b.addEventListener("click", () => {
    document.querySelectorAll("#tabs button").forEach((x) => x.classList.toggle("on", x === b));
    document.querySelectorAll("[data-p]").forEach((s) => (s.hidden = s.dataset.p !== b.dataset.t));
  }));

  async function loadAll() { await Promise.all([loadComments(), loadFaq(), loadUsers()]); }

  async function loadComments() {
    const days = Number($("fRange").value);
    const since = new Date(Date.now() - days * 864e5).toISOString();
    const { data, error } = await sb.rpc("admin_comments", { since });
    if (error) { $("cBody").innerHTML = `<tr><td colspan="4">${esc(zhError(error.message))}</td></tr>`; return; }
    rows = data || [];
    const users = rows.filter((r) => r.kind === "user");
    const pending = users.filter((r) => r.is_question && !r.replied && !r.hidden);
    const week = users.filter((r) => Date.now() - new Date(r.created_at) < 7 * 864e5);
    $("stats").innerHTML = [
      [users.length, `用户留言（${days} 天）`], [week.length, "本周新留言"],
      [pending.length, "待站长回复的提问"], [rows.filter((r) => r.hidden).length, "已隐藏"],
    ].map(([n, t]) => `<div class="stat"><b>${n}</b><span>${t}</span></div>`).join("");
    renderComments();
  }

  function renderComments() {
    const v = $("fView").value;
    const list = rows.filter((r) =>
      v === "pending" ? r.kind === "user" && r.is_question && !r.replied && !r.hidden
      : v === "user" ? r.kind === "user"
      : v === "hidden" ? r.hidden : true);
    $("cBody").innerHTML = list.length ? list.map((r) => `
      <tr class="${r.hidden ? "is-hidden" : ""}">
        <td style="white-space:nowrap">${fmtTime(r.created_at)}<br><span class="hint">#${r.id}${r.parent_id ? " ↳ #" + r.parent_id : ""}</span></td>
        <td>${esc(r.author)}<br><span class="hint">${esc(r.email || (r.kind === "auto" ? "系统" : ""))}</span>
          ${r.is_question ? '<br><span class="badge q">提问</span>' : ""}${r.replied ? ' <span class="badge admin">已回复</span>' : ""}</td>
        <td class="body-cell">${esc(r.body)}</td>
        <td style="white-space:nowrap">
          ${r.kind !== "auto" && !r.parent_id ? `<button class="btn small" data-act="reply" data-id="${r.id}">回复</button>` : ""}
          <button class="btn small" data-act="${r.hidden ? "show" : "hide"}" data-id="${r.id}">${r.hidden ? "恢复" : "隐藏"}</button>
          <button class="btn small danger" data-act="del" data-id="${r.id}">删除</button>
        </td>
      </tr>`).join("") : `<tr><td colspan="4" class="hint">没有符合条件的留言。</td></tr>`;
  }

  $("cBody").addEventListener("click", async (e) => {
    const b = e.target.closest("button[data-act]");
    if (!b) return;
    const id = Number(b.dataset.id);
    const act = b.dataset.act;
    let error;
    if (act === "hide" || act === "show") ({ error } = await sb.from("comments").update({ hidden: act === "hide" }).eq("id", id));
    if (act === "del") { if (!confirm(`永久删除留言 #${id}（连同它的回复）？`)) return; ({ error } = await sb.from("comments").delete().eq("id", id)); }
    if (act === "reply") {
      const body = prompt(`以“站长”身份回复 #${id}：`);
      if (!body || !body.trim()) return;
      ({ error } = await sb.from("comments").insert({ body: body.trim(), parent_id: id, kind: "admin" }));
    }
    if (error) alert(zhError(error.message));
    loadComments();
  });
  $("fView").addEventListener("change", renderComments);
  $("fRange").addEventListener("change", loadComments);
  $("refreshBtn").addEventListener("click", loadAll);
  $("exportBtn").addEventListener("click", () => {
    const head = ["id", "parent_id", "kind", "author", "email", "is_question", "hidden", "created_at", "body"];
    const q = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
    const csv = "﻿" + [head.join(","), ...rows.map((r) => head.map((h) => q(r[h])).join(","))].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `comments-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  });

  // 自动回复规则
  async function loadFaq() {
    const { data } = await sb.from("faq").select("*").order("id");
    $("faqBody").innerHTML = (data || []).map((f) => `<tr>
      <td>${f.keywords.map((k) => `<span class="tag">${esc(k)}</span>`).join(" ")}</td>
      <td class="body-cell">${esc(f.answer)}</td>
      <td><button class="btn small danger" data-faq="${f.id}">删除</button></td></tr>`).join("")
      || `<tr><td colspan="3" class="hint">还没有规则。</td></tr>`;
  }
  $("faqBody").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-faq]");
    if (!b || !confirm("删除这条自动回复规则？")) return;
    await sb.from("faq").delete().eq("id", b.dataset.faq);
    loadFaq();
  });
  $("faqForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const keywords = $("faqKw").value.split(/[,，、\s]+/).map((s) => s.trim()).filter(Boolean);
    const { error } = await sb.from("faq").insert({ keywords, answer: $("faqAns").value.trim() });
    if (error) { $("faqErr").textContent = zhError(error.message); return; }
    $("faqKw").value = ""; $("faqAns").value = ""; $("faqErr").textContent = "";
    loadFaq();
  });

  async function loadUsers() {
    const { data, error } = await sb.rpc("admin_users");
    if (error) { $("uBody").innerHTML = `<tr><td colspan="4">${esc(zhError(error.message))}</td></tr>`; return; }
    $("uBody").innerHTML = (data || []).map((u) => `<tr><td>${esc(u.email)}</td><td>${fmtTime(u.created_at)}</td>
      <td>${u.last_sign_in_at ? fmtTime(u.last_sign_in_at) : "—"}</td><td>${u.comment_count}</td></tr>`).join("")
      || `<tr><td colspan="4" class="hint">还没有注册用户。</td></tr>`;
  }
})();
