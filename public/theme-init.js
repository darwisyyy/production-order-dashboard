try {
  const theme = localStorage.getItem('production-order-theme')
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme
} catch {
  // System mode still works when browser storage is unavailable.
}
