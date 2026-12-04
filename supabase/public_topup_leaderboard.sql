-- Tùy chọn cho phép khách tự quyết định có hiện tên trên Top nạp hay không.
ALTER TABLE vkl.wallets
  ADD COLUMN IF NOT EXISTS "showTopupName" boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION vkl.set_topup_name_visibility(p_show boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_uid text := vkl.uid();
  v_wallet_id text;
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN
    RAISE EXCEPTION 'Chưa đăng nhập';
  END IF;

  SELECT w.id::text
  INTO v_wallet_id
  FROM vkl.wallets AS w
  WHERE w.id::text = v_uid
     OR w."userId"::text = v_uid
  ORDER BY (w.id::text = v_uid) DESC
  LIMIT 1;

  IF v_wallet_id IS NULL THEN
    RAISE EXCEPTION 'Không tìm thấy ví của tài khoản hiện tại';
  END IF;

  UPDATE vkl.wallets
  SET "showTopupName" = coalesce(p_show, false)
  WHERE id::text = v_wallet_id;

  RETURN jsonb_build_object(
    'success', true,
    'showTopupName', coalesce(p_show, false)
  );
END;
$function$;

REVOKE ALL ON FUNCTION vkl.set_topup_name_visibility(boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vkl.set_topup_name_visibility(boolean) TO authenticated;

CREATE OR REPLACE FUNCTION vkl.get_topup_name_visibility()
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_uid text := vkl.uid();
  v_show boolean;
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN
    RETURN false;
  END IF;

  SELECT coalesce(w."showTopupName", false)
  INTO v_show
  FROM vkl.wallets AS w
  WHERE w.id::text = v_uid
     OR w."userId"::text = v_uid
  ORDER BY (w.id::text = v_uid) DESC
  LIMIT 1;

  RETURN coalesce(v_show, false);
END;
$function$;

REVOKE ALL ON FUNCTION vkl.get_topup_name_visibility() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vkl.get_topup_name_visibility() TO authenticated;

CREATE OR REPLACE FUNCTION vkl.public_topup_leaderboard()
RETURNS TABLE (
  member_name text,
  total_amount bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  WITH manual_topups AS (
    SELECT
      r."userId" AS uid,
      max(nullif(btrim(r.username), '')) AS username,
      sum(greatest(coalesce(r.amount, 0), 0))::bigint AS amount
    FROM vkl.topup_requests AS r
    WHERE lower(coalesce(r.status, '')) = 'reviewed'
      AND coalesce(r."userId", '') <> ''
      AND lower(coalesce(r.username, '')) <> 'haphamngu123@gmail.com'
    GROUP BY r."userId"
  ),
  sepay_topups AS (
    SELECT
      t.uid,
      sum(greatest(coalesce(t.amount, 0), 0))::bigint AS amount
    FROM vkl.coin_transactions AS t
    WHERE lower(coalesce(t.type, '')) = 'add'
      AND lower(coalesce(t.source, '')) = 'sepay'
      AND coalesce(t.uid, '') <> ''
    GROUP BY t.uid
  ),
  admin_manual_topups AS (
    SELECT
      t.uid,
      sum(greatest(coalesce(t.amount, 0), 0))::bigint AS amount
    FROM vkl.coin_transactions AS t
    WHERE lower(coalesce(t.type, '')) = 'add'
      AND lower(coalesce(t.source, '')) = 'admin_wallet_adjustment'
      AND coalesce(t.uid, '') <> ''
    GROUP BY t.uid
  ),
  legacy_source_null_topups AS (
    SELECT
      t.uid,
      sum(greatest(coalesce(t.amount, 0), 0))::bigint AS amount
    FROM vkl.coin_transactions AS t
    WHERE lower(coalesce(t.type, '')) = 'add'
      AND t.source IS NULL
      AND lower(btrim(coalesce(t.note, ''))) IN (
        'admin',
        'nạp thành công',
        'naptien',
        'admin ck'
      )
      AND coalesce(t.uid, '') <> ''
    GROUP BY t.uid
  ),
  totals AS (
    SELECT uid, max(username) AS username, sum(amount)::bigint AS amount
    FROM (
      SELECT uid, username, amount FROM manual_topups
      UNION ALL
      SELECT uid, NULL::text AS username, amount FROM sepay_topups
      UNION ALL
      SELECT uid, NULL::text AS username, amount FROM admin_manual_topups
      UNION ALL
      SELECT uid, NULL::text AS username, amount FROM legacy_source_null_topups
    ) AS all_topups
    GROUP BY uid
  ),
  wallet_linked AS (
    SELECT
      coalesce(w.id::text, totals.uid) AS account_uid,
      sum(totals.amount)::bigint AS amount,
      max(nullif(btrim(w."displayName"), '')) AS display_name,
      max(nullif(btrim(w.username), '')) AS wallet_username,
      max(nullif(btrim(totals.username), '')) AS topup_username,
      bool_or(coalesce(w."showTopupName", false)) AS show_topup_name
    FROM totals
    LEFT JOIN LATERAL (
      SELECT wallet.id, wallet."displayName", wallet.username, wallet."showTopupName"
      FROM vkl.wallets AS wallet
      WHERE wallet.id::text = totals.uid
         OR wallet."userId"::text = totals.uid
      ORDER BY (wallet.id::text = totals.uid) DESC
      LIMIT 1
    ) AS w ON true
    WHERE totals.amount > 0
    GROUP BY coalesce(w.id::text, totals.uid)
  ),
  named_totals AS (
    SELECT
      account_uid,
      amount,
      coalesce(display_name, wallet_username, topup_username, 'Khách') AS account_name,
      display_name IS NOT NULL AS has_display_name,
      coalesce(show_topup_name, false) AS show_topup_name
    FROM wallet_linked
  )
  SELECT
    CASE
      WHEN show_topup_name AND has_display_name THEN account_name
      WHEN show_topup_name AND account_name <> 'Khách' THEN account_name
      WHEN account_name = 'Khách' THEN 'Khách'
      WHEN length(account_name) <= 3 THEN left(account_name, 1) || '***'
      ELSE left(account_name, CASE WHEN length(account_name) >= 6 THEN 3 ELSE 2 END)
        || '***' || right(account_name, 1)
    END AS member_name,
    amount AS total_amount
  FROM named_totals
  ORDER BY amount DESC, account_uid
  LIMIT 10;
$function$;

REVOKE ALL ON FUNCTION vkl.public_topup_leaderboard() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vkl.public_topup_leaderboard() TO anon, authenticated;
NOTIFY pgrst, 'reload schema';


-- MỐC RESET TOP NẠP: chỉ tính giao dịch phát sinh từ thời điểm quản trị viên áp dụng SQL này.
-- Không xóa lịch sử giao dịch hoặc số dư ví.
CREATE TABLE IF NOT EXISTS vkl.topup_leaderboard_settings (
  setting_key text PRIMARY KEY,
  setting_value timestamptz NOT NULL
);

INSERT INTO vkl.topup_leaderboard_settings (setting_key, setting_value)
VALUES ('count_from', now())
ON CONFLICT (setting_key) DO UPDATE
SET setting_value = EXCLUDED.setting_value;

CREATE OR REPLACE FUNCTION vkl.public_topup_leaderboard()
RETURNS TABLE (
  member_name text,
  total_amount bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  WITH cutoff AS (
    SELECT setting_value AS since_at
    FROM vkl.topup_leaderboard_settings
    WHERE setting_key = 'count_from'
  ),
  manual_topups AS (
    SELECT
      r."userId" AS uid,
      max(nullif(btrim(r.username), '')) AS username,
      sum(greatest(coalesce(r.amount, 0), 0))::bigint AS amount
    FROM vkl.topup_requests AS r
    CROSS JOIN cutoff c
    WHERE lower(coalesce(r.status, '')) = 'reviewed'
      AND coalesce(r."userId", '') <> ''
      AND lower(coalesce(r.username, '')) <> 'haphamngu123@gmail.com'
      AND coalesce(
        nullif(to_jsonb(r)->>'createdAt', ''),
        nullif(to_jsonb(r)->>'created_at', ''),
        nullif(to_jsonb(r)->>'created', '')
      )::timestamptz >= c.since_at
    GROUP BY r."userId"
  ),
  sepay_topups AS (
    SELECT
      t.uid,
      sum(greatest(coalesce(t.amount, 0), 0))::bigint AS amount
    FROM vkl.coin_transactions AS t
    CROSS JOIN cutoff c
    WHERE lower(coalesce(t.type, '')) = 'add'
      AND lower(coalesce(t.source, '')) = 'sepay'
      AND coalesce(t.uid, '') <> ''
      AND coalesce(
        nullif(to_jsonb(t)->>'createdAt', ''),
        nullif(to_jsonb(t)->>'created_at', ''),
        nullif(to_jsonb(t)->>'created', '')
      )::timestamptz >= c.since_at
    GROUP BY t.uid
  ),
  admin_manual_topups AS (
    SELECT
      t.uid,
      sum(greatest(coalesce(t.amount, 0), 0))::bigint AS amount
    FROM vkl.coin_transactions AS t
    CROSS JOIN cutoff c
    WHERE lower(coalesce(t.type, '')) = 'add'
      AND lower(coalesce(t.source, '')) = 'admin_wallet_adjustment'
      AND coalesce(t.uid, '') <> ''
      AND coalesce(
        nullif(to_jsonb(t)->>'createdAt', ''),
        nullif(to_jsonb(t)->>'created_at', ''),
        nullif(to_jsonb(t)->>'created', '')
      )::timestamptz >= c.since_at
    GROUP BY t.uid
  ),
  legacy_source_null_topups AS (
    SELECT
      t.uid,
      sum(greatest(coalesce(t.amount, 0), 0))::bigint AS amount
    FROM vkl.coin_transactions AS t
    CROSS JOIN cutoff c
    WHERE lower(coalesce(t.type, '')) = 'add'
      AND t.source IS NULL
      AND lower(btrim(coalesce(t.note, ''))) IN (
        'admin',
        'nạp thành công',
        'naptien',
        'admin ck'
      )
      AND coalesce(t.uid, '') <> ''
      AND coalesce(
        nullif(to_jsonb(t)->>'createdAt', ''),
        nullif(to_jsonb(t)->>'created_at', ''),
        nullif(to_jsonb(t)->>'created', '')
      )::timestamptz >= c.since_at
    GROUP BY t.uid
  ),
  totals AS (
    SELECT uid, max(username) AS username, sum(amount)::bigint AS amount
    FROM (
      SELECT uid, username, amount FROM manual_topups
      UNION ALL
      SELECT uid, NULL::text AS username, amount FROM sepay_topups
      UNION ALL
      SELECT uid, NULL::text AS username, amount FROM admin_manual_topups
      UNION ALL
      SELECT uid, NULL::text AS username, amount FROM legacy_source_null_topups
    ) AS all_topups
    GROUP BY uid
  ),
  wallet_linked AS (
    SELECT
      coalesce(w.id::text, totals.uid) AS account_uid,
      sum(totals.amount)::bigint AS amount,
      max(nullif(btrim(w."displayName"), '')) AS display_name,
      max(nullif(btrim(w.username), '')) AS wallet_username,
      max(nullif(btrim(totals.username), '')) AS topup_username,
      bool_or(coalesce(w."showTopupName", false)) AS show_topup_name
    FROM totals
    LEFT JOIN LATERAL (
      SELECT wallet.id, wallet."displayName", wallet.username, wallet."showTopupName"
      FROM vkl.wallets AS wallet
      WHERE wallet.id::text = totals.uid
         OR wallet."userId"::text = totals.uid
      ORDER BY (wallet.id::text = totals.uid) DESC
      LIMIT 1
    ) AS w ON true
    WHERE totals.amount > 0
    GROUP BY coalesce(w.id::text, totals.uid)
  ),
  named_totals AS (
    SELECT
      account_uid,
      amount,
      coalesce(display_name, wallet_username, topup_username, 'Khách') AS account_name,
      display_name IS NOT NULL AS has_display_name,
      coalesce(show_topup_name, false) AS show_topup_name
    FROM wallet_linked
  )
  SELECT
    CASE
      WHEN show_topup_name AND has_display_name THEN account_name
      WHEN show_topup_name AND account_name <> 'Khách' THEN account_name
      WHEN account_name = 'Khách' THEN 'Khách'
      WHEN length(account_name) <= 3 THEN left(account_name, 1) || '***'
      ELSE left(account_name, CASE WHEN length(account_name) >= 6 THEN 3 ELSE 2 END)
        || '***' || right(account_name, 1)
    END AS member_name,
    amount AS total_amount
  FROM named_totals
  ORDER BY amount DESC, account_uid
  LIMIT 10;
$function$;

REVOKE ALL ON FUNCTION vkl.public_topup_leaderboard() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vkl.public_topup_leaderboard() TO anon, authenticated;
NOTIFY pgrst, 'reload schema';
