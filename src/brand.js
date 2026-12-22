// Branding and wording, kept in one place. To make your own edition, change the values below:
// the app name, the boat and the links.

export const BRAND = {
  storageKey: 'ocean-crew-primer', // prefix for progress saved in the browser
  // App name, drawn as: before [highlighted] after
  name: { before: 'Ocean', mark: 'Crew', after: 'Primer' },
  boat: 'large ocean yacht', // "a large ocean yacht"

  // Sharing and open-source extras
  siteUrl: 'https://ocean-crew-primer.vercel.app',
  github: 'https://github.com/alex-x-sun/ocean-crew-primer',
  footer: { license: 'MITNC-1.0 License', author: 'alex-x-sun', authorUrl: 'https://github.com/alex-x-sun', note: 'Free to fork for your sailing club or crew' },

}

export const appName = `${BRAND.name.before} ${BRAND.name.mark} ${BRAND.name.after}`.trim()
