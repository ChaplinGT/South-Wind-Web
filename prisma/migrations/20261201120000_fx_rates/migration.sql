CREATE TABLE "fx_rates" (
    "fecha" DATE NOT NULL,
    "tco" DECIMAL(12,4) NOT NULL,
    "binance_compra" DECIMAL(12,4) NOT NULL,
    "binance_venta" DECIMAL(12,4) NOT NULL,
    "okx_compra" DECIMAL(12,4) NOT NULL,
    "okx_venta" DECIMAL(12,4) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "fx_rates_pkey" PRIMARY KEY ("fecha")
);

-- Lecturas históricas. 08:00 America/La_Paz = 12:00 UTC.
-- ON CONFLICT no pisa una lectura que ya se haya actualizado.
INSERT INTO "fx_rates" ("fecha", "tco", "binance_compra", "binance_venta", "okx_compra", "okx_venta", "created_at")
VALUES
    ('2026-11-22', 11.75, 12.00, 11.98, 12.08, 11.96, '2026-11-22 12:00:00'),
    ('2026-11-23', 11.75, 12.02, 11.98, 12.06, 11.97, '2026-11-23 12:00:00'),
    ('2026-11-24', 11.78, 11.99, 11.94, 12.10, 11.93, '2026-11-24 12:00:00'),
    ('2026-11-25', 11.83, 12.04, 11.99, 12.18, 11.96, '2026-11-25 12:00:00'),
    ('2026-11-26', 11.86, 12.05, 12.01, 12.10, 11.99, '2026-11-26 12:00:00'),
    ('2026-11-27', 11.85, 12.08, 12.05, 12.14, 12.04, '2026-11-27 12:00:00'),
    ('2026-11-30', 11.90, 12.05, 12.00, 12.12, 11.98, '2026-11-30 12:00:00'),
    ('2026-12-01', 11.91, 12.04, 12.01, 12.09, 11.98, '2026-12-01 12:00:00')
ON CONFLICT ("fecha") DO NOTHING;
