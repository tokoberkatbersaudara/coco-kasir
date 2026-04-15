create extension if not exists pgcrypto;

create table if not exists public.coco_cafe_menu_items (
  id bigint generated always as identity primary key,
  name text not null unique,
  category text not null default 'Others',
  price numeric(12, 0) not null check (price >= 0),
  is_active boolean not null default true,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.coco_cafe_orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique,
  customer_name text,
  order_type text not null default 'direct_sale'
    check (order_type in ('direct_sale', 'open_bill')),
  order_status text not null default 'paid'
    check (order_status in ('paid', 'open', 'cancelled')),
  total_items integer not null default 0 check (total_items >= 0),
  total_amount numeric(12, 0) not null default 0 check (total_amount >= 0),
  payment_method text check (payment_method in ('cash', 'qris')),
  cash_received numeric(12, 0) check (cash_received is null or cash_received >= 0),
  cash_change numeric(12, 0) check (cash_change is null or cash_change >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.coco_cafe_order_items (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.coco_cafe_orders(id) on delete cascade,
  product_id bigint references public.coco_cafe_menu_items(id) on delete set null,
  product_name text not null,
  category text not null default 'Others',
  price numeric(12, 0) not null check (price >= 0),
  qty integer not null check (qty > 0),
  subtotal numeric(12, 0) not null check (subtotal >= 0),
  created_at timestamptz not null default now()
);

create index if not exists coco_cafe_menu_items_active_idx
  on public.coco_cafe_menu_items (is_active, display_order);

create index if not exists coco_cafe_orders_status_created_idx
  on public.coco_cafe_orders (order_status, created_at desc);

create index if not exists coco_cafe_order_items_order_id_idx
  on public.coco_cafe_order_items (order_id);

create or replace function public.coco_cafe_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists coco_cafe_menu_items_set_updated_at on public.coco_cafe_menu_items;
create trigger coco_cafe_menu_items_set_updated_at
before update on public.coco_cafe_menu_items
for each row
execute function public.coco_cafe_set_updated_at();

drop trigger if exists coco_cafe_orders_set_updated_at on public.coco_cafe_orders;
create trigger coco_cafe_orders_set_updated_at
before update on public.coco_cafe_orders
for each row
execute function public.coco_cafe_set_updated_at();

insert into public.coco_cafe_menu_items (name, category, price, display_order)
values
  ('Americano', 'Coffee', 18000, 1),
  ('Cafe Latte', 'Coffee', 24000, 2),
  ('Aren Latte', 'Coffee', 26000, 3),
  ('Teh Tarik', 'Tea', 18000, 4),
  ('Thai Tea', 'Tea', 20000, 5),
  ('Green Tea', 'Tea', 19000, 6),
  ('Air Mineral', 'Others', 8000, 7)
on conflict (name) do update
set
  category = excluded.category,
  price = excluded.price,
  display_order = excluded.display_order,
  is_active = true,
  updated_at = now();

-- Catatan:
-- 1. Tabel ini sudah di-prefix coco_cafe_ agar tetap terpisah dari Tokoberkat.
-- 2. Jika project Supabase Anda memakai RLS ketat, buat policy sesuai kebutuhan app ini.
