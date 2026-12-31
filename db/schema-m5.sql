-- HARES M5: قياس أداء خفيف (Core Web Vitals) بلا بيانات شخصية
CREATE TABLE IF NOT EXISTS perf_metrics (
  id bigserial PRIMARY KEY,
  metric text NOT NULL CHECK (metric IN ('LCP', 'INP', 'CLS', 'TTFB')),
  value numeric NOT NULL CHECK (value >= 0 AND value <= 60000),
  path text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS perf_metrics_metric_created_idx ON perf_metrics (metric, created_at DESC);
