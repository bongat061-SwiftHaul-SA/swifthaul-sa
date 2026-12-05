import('./auth.js?v=driver-pin-save-feedback-20261205').catch(() => {
  document.getElementById('auth-status').textContent = 'Sign-in could not load. Check your connection and reload this page.';
});
