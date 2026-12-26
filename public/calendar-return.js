document.getElementById('result').textContent =
  new URLSearchParams(location.search).get('calendar') === 'connected'
    ? 'Calendar connected'
    : 'Connection failed. Try again from Settings.'
