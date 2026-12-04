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
  totals AS (
    SELECT uid, max(username) AS username, sum(amount)::bigint AS amount
    FROM (
      SELECT uid, username, amount FROM manual_topups
      UNION ALL
      SELECT uid, NULL::text AS username, amount FROM sepay_topups
      UNION ALL
      SELECT uid, NULL::text AS username, amount FROM admin_manual_topups
    ) AS all_topups
    GROUP BY uid
  ),
  wallet_linked AS (
    SELECT
      coalesce(w.id::text, totals.uid) AS account_uid,
      sum(totals.amount)::bigint AS amount,
      max(nullif(btrim(w."displayName"), '')) AS display_name,
      max(nullif(btrim(w.username), '')) AS wallet_username,
      max(nullif(btrim(totals.username), '')) AS topup_username
    FROM totals
    LEFT JOIN LATERAL (
      SELECT wallet.id, wallet."displayName", wallet.username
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
      display_name IS NOT NULL AS has_display_name
    FROM wallet_linked
  )
  SELECT
    CASE
      WHEN has_display_name THEN account_name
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
