// 共享：Supabase 客户端 + 登录/注册弹窗。首页和后台都用它。
(function () {
  const cfg = window.SITE_CONFIG || {};
  const ready = !!(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase);
  const sb = ready ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const maskEmail = (e) => {
    if (!e || !e.includes("@")) return "匿名";
    const [u, d] = e.split("@");
    return u.slice(0, 2) + "***@" + d;
  };
  const fmtTime = (t) => {
    const d = new Date(t);
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  const zhError = (msg) => {
    const m = String(msg || "");
    if (/Invalid login credentials/i.test(m)) return "邮箱或密码不正确。";
    if (/Email not confirmed/i.test(m)) return "邮箱还没验证，请先点击验证邮件里的链接。";
    if (/already registered|already been registered/i.test(m)) return "这个邮箱已经注册过了，请直接登录。";
    if (/Password should be at least/i.test(m)) return "密码至少 6 位。";
    if (/rate limit|too many/i.test(m)) return "操作太频繁，请过几分钟再试。";
    if (/valid email|invalid email/i.test(m)) return "请输入有效的邮箱地址。";
    return m || "出错了，请稍后再试。";
  };

  // ---------- 登录弹窗 ----------
  const dlgHtml = `
  <dialog id="authDlg">
    <form class="dlg" method="dialog" id="authForm">
      <h3 id="authTitle">登录 / 注册</h3>
      <div class="hint">用邮箱登记即可。留言时会显示打码后的邮箱ID，例如 ab***@gmail.com。</div>
      <div class="tabs" role="tablist">
        <button type="button" data-mode="login" class="on">登录</button>
        <button type="button" data-mode="signup">注册</button>
        <button type="button" data-mode="reset">忘记密码</button>
      </div>
      <label for="authEmail">邮箱</label>
      <input id="authEmail" type="email" autocomplete="email" required placeholder="you@example.com">
      <div id="pwWrap">
        <label for="authPw">密码</label>
        <input id="authPw" type="password" autocomplete="current-password" minlength="6" placeholder="至少 6 位">
      </div>
      <div class="error" id="authErr"></div>
      <div class="actions">
        <button type="button" class="btn" id="authCancel">取消</button>
        <button type="submit" class="btn primary" id="authGo">登录</button>
      </div>
    </form>
  </dialog>
  <dialog id="pwDlg">
    <form class="dlg" method="dialog" id="pwForm">
      <h3>设置新密码</h3>
      <label for="newPw">新密码</label>
      <input id="newPw" type="password" autocomplete="new-password" minlength="6" required>
      <div class="error" id="pwErr"></div>
      <div class="actions"><button type="submit" class="btn primary">保存</button></div>
    </form>
  </dialog>`;
  document.body.insertAdjacentHTML("beforeend", dlgHtml);

  const $ = (id) => document.getElementById(id);
  let mode = "login";
  function setMode(m) {
    mode = m;
    document.querySelectorAll("#authDlg .tabs button").forEach((b) => b.classList.toggle("on", b.dataset.mode === m));
    $("pwWrap").style.display = m === "reset" ? "none" : "";
    $("authPw").autocomplete = m === "signup" ? "new-password" : "current-password";
    $("authGo").textContent = { login: "登录", signup: "注册", reset: "发送重置邮件" }[m];
    $("authErr").textContent = "";
  }
  document.querySelectorAll("#authDlg .tabs button").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));
  $("authCancel").addEventListener("click", () => $("authDlg").close());

  $("authForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!sb) return;
    const email = $("authEmail").value.trim();
    const password = $("authPw").value;
    const err = $("authErr");
    err.textContent = "";
    $("authGo").disabled = true;
    try {
      const redirectTo = location.origin + location.pathname;
      if (mode === "login") {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        $("authDlg").close();
      } else if (mode === "signup") {
        if (password.length < 6) throw new Error("Password should be at least 6");
        const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } });
        if (error) throw error;
        if (data.session) { $("authDlg").close(); }
        else { err.style.color = "var(--accent)"; err.textContent = "注册成功！请去邮箱点击验证链接，然后回来登录。"; }
      } else {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo });
        if (error) throw error;
        err.style.color = "var(--accent)";
        err.textContent = "重置邮件已发送，请查收邮箱（也看看垃圾邮件）。";
      }
    } catch (ex) {
      err.style.color = "";
      err.textContent = zhError(ex.message);
    } finally {
      $("authGo").disabled = false;
    }
  });

  $("pwForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const { error } = await sb.auth.updateUser({ password: $("newPw").value });
    if (error) { $("pwErr").textContent = zhError(error.message); return; }
    $("pwDlg").close();
    alert("新密码已保存。");
  });

  const listeners = [];
  let currentUser = null;
  if (sb) {
    sb.auth.onAuthStateChange((event, session) => {
      currentUser = session?.user || null;
      if (event === "PASSWORD_RECOVERY") $("pwDlg").showModal();
      listeners.forEach((fn) => fn(currentUser));
    });
  }

  window.Site = {
    sb, ready, esc, maskEmail, fmtTime, zhError,
    get user() { return currentUser; },
    openLogin(m = "login") { if (!sb) return; setMode(m); $("authDlg").showModal(); },
    async logout() { if (sb) await sb.auth.signOut(); },
    onAuth(fn) { listeners.push(fn); fn(currentUser); },
  };
})();
