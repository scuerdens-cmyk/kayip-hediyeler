-- KAYIP HEDİYELER / SUPABASE KURULUMU
-- Supabase Dashboard > SQL Editor > New query > bu dosyanın tamamını çalıştır.

create extension if not exists pgcrypto;

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  username text not null unique check (char_length(username) between 3 and 18),
  avatar text not null default '🎄',
  position integer not null default 1 check (position between 1 and 100),
  points integer not null default 0,
  last_roll_date date,
  finished_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.roll_history (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  username text not null,
  roll integer not null check (roll between 0 and 9),
  event_name text,
  points_delta integer not null default 0,
  from_position integer not null,
  to_position integer not null,
  message text not null,
  created_at timestamptz not null default now()
);

create index if not exists roll_history_created_at_idx on public.roll_history(created_at desc);
create index if not exists players_points_idx on public.players(points desc);

create or replace function public.create_player_for_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  chosen_name text;
begin
  chosen_name := coalesce(nullif(trim(new.raw_user_meta_data->>'username'), ''), 'Oyuncu' || substr(new.id::text,1,6));
  insert into public.players(user_id, username, avatar)
  values (new.id, chosen_name, (array['🎄','🎅','🧝','🦌','⛄','🧑‍🎄','🔔','🧦'])[1 + floor(random()*8)::int])
  on conflict (user_id) do nothing;
  return new;
exception when unique_violation then
  raise exception 'Bu oyuncu adı zaten kullanılıyor. Başka bir ad seç.';
end;
$$;

drop trigger if exists on_auth_user_created_make_player on auth.users;
create trigger on_auth_user_created_make_player
after insert on auth.users
for each row execute procedure public.create_player_for_new_user();

alter table public.players enable row level security;
alter table public.roll_history enable row level security;

drop policy if exists "Players visible to everyone" on public.players;
create policy "Players visible to everyone" on public.players for select to authenticated using (true);

drop policy if exists "History visible to everyone" on public.roll_history;
create policy "History visible to everyone" on public.roll_history for select to authenticated using (true);

-- İstemci tarafından doğrudan oyuncu puanı/konumu veya geçmiş değiştirilemez.
revoke insert, update, delete on public.players from anon, authenticated;
revoke insert, update, delete on public.roll_history from anon, authenticated;
grant select on public.players, public.roll_history to authenticated;

create or replace function public.roll_dice()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.players%rowtype;
  r integer;
  old_pos integer;
  new_pos integer;
  delta integer := 0;
  event_title text := null;
  result_message text;
  events text[] := array[
    'Noel Baba''ya yardım ettin!',
    'Gizli hediye buldun!',
    'Kar fırtınasına yakalandın!',
    'Kutup yıldızını buldun!',
    'Elf gizli geçidi gösterdi!',
    'Sıcak kurabiye buldun!'
  ];
  pick integer;
begin
  if auth.uid() is null then
    raise exception 'Zar atmak için giriş yapmalısın.';
  end if;

  select * into p from public.players where user_id = auth.uid() for update;
  if not found then raise exception 'Oyuncu kaydı bulunamadı.'; end if;
  if p.position >= 100 then raise exception 'Labirenti zaten tamamladın!'; end if;
  if p.last_roll_date = (now() at time zone 'Europe/Istanbul')::date then
    raise exception 'Bugünkü zar hakkını kullandın. Yarın tekrar gel!';
  end if;

  r := floor(random()*10)::int;
  old_pos := p.position;
  new_pos := old_pos;

  if r = 0 then
    pick := 1 + floor(random()*array_length(events,1))::int;
    event_title := events[pick];
    case pick
      when 1 then delta := 15; result_message := 'Noel Baba sana teşekkür etti. 15 puan kazandın!';
      when 2 then delta := 25; result_message := 'Gizli hediyenin içinden 25 puan çıktı!';
      when 3 then delta := -5; result_message := 'Kar fırtınası seni yavaşlattı. 5 puan kaybettin.';
      when 4 then delta := 30; result_message := 'Kutup yıldızı parladı. 30 puan kazandın!';
      when 5 then new_pos := least(100, old_pos + 5); result_message := 'Elf gizli geçidi açtı. 5 kare ilerledin!';
      when 6 then delta := 5; result_message := 'Sıcak kurabiye sana 5 puan kazandırdı!';
    end case;
  else
    new_pos := least(100, old_pos + r);
    result_message := r::text || ' attın ve ' || (new_pos-old_pos)::text || ' kare ilerledin!';
  end if;

  update public.players
  set position = new_pos,
      points = points + delta,
      last_roll_date = (now() at time zone 'Europe/Istanbul')::date,
      finished_at = case when new_pos >= 100 then now() else finished_at end
  where id = p.id;

  insert into public.roll_history(player_id,user_id,username,roll,event_name,points_delta,from_position,to_position,message)
  values (p.id,p.user_id,p.username,r,event_title,delta,old_pos,new_pos,result_message);

  return jsonb_build_object(
    'roll',r,'event_name',event_title,'points_delta',delta,
    'from_position',old_pos,'to_position',new_pos,
    'message',result_message,'finished',new_pos>=100
  );
end;
$$;

revoke all on function public.roll_dice() from public;
grant execute on function public.roll_dice() to authenticated;

-- Realtime: Supabase Dashboard > Database > Replication bölümünde
-- players ve roll_history tablolarının Realtime yayınına açık olduğundan emin ol.
