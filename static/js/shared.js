// shared.js — back-to-top button + optional visitor counter
(function() {
  var button = document.createElement('button');
  button.id = 'scrollTopBtn';
  button.innerHTML = '↑';
  button.title = '回到顶部';
  button.setAttribute('aria-label', '回到顶部');
  document.body.appendChild(button);

  function updateVisibility() {
    button.classList.toggle('visible', window.scrollY > 400);
  }

  window.addEventListener('scroll', updateVisibility, { passive: true });
  button.addEventListener('click', function() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  updateVisibility();

  var counter = document.getElementById('visitor-count');
  if (!counter) return;

  var apiUrl = 'https://qudyifwqcdququqndomb.supabase.co';
  var apiKey = 'sb_publishable_vn5kUwJrK0rMLqkUtjAmHA_YPOWlHm-';
  var headers = {
    apikey: apiKey,
    Authorization: 'Bearer ' + apiKey
  };

  fetch(apiUrl + '/rest/v1/visitors?select=count&id=eq.1', { headers: headers })
    .then(function(response) { return response.json(); })
    .then(function(rows) {
      var current = rows && rows[0] ? (rows[0].count || 0) : 0;
      counter.textContent = '👁 ' + (current + 1) + ' 次访问';
      if (sessionStorage.getItem('_vc')) return;
      sessionStorage.setItem('_vc', '1');
      return fetch(apiUrl + '/rest/v1/visitors?id=eq.1', {
        method: 'PATCH',
        headers: Object.assign({}, headers, {
          'Content-Type': 'application/json',
          Prefer: 'return=minimal'
        }),
        body: JSON.stringify({ count: current + 1 })
      });
    })
    .catch(function() { counter.textContent = ''; });
})();
