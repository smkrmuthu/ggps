// Thin fetch wrapper for the Worker API. Never throws: returns { data } or { error, status }.
export async function call(method, path, body) {
  let res;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch {
    return { error: 'Network error. Check your connection and try again.', status: 0 };
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    // non-JSON body (e.g. a gateway error page)
  }
  if (!res.ok) {
    return { error: (data && data.error) || `Request failed (${res.status}).`, status: res.status };
  }
  return { data };
}
