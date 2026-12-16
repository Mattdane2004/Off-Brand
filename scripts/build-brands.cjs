// Builds src/game/brands.json from the Simple Icons library (CC0).
// Run with: node scripts/build-brands.cjs   (needs Playwright, used to measure each icon)
// Tiers: 1 = everyone knows it, 2 = most people, 3 = enthusiasts.
const si = require('simple-icons')
const fs = require('fs')
const path = require('path')
const { chromium } = require('playwright')

const TIERS = {
  1: 'spotify netflix starbucks mcdonalds nike adidas cocacola google apple youtube instagram facebook whatsapp tiktok snapchat airbnb uber ebay paypal visa mastercard shell bmw audi volkswagen toyota ferrari tesla playstation reddit android burgerking kfc redbull twitch discord dhl ikea fedex pinterest gmail amazon',
  2: 'telegram duolingo shazam soundcloud tinder bitcoin deliveroo ubereats puma newbalance reebok honda ford porsche lamborghini dropbox trello figma github firefox googlechrome safari opera nasa intel amd nvidia samsung xiaomi lg dell hp lenovo jbl wordpress shopify zoom vodafone hsbc barclays nba premierleague wikipedia cnn etsy aliexpress tesco lidl coinbase binance revolut monzo stripe klarna applemusic beatsbydre nikon kodak renault citroen fiat chevrolet nissan subaru volvo hyundai kia mclaren googlemaps googledrive x underarmour uniqlo zara',
  3: 'mastodon signal wise justeat doordash shopify wix squarespace sketch notion asana atlassian jira huawei asus bose fujifilm peugeot jeep mazda mini bugatti maserati astonmartin rollsroyce bentley unilever wwe mlb fifa vimeo patreon kickstarter wish target carrefour mcafee norton nordvpn expressvpn opensea robinhood americanexpress chase ups thenorthface puma ethereum tidal hbo spacex steam',
}

;(async () => {
  const seen = new Set()
  const list = []
  for (const [tier, slugs] of Object.entries(TIERS)) {
    for (const s of slugs.split(/\s+/)) {
      const icon = si['si' + s[0].toUpperCase() + s.slice(1)]
      if (!icon || seen.has(s)) continue
      seen.add(s)
      list.push({ slug: s, title: icon.title, hex: icon.hex, path: icon.path, tier: Number(tier) })
    }
  }
  // Measure how much of each quarter is filled, and how different the icon looks mirrored.
  const b = await chromium.launch()
  const p = await b.newPage()
  const measured = await p.evaluate((list) => {
    const N = 96
    const c = document.createElement('canvas')
    c.width = c.height = N
    const ctx = c.getContext('2d')
    return list.map((ic) => {
      ctx.clearRect(0, 0, N, N)
      ctx.save()
      ctx.scale(N / 24, N / 24)
      ctx.fill(new Path2D(ic.path))
      ctx.restore()
      const d = ctx.getImageData(0, 0, N, N).data
      const on = (x, y) => d[(y * N + x) * 4 + 3] > 127
      const quads = [0, 0, 0, 0]
      const cells = [0, 0, 0, 0, 0, 0, 0, 0, 0]
      let total = 0, diff = 0
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const v = on(x, y)
          if (v) {
            total++
            quads[(y < N / 2 ? 0 : 2) + (x < N / 2 ? 0 : 1)]++
            cells[Math.floor((y * 3) / N) * 3 + Math.floor((x * 3) / N)]++
          }
          if (v !== on(N - 1 - x, y)) diff++
        }
      const q = (N * N) / 4
      return {
        ...ic,
        quads: quads.map((n) => Math.round((n / q) * 100) / 100),
        cells: cells.map((n) => Math.round((n / ((N * N) / 9)) * 100) / 100),
        fill: Math.round((total / (N * N)) * 100) / 100,
        mirrorDiff: total ? Math.round((diff / 2 / total) * 100) / 100 : 0,
      }
    })
  }, list)
  await b.close()
  const out = path.join(__dirname, '..', 'src', 'game', 'brands.json')
  fs.writeFileSync(out, JSON.stringify(measured))
  console.log(`Wrote ${measured.length} brands to ${out}`)
})()

// Full-colour versions of logos whose real artwork uses several colours or a gradient.
// From the Iconify "logos" set (SVG Logos by Gil Barbara, CC0). Written to src/game/fullcolour.json.
;(() => {
  const icons = require('@iconify-json/logos/icons.json')
  const MAP = {
    google: 'google-icon',
    googlechrome: 'chrome',
    googledrive: 'google-drive-2020',
    googlemaps: 'google-maps',
    gmail: 'google-gmail',
    mastercard: 'mastercard',
    firefox: 'firefox',
    safari: 'safari',
    figma: 'figma',
  }
  const out = {}
  for (const [slug, name] of Object.entries(MAP)) {
    const ic = icons.icons[name]
    if (!ic) throw new Error('Missing full-colour logo ' + name)
    out[slug] = { w: ic.width ?? icons.width, h: ic.height ?? icons.height, body: ic.body }
  }
  // The set has no colour Instagram glyph, so paint the Simple Icons one with Instagram's gradient.
  const ig = require('simple-icons').siInstagram
  out.instagram = {
    w: 24,
    h: 24,
    body:
      '<defs><radialGradient id="ob-ig-a" cx="0.27" cy="1.07" r="1.3"><stop offset="0" stop-color="#fd5"/><stop offset="0.1" stop-color="#fd5"/>' +
      '<stop offset="0.5" stop-color="#ff543e"/><stop offset="1" stop-color="#c837ab"/></radialGradient>' +
      '<radialGradient id="ob-ig-b" cx="-0.17" cy="0.07" r="0.6"><stop offset="0" stop-color="#3771c8"/><stop offset="0.13" stop-color="#3771c8"/>' +
      '<stop offset="1" stop-color="#60f" stop-opacity="0"/></radialGradient></defs>' +
      `<path fill="url(#ob-ig-a)" d="${ig.path}"/><path fill="url(#ob-ig-b)" d="${ig.path}"/>`,
  }
  fs.writeFileSync(path.join(__dirname, '..', 'src', 'game', 'fullcolour.json'), JSON.stringify(out))
  console.log(`Wrote ${Object.keys(out).length} full-colour logos`)
})()
