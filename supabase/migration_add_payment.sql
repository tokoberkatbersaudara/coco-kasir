-- Migration: Tambah kolom payment_method, cash_received, cash_change ke coco_cafe_orders
-- Jalankan SQL ini di Supabase Dashboard > SQL Editor

ALTER TABLE public.coco_cafe_orders
  ADD COLUMN IF NOT EXISTS payment_method text CHECK (payment_method IN ('cash', 'qris')),
  ADD COLUMN IF NOT EXISTS cash_received numeric(12, 0) CHECK (cash_received IS NULL OR cash_received >= 0),
  ADD COLUMN IF NOT EXISTS cash_change numeric(12, 0) CHECK (cash_change IS NULL OR cash_change >= 0);
