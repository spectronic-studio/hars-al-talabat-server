-- HARES M17: account 2FA material and shared PostgreSQL rate-limit windows.
CREATE TABLE IF NOT EXISTS account_security (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  totp_ciphertext bytea,
  totp_nonce bytea,
  totp_auth_tag bytea,
  pending_ciphertext bytea,
  pending_nonce bytea,
  pending_auth_tag bytea,
  pending_expires_at timestamptz,
  enabled_at timestamptz,
  recovery_hashes jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(recovery_hashes)='array'),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((totp_ciphertext IS NULL AND totp_nonce IS NULL AND totp_auth_tag IS NULL) OR
         (totp_ciphertext IS NOT NULL AND totp_nonce IS NOT NULL AND totp_auth_tag IS NOT NULL)),
  CHECK ((pending_ciphertext IS NULL AND pending_nonce IS NULL AND pending_auth_tag IS NULL) OR
         (pending_ciphertext IS NOT NULL AND pending_nonce IS NOT NULL AND pending_auth_tag IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS rate_limit_windows (
  key_hash char(64) PRIMARY KEY CHECK (key_hash ~ '^[a-f0-9]{64}$'),
  window_started_at timestamptz NOT NULL,
  hits integer NOT NULL CHECK (hits > 0),
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS rate_limit_windows_expiry_idx ON rate_limit_windows (expires_at);
