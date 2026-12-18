if ('serviceWorker' in navigator) {
  window.addEventListener('load', function() {
    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then(function(registration) {
        if (registration && registration.update) {
          registration.update().catch(function() {});
        }
      })
      .catch(function() {});
  });
}
