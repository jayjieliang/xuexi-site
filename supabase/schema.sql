-- =============================================================
-- 学习站 · Supabase 数据库结构（免费版即可）
-- 用法：Supabase 控制台 → SQL Editor → New query → 粘贴全部 → Run
-- 可以重复运行（已存在的对象会被跳过或替换）。
-- 最后一段把你自己的邮箱设为管理员，请修改后再运行。
-- =============================================================

-- ---------- 表 ----------
create table if not exists public.admins (
  email text primary key
);

create table if not exists public.comments (
  id          bigint generated always as identity primary key,
  user_id     uuid references auth.users(id) on delete set null,
  author      text not null default '',          -- 显示用的邮箱ID（已打码）
  body        text not null check (char_length(body) between 1 and 2000),
  parent_id   bigint references public.comments(id) on delete cascade,
  kind        text not null default 'user' check (kind in ('user','auto','admin')),
  is_question boolean not null default false,
  hidden      boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists comments_created_idx on public.comments (created_at desc);
create index if not exists comments_parent_idx  on public.comments (parent_id);

-- 自动回复规则：留言命中任一关键词时，用 answer 自动回复
create table if not exists public.faq (
  id         bigint generated always as identity primary key,
  keywords   text[] not null,
  answer     text not null,
  created_at timestamptz not null default now()
);

-- ---------- 工具函数 ----------
-- 邮箱打码：jayliang@gmail.com → ja***@gmail.com
create or replace function public.mask_email(e text)
returns text language sql immutable as $$
  select case
    when e is null or position('@' in e) = 0 then '匿名'
    else left(split_part(e,'@',1), 2) || '***@' || split_part(e,'@',2)
  end
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.admins a
    where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  )
$$;

-- 判断是否像一个问题
create or replace function public.looks_like_question(t text)
returns boolean language sql immutable as $$
  select t ~ '[?？]' or t ~ '(吗|怎么|怎样|如何|为什么|为啥|什么|哪里|哪个|能否|能不能|可不可以|是否|请问|求助)'
$$;

-- ---------- 触发器：写入前，强制填写作者等字段（防伪造） ----------
create or replace function public.comments_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  recent int;
begin
  -- 触发器内部插入（自动回复）直接放行
  if pg_trigger_depth() > 1 then
    return new;
  end if;

  if auth.uid() is null then
    raise exception '请先登录再留言';
  end if;

  -- 简单防刷：每人每小时最多 10 条
  select count(*) into recent from public.comments
   where user_id = auth.uid() and created_at > now() - interval '1 hour';
  if recent >= 10 then
    raise exception '留言太频繁了，请稍后再试';
  end if;

  new.user_id     := auth.uid();
  new.hidden      := false;
  new.created_at  := now();
  new.body        := btrim(new.body);
  if new.kind = 'admin' and public.is_admin() then
    new.author := '站长';
  else
    new.kind   := 'user';
    new.author := public.mask_email(auth.jwt() ->> 'email');
  end if;
  new.is_question := new.kind = 'user' and public.looks_like_question(new.body);
  return new;
end $$;

drop trigger if exists trg_comments_before_insert on public.comments;
create trigger trg_comments_before_insert
  before insert on public.comments
  for each row execute function public.comments_before_insert();

-- ---------- 触发器：写入后，自动回复（问题 / 感谢） ----------
create or replace function public.comments_auto_reply()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  hit text;
  reply text;
begin
  if new.kind <> 'user' or pg_trigger_depth() > 1 then
    return new;
  end if;
  -- 只自动回复主楼留言，以及楼中楼里的提问
  if new.parent_id is not null and not new.is_question then
    return new;
  end if;

  select f.answer into hit
    from public.faq f
   where exists (select 1 from unnest(f.keywords) k
                 where k <> '' and position(lower(k) in lower(new.body)) > 0)
   order by (select count(*) from unnest(f.keywords) k
             where k <> '' and position(lower(k) in lower(new.body)) > 0) desc, f.id
   limit 1;

  if hit is not null then
    reply := hit || E'\n（这是自动回复。如果还没解决，站长会在每周整理留言时补充回复。）';
  elsif new.is_question then
    reply := '谢谢提问！你的问题已经记录下来，站长会在每周整理留言时回复你。在此之前，可以先看看首页的学习页面目录，也许能找到答案。';
  else
    reply := '谢谢你的留言和支持！欢迎继续学习，也欢迎把这里推荐给朋友。';
  end if;

  insert into public.comments (user_id, author, body, parent_id, kind)
  values (null, '学习小助手', reply, new.id, 'auto');
  return new;
