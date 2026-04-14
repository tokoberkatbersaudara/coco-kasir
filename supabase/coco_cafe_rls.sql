alter table public.coco_cafe_menu_items enable row level security;
alter table public.coco_cafe_orders enable row level security;
alter table public.coco_cafe_order_items enable row level security;

drop policy if exists "coco cafe menu read active" on public.coco_cafe_menu_items;
create policy "coco cafe menu read active"
on public.coco_cafe_menu_items
for select
to anon, authenticated
using (is_active = true);

drop policy if exists "coco cafe orders insert" on public.coco_cafe_orders;
create policy "coco cafe orders insert"
on public.coco_cafe_orders
for insert
to anon, authenticated
with check (
  order_type in ('direct_sale', 'open_bill')
  and order_status in ('paid', 'open')
  and total_items >= 0
  and total_amount >= 0
);

drop policy if exists "coco cafe orders read open" on public.coco_cafe_orders;
create policy "coco cafe orders read open"
on public.coco_cafe_orders
for select
to anon, authenticated
using (order_status = 'open');

drop policy if exists "coco cafe order items insert" on public.coco_cafe_order_items;
create policy "coco cafe order items insert"
on public.coco_cafe_order_items
for insert
to anon, authenticated
with check (
  qty > 0
  and price >= 0
  and subtotal >= 0
);

-- Catatan:
-- 1. File ini hanya mengatur tabel CoCo Cafe agar tetap terpisah dari Tokoberkat.
-- 2. Karena app ini memakai anon key di browser, RLS wajib aktif sebelum launch.
-- 3. Policy ini cukup untuk alur sekarang: baca menu aktif, simpan order, simpan item order, lihat open bill.
