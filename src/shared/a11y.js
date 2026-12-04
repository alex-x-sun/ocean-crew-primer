// Make an SVG group behave like a button: focusable, Enter/Space activate, announced as a button.
export const asButton = (fn, label) => (fn ? {
  role: 'button', tabIndex: 0, 'aria-label': label,
  onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn() } },
} : {})