end $$;

drop trigger if exists trg_comments_auto_reply on public.comments;
create trigger trg_comments_auto_reply
  after insert on public.comments
  for each row execute function public.comments_auto_reply();

-- ---------- 行级权限（RLS） ----------
alter table public.comments enable row level security;
alter table public.faq      enable row level security;
alter table public.admins   enable row level security;

drop policy if exists "公开可读" on public.comments;
create policy "公开可读" on public.comments
  for select using (hidden = false or public.is_admin());

drop policy if exists "登录可写" on public.comments;
create policy "登录可写" on public.comments
  for insert to authenticated with check (auth.uid() is not null);

drop policy if exists "管理员可改" on public.comments;
create policy "管理员可改" on public.comments
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "本人或管理员可删" on public.comments;
create policy "本人或管理员可删" on public.comments
  for delete to authenticated using (user_id = auth.uid() or public.is_admin());

drop policy if exists "规则公开可读" on public.faq;
create policy "规则公开可读" on public.faq for select using (true);
drop policy if exists "管理员管理规则" on public.faq;
create policy "管理员管理规则" on public.faq
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "管理员可见" on public.admins;
create policy "管理员可见" on public.admins
  for select to authenticated using (public.is_admin());

grant select on public.comments, public.faq to anon, authenticated;
grant insert, update, delete on public.comments to authenticated;
grant insert, update, delete on public.faq to authenticated;
grant select on public.admins to authenticated;

-- ---------- 后台专用函数（仅管理员可用） ----------
-- 留言列表（含完整邮箱、含已隐藏）
create or replace function public.admin_comments(since timestamptz default now() - interval '365 days')
returns table (id bigint, parent_id bigint, kind text, author text, email text, body text,
               is_question boolean, hidden boolean, created_at timestamptz, replied boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '仅管理员可用'; end if;
  return query
    select c.id, c.parent_id, c.kind, c.author, u.email::text, c.body, c.is_question, c.hidden, c.created_at,
           exists (select 1 from public.comments r where r.parent_id = c.id and r.kind = 'admin') as replied
      from public.comments c left join auth.users u on u.id = c.user_id
     where c.created_at >= since
     order by c.created_at desc;
end $$;

-- 注册用户列表
create or replace function public.admin_users()
returns table (email text, created_at timestamptz, last_sign_in_at timestamptz, comment_count bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '仅管理员可用'; end if;
  return query
    select u.email::text, u.created_at, u.last_sign_in_at,
           (select count(*) from public.comments c where c.user_id = u.id)
      from auth.users u order by u.created_at desc;
end $$;

revoke execute on function public.admin_comments(timestamptz) from anon;
revoke execute on function public.admin_users() from anon;
grant execute on function public.admin_comments(timestamptz), public.admin_users(), public.is_admin() to authenticated;

-- ---------- 初始自动回复规则（可在后台增删） ----------
insert into public.faq (keywords, answer)
select * from (values
  (array['收费','免费','付费','多少钱'], '本站所有学习页面都免费开放浏览，不需要付费，也不需要登录。登录只用于留言。'),
  (array['注册','登录','密码','邮箱'], '点击右上角“登录 / 注册”，用邮箱和密码即可注册。忘记密码可以在登录框里点“忘记密码”，系统会发重置邮件。'),
  (array['投稿','推荐页面','添加页面','收录'], '欢迎推荐学习页面！请在留言里附上页面链接和一句话介绍，站长审核后会收录到首页目录。'),
  (array['打不开','加载','很慢','白屏'], '如果页面打不开或很慢，请先刷新，或换用 Chrome / Edge / Safari 的最新版本。仍有问题请留言说明是哪个页面、用的什么设备。'),
  (array['显卡','GPU','gpu'], '显卡相关的问题可以先看《显卡透视》这一页：硬件四级放大、渲染管线和并行计算都有交互演示。')
) as v(k, a)
where not exists (select 1 from public.faq);

-- ---------- 设置管理员（改成你自己的邮箱后运行） ----------
-- insert into public.admins (email) values ('你的邮箱@example.com') on conflict do nothing;
