// Devuelve únicamente la clave publicable. El acceso al panel lo validan las RPC.
Deno.serve((request) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Cache-Control': 'public, max-age=300',
  };
  if (request.method === 'OPTIONS') return new Response(null, { headers, status: 204 });
  if (request.method !== 'GET') return new Response(null, { headers, status: 405 });

  const keys = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '{}');
  const publishableKey = keys.default;
  if (typeof publishableKey !== 'string' || !publishableKey.startsWith('sb_publishable_')) {
    return new Response(null, { headers, status: 503 });
  }
  return Response.json({ publishableKey }, { headers });
});
