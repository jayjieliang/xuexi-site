# 知新学习站

免费的中文交互式学习网页合集。所有学习页面免费开放浏览，不需要登录；登录（邮箱 + 密码）只用于在共同留言区留言。

- 网站地址：https://jayjieliang.github.io/xuexi-site/
- 站长后台：https://jayjieliang.github.io/xuexi-site/admin.html （用管理员邮箱登录）
- 数据库控制台：https://supabase.com/dashboard （Jay 的 Supabase 账号）

全部使用免费服务：GitHub Pages（网页托管）+ Supabase 免费版（邮箱登录 + 留言数据库）+ GitHub Actions（每周汇总）。

## 目录结构

| 路径 | 作用 |
|---|---|
| `index.html` | 首页：学习目录 + 共同留言区 |
| `catalog.json` | 学习目录数据，首页自动读取 |
| `pages/<名字>/index.html` | 每个学习页面一个文件夹 |
| `pages/_template/` | 新页面模板 |
| `admin.html` | 站长后台 |
| `assets/config.js` | 站点名称、Supabase 地址和公开密钥 |
| `supabase/schema.sql` | 数据库结构、自动回复、权限规则 |
| `scripts/digest.mjs` | 生成留言周报 |
| `.github/workflows/weekly-digest.yml` | 每周一北京时间 07:17 自动生成周报到 `digests/` |
| `docs/推广清单.md` | 免费推广渠道和步骤 |

## 添加一个学习页面（“check in”）

1. 在 `pages/` 下新建文件夹，名字用英文或拼音，例如 `pages/fractions/`。
2. 把设计好的网页放进去，命名为 `index.html`（单文件 HTML 最省事），并在 `</body>` 前加一行：
   `<script src="../../assets/page-info.js" data-id="fractions"></script>`
   它会自动加上“返回知新学习站”按钮，以及作者、完成时间、上线时间、地点信息。
3. 在 `catalog.json` 的 `pages` 里加一条：

```json
{
  "id": "fractions",
  "title": "分数的直觉",
  "summary": "一句话到两句话的介绍。",
  "url": "pages/fractions/",
  "category": "数学",
  "tags": ["分数", "小学"],
  "level": "入门",
  "icon": "🍕",
  "author": "Jay Liang",
  "completed": "2026-12-08",
  "published": "2026-12-10",
  "location": "Fremont, California"
}
```

`completed` 是作品完成时间（一般取原仓库最后一次提交的日期），`published` 是挂到本站的日期，都按加州时间。

`url` 也可以填外部链接（以 `https://` 开头），卡片会在新标签页打开。

4. 在 `sitemap.xml` 加一行这个页面的地址，方便搜索引擎收录。
5. 提交到 `main` 分支，一两分钟后网站自动更新。

也可以直接把网页文件发到项目里，让 Claude 帮你收录。

## 第一次上线：需要 Jay 亲自完成的步骤（全部免费）

### A. 打开 GitHub Pages（2 分钟）

1. 打开 https://github.com/jayjieliang/xuexi-site/settings ，最下方 Danger Zone → Change visibility → 改为 **Public**。
   （免费账号只能给公开仓库开 Pages。仓库里没有任何密码或私密信息。）
2. 打开 https://github.com/jayjieliang/xuexi-site/settings/pages ，Source 选 **Deploy from a branch**，Branch 选 `main`、`/ (root)`，保存。
3. 一两分钟后访问 https://jayjieliang.github.io/xuexi-site/ 。

### B. 创建 Supabase 免费项目（10 分钟）

1. 打开 https://supabase.com ，用 GitHub 账号登录，New project：名字 `xuexi-site`，地区选 **Singapore** 或 **Tokyo**（离中国近），设置一个数据库密码（自己保存，不要发给任何人）。
2. 左侧 **SQL Editor** → New query → 粘贴 `supabase/schema.sql` 全部内容 → Run。
3. 再运行一行，把自己设为管理员（换成你的邮箱）：
   ```sql
   insert into public.admins (email) values ('你的邮箱') on conflict do nothing;
   ```
