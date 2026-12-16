-- More currencies than the four of migration 76: any three-letter code. The
-- app keeps the list (src/lib/currency.ts), and shows one it does not know as shekels.
alter table public.cellars
  drop constraint cellars_currency_check,
  add constraint cellars_currency_check check (currency ~ '^[A-Z]{3}$');
