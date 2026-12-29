begin;
create schema marketing_fralda_ig_v1;

revoke all on schema marketing_fralda_ig_v1 from public, anon, authenticated, service_role;
create table marketing_fralda_ig_v1.settings (
 singleton boolean primary key default true check(singleton),
 publishing_enabled boolean not null default false,
 updated_at timestamptz not null default now()
);
insert into marketing_fralda_ig_v1.settings(singleton) values(true);
create table marketing_fralda_ig_v1.posts (
 id uuid primary key default gen_random_uuid(),
 caption text not null check(length(caption) between 1 and 2200),
 image_url text not null check(image_url ~ '^https://[^[:space:]]+$'),
 scheduled_at timestamptz not null,
 status text not null default 'draft' check(status in ('draft','approved','publishing','published','review_required','cancelled')),
 approved_at timestamptz,
 approved_by text,
 claimed_at timestamptz,
 published_at timestamptz,
 instagram_media_id text unique,
 created_at timestamptz not null default now(),
 check(status in ('draft','cancelled') or (approved_at is not null and approved_by is not null and length(trim(approved_by)) > 0)),
 check(status <> 'published' or (published_at is not null and instagram_media_id is not null)),
 check(status not in ('publishing','published','review_required') or claimed_at is not null)
);
create index marketing_fralda_ig_v1_due on marketing_fralda_ig_v1.posts(scheduled_at) where status='approved';
alter table marketing_fralda_ig_v1.posts enable row level security;
alter table marketing_fralda_ig_v1.settings enable row level security;
revoke all on all tables in schema marketing_fralda_ig_v1 from public, anon, authenticated, service_role;
create function marketing_fralda_ig_v1.protect_approved() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.status <> 'draft' and (new.caption,new.image_url,new.scheduled_at,new.approved_by,new.approved_at) is distinct from (old.caption,old.image_url,old.scheduled_at,old.approved_by,old.approved_at) then
   raise exception 'Approved content is immutable; create a new draft';
 end if;
 if new.status <> old.status and not (
   (old.status='draft' and new.status in ('approved','cancelled')) or
   (old.status='approved' and new.status in ('publishing','cancelled')) or
   (old.status='publishing' and new.status in ('published','review_required'))
 ) then raise exception 'Invalid status transition'; end if;
 return new;
end;
$$;
revoke all on function marketing_fralda_ig_v1.protect_approved() from public, anon, authenticated, service_role;
create trigger protect_approved before update on marketing_fralda_ig_v1.posts for each row execute function marketing_fralda_ig_v1.protect_approved();
create function marketing_fralda_ig_v1.claim_due() returns setof marketing_fralda_ig_v1.posts
 language sql security invoker set search_path='' as $$
 update marketing_fralda_ig_v1.posts p set status='publishing',claimed_at=now()
 where p.id=(
  select q.id from marketing_fralda_ig_v1.posts q
  where q.status='approved' and q.approved_at is not null and q.scheduled_at<=now()
    and q.scheduled_at>=now()-interval '30 minutes'
    and exists(select 1 from marketing_fralda_ig_v1.settings s where s.singleton and s.publishing_enabled)
  order by q.scheduled_at,q.id limit 1 for update skip locked
 ) returning p.*;
 $$;
revoke all on function marketing_fralda_ig_v1.claim_due() from public, anon, authenticated, service_role;
commit;