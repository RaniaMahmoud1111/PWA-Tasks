if ('serviceWorker' in navigator) {
  navigator.serviceWorker
    .register('/service-worker.js')
    .then((reg) => {
      console.log('Service worker registered from page2:', reg);
    })
    .catch((err) => {
      console.log('Service worker registration failed on page2:', err);
    });
}
