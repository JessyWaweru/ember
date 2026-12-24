// Read-only JSON feed for iPhone Scriptable widgets (and any external widget client).
// Authenticated by an unguessable per-user UUID token stored in public.widget_snapshots,
// looked up via the SECURITY DEFINER get_widget_snapshot(uuid) RPC so no expiring JWT is needed.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get('token')?.trim() ?? '';
  if (!UUID_RE.test(token)) {
    return Response.json({ error: 'Invalid or missing widget token.' }, { status: 400 });
  }

  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) {
    return Response.json({ error: 'Server is not configured for Supabase.' }, { status: 500 });
  }

  let res: Response;
  try {
    res = await fetch(`${supabaseUrl}/rest/v1/rpc/get_widget_snapshot`, {
      method: 'POST',
      signal: AbortSignal.timeout(8000),
      headers: {
        'Content-Type': 'application/json',
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
      },
      body: JSON.stringify({ p_token: token }),
    });
  } catch {
    return Response.json({ error: 'Could not reach Supabase.' }, { status: 502 });
  }

  if (!res.ok) {
    return Response.json({ error: 'Widget feed unavailable.' }, { status: 502 });
  }

  const row = (await res.json()) as { payload?: Record<string, unknown>; updated_at?: string } | null;
  if (!row || !row.payload) {
    return Response.json({ error: 'Widget token not found.' }, { status: 404 });
  }

  return Response.json(
    { ...row.payload, updatedAt: row.updated_at ?? null },
    {
      headers: {
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
      },
    }
  );
}
