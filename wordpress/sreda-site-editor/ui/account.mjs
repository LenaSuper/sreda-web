export async function accountRequest(path, data) {
  const {api, nonce} = document.getElementById('sreda-settings').dataset;
  const url = new URL(api);
  if (url.searchParams.has('rest_route')) {
    url.searchParams.set('rest_route', url.searchParams.get('rest_route') + path);
  } else url.pathname += path;
  const options = {headers: {'X-WP-Nonce': nonce}, credentials: 'same-origin'};
  if (data) {
    options.method = 'POST';
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(data);
  }
  const response = await fetch(url, options);
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || 'Ошибка WordPress.');
  return result;
}
