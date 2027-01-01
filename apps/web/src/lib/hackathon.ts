export const hackathon = typeof document !== 'undefined' &&
  document.querySelector('meta[name="roadwatch-mode"]')?.getAttribute('content') === 'hackathon'
