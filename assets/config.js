// 站点配置。填好 Supabase 后，留言区和登录就会自动启用。
// anon key 是“公开密钥”，本来就设计成放在网页里，配合数据库的行级权限使用，可以安全公开。
// 千万不要把 service_role key 写在这里。
window.SITE_CONFIG = {
  siteName: "知新学习站",
  siteUrl: "https://jayjieliang.github.io/xuexi-site/",
  supabaseUrl: "",      // 例如 "https://abcdefghijkl.supabase.co"
  supabaseAnonKey: ""   // 例如 "eyJhbGciOi..."（Project Settings → API → anon public）
};
