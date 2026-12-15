// Hand-checked facts for Odd one out and Hidden meaning.
// Only brands whose logo is in brands.json are used; anything missing is skipped.

/** What each brand does, for Odd one out. A brand sits in one group only. */
export const GROUPS: Record<string, { label: string; slugs: string[] }> = {
  cars: {
    label: 'car makers',
    slugs: 'bmw audi volkswagen toyota ferrari tesla honda ford porsche lamborghini renault citroen fiat chevrolet nissan subaru volvo hyundai kia mclaren peugeot jeep mazda mini bugatti maserati astonmartin rollsroyce bentley'.split(' '),
  },
  social: { label: 'social or messaging apps', slugs: 'instagram facebook whatsapp tiktok snapchat reddit discord pinterest telegram x mastodon signal'.split(' ') },
  food: { label: 'food and drink brands', slugs: 'starbucks mcdonalds cocacola burgerking kfc redbull'.split(' ') },
  sport: { label: 'sportswear brands', slugs: 'nike adidas puma newbalance reebok underarmour thenorthface'.split(' ') },
  music: { label: 'music apps', slugs: 'spotify shazam soundcloud applemusic tidal deezer'.split(' ') },
  audio: { label: 'headphone and speaker makers', slugs: 'jbl bose beatsbydre'.split(' ') },
  money: { label: 'payment or banking brands', slugs: 'paypal visa mastercard hsbc barclays revolut monzo stripe klarna americanexpress chase wise'.split(' ') },
  crypto: { label: 'crypto brands', slugs: 'bitcoin ethereum coinbase binance opensea'.split(' ') },
  couriers: { label: 'parcel couriers', slugs: 'dhl fedex ups'.split(' ') },
  takeaway: { label: 'food delivery apps', slugs: 'deliveroo ubereats justeat doordash'.split(' ') },
  browsers: { label: 'web browsers', slugs: 'firefox googlechrome safari opera'.split(' ') },
  chips: { label: 'computer chip makers', slugs: 'intel amd nvidia'.split(' ') },
  phones: { label: 'phone makers', slugs: 'samsung xiaomi huawei'.split(' ') },
  computers: { label: 'computer makers', slugs: 'dell hp lenovo asus'.split(' ') },
  cameras: { label: 'camera brands', slugs: 'nikon kodak fujifilm'.split(' ') },
  video: { label: 'video streaming services', slugs: 'netflix youtube twitch vimeo hbo'.split(' ') },
  shops: { label: 'supermarkets and shops', slugs: 'tesco lidl carrefour target'.split(' ') },
  leagues: { label: 'sports leagues and bodies', slugs: 'nba premierleague mlb fifa wwe'.split(' ') },
  websites: { label: 'website builders', slugs: 'wordpress shopify wix squarespace'.split(' ') },
  work: { label: 'work and productivity apps', slugs: 'trello notion asana jira dropbox'.split(' ') },
  security: { label: 'antivirus or VPN brands', slugs: 'mcafee norton nordvpn expressvpn'.split(' ') },
}

export interface Meaning {
  slug: string
  answer: string // short option text (never names the brand)
  fact: string // shown after answering
}

/** The story behind a mark. Each answer doubles as a wrong option for the others. */
export const MEANINGS: Meaning[] = [
  { slug: 'audi', answer: 'Four companies that merged', fact: 'The rings are Audi, DKW, Horch and Wanderer, which joined to form Auto Union in 1932.' },
  { slug: 'subaru', answer: 'A cluster of stars', fact: 'Subaru is the Japanese name for the Pleiades star cluster, which the stars in the badge show.' },
  { slug: 'bmw', answer: 'The blue and white of a flag', fact: 'People say it is a spinning propeller, but that idea came from a 1929 advert. BMW says the quarters are the colours of Bavaria.' },
  { slug: 'volvo', answer: 'An old symbol for iron', fact: 'The circle with an arrow is the ancient chemical sign for iron, a nod to strong Swedish steel.' },
  { slug: 'hyundai', answer: 'Two people shaking hands', fact: 'The slanted H is the company and a customer shaking hands.' },
  { slug: 'ferrari', answer: 'A war pilot’s emblem', fact: 'The prancing horse was painted on the plane of Italian First World War pilot Francesco Baracca. His mother suggested Enzo Ferrari use it.' },
  { slug: 'lamborghini', answer: 'The founder’s star sign', fact: 'Ferruccio Lamborghini was a Taurus, so he chose a charging bull.' },
  { slug: 'porsche', answer: 'A city that began as a horse farm', fact: 'The horse in the middle comes from Stuttgart’s coat of arms. The city grew out of a stud farm.' },
  { slug: 'pinterest', answer: 'A pin pushed into a board', fact: 'The P is drawn as a pin, like one holding a picture to a board.' },
  { slug: 'apple', answer: 'Not being mistaken for a cherry', fact: 'Designer Rob Janoff added the bite so the shape read as an apple at small sizes, not a cherry.' },
  { slug: 'starbucks', answer: 'A twin-tailed siren from sea myths', fact: 'The green lady is a siren, a nod to coffee’s seafaring trade and Seattle’s port.' },
  { slug: 'nike', answer: 'The wing of a Greek goddess', fact: 'The swoosh suggests the wing of Nike, the Greek goddess of victory.' },
  { slug: 'airbnb', answer: 'People, places, love and the letter A', fact: 'The mark, called the Bélo, mixes a person, a location pin, a heart and an A.' },
  { slug: 'nba', answer: 'A real basketball player', fact: 'The logo’s designer has said the silhouette is based on Jerry West.' },
  { slug: 'toyota', answer: 'The hearts of a customer and a maker', fact: 'The two inner ovals are the hearts of the customer and the company. The big oval is the world around them.' },
  { slug: 'fedex', answer: 'An arrow hidden between letters', fact: 'Look at the white space between the E and the x: it makes an arrow, for speed and precision.' },
  { slug: 'beatsbydre', answer: 'A head wearing headphones', fact: 'The b in a circle also reads as a person’s head wearing headphones.' },
  { slug: 'unilever', answer: 'Lots of tiny symbols of its products', fact: 'The U is built from 25 small icons, such as a spoon, a hand and a lock of hair.' },
]