4. **Authentication → URL Configuration**：Site URL 填 `https://jayjieliang.github.io/xuexi-site/`，Redirect URLs 加 `https://jayjieliang.github.io/xuexi-site/**`。
5. **Authentication → Sign In / Providers → Email**：保持 Email 开启。
   - 建议先关闭 **Confirm email**：Supabase 免费自带的邮件服务每小时只能发很少几封，关掉后注册不需要收验证邮件，立即可用。
   - 以后访问量大了，再按下面 C 配置免费的发信服务，然后打开 Confirm email。
6. **Project Settings → API**：复制 **Project URL** 和 **anon public** key，发给 Claude（或自己填到 `assets/config.js`）。
   anon key 本来就是公开的，可以放心发送。**service_role key 不要发给任何人。**

### C.（可选）免费发信服务

Supabase 自带邮件只适合测试。需要“忘记密码”邮件稳定送达时：在 https://resend.com （每月 3000 封免费）或 https://www.brevo.com （每天 300 封免费）注册，拿到 SMTP 信息，填到 Supabase → Authentication → Emails → SMTP Settings。

### D.（可选）自己的域名

免费地址 `jayjieliang.github.io/xuexi-site` 可以一直用。想要独立域名（约每年 10 美元起）时，买好后在 GitHub Pages 设置里填 Custom domain，并按提示加 DNS 记录。注意：在中国大陆用自己的域名指向境外服务器不需要备案，但如果以后换成国内服务器则需要 ICP 备案。

## 站长后台怎么用

打开 `admin.html`，用管理员邮箱登录：

- **留言管理**：默认显示“待回复的提问”。可以以“站长”身份回复、隐藏（访客看不到，可恢复）、永久删除，导出 CSV。这里能看到完整邮箱，访客只能看到打码的。
- **自动回复规则**：关键词 → 回复内容。留言命中关键词就立刻自动回复；没有命中时，提问会收到“已记录，站长每周回复”，普通留言会收到感谢。
- **注册用户**：所有注册邮箱、注册时间、最近登录、留言数。删除用户请到 Supabase → Authentication → Users。

## 隐私说明

- 留言区显示的邮箱ID是打码的：前两位 + `***` + 域名，例如 `ja***@gmail.com`。完整邮箱只有管理员在后台能看到。
- 打码规则在 `supabase/schema.sql` 的 `mask_email` 函数里，可以改成只显示前缀（不显示域名）等其他形式。
- 浏览学习页面不需要登录，也不收集任何信息。

## 每周汇总

- GitHub Actions 每周一北京时间 07:17 生成 `digests/日期.md`（新留言数、提问、待回复列表）。
- Claude 在本项目里有一个每周定时任务，读取最新周报并发到项目对话中。
- 手动生成：仓库 Actions 页面 → 每周留言汇总 → Run workflow；或本地 `node scripts/digest.mjs 7`。

## 访问速度说明

GitHub Pages 和 Supabase 在中国大陆一般能访问，但个别地区、个别时段可能较慢。需要时可以把同一套文件免费部署到 Cloudflare Pages 或 Netlify 作为备用地址（不需要改代码）。

## 自动同步原仓库的最新版本

`catalog.json` 里写了 `"source": "jayjieliang/仓库名"` 的页面，会由 GitHub Actions 每小时自动从原仓库拉取最新的 `index.html`，并自动加上作品信息条；“作品完成时间”会更新为原仓库最后一次提交的日期。想立刻同步：仓库 Actions 页面 → 同步学习页面 → Run workflow。

- 公开的原仓库：不需要任何设置。
- 私有的原仓库（目前是 gpu-explainer、slot-machine）：二选一
  1. 把原仓库改为 Public；或
  2. 在 https://github.com/settings/personal-access-tokens/new 创建一个 fine-grained token（Repository access 选这几个原仓库，Permissions → Contents 设为 Read-only），然后在 xuexi-site 仓库 Settings → Secrets and variables → Actions → New repository secret，名字填 `SYNC_TOKEN`，值填这个 token。
