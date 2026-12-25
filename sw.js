// Offline-first Service Worker for 雾灯狐英语.
// All URLs resolve relative to this worker's own scope so root ("/") and
// subpath ("/english-pet-wechat-trial/") deployments both work identically.
const CACHE_NAME = 'misty-fox-v1'

const CORE_ASSETS = [
 './',
 'index.html',
 'manifest.webmanifest',
 'style.css',
 'Nunito_700Bold.ttf',
 'paw.svg',
 'apple-touch-icon.png',
 'icon-192.png',
 'icon-512.png',
 'meadow.jpg',
 'words.jpg',
 'scenes.jpg',
 'puppy-poses.jpg',
 'phone-entry.mjs',
 'app.mjs',
 'audio.mjs',
 'evaluate.mjs',
 'growth.mjs',
 'guide.mjs',
 'icons.mjs',
 'lesson.mjs',
 'pets.mjs',
 'progress-store.mjs',
 'revisit.mjs',
 'pet/egg.jpg',
 'pet/baby.jpg',
 'pet/dragon/egg.webp',
 'pet/dragon/egg-thumb.webp',
 'pet/dragon/baby.webp',
 'pet/dragon/baby-thumb.webp'
]

const WORDS = ['bag', 'ball', 'bed', 'book', 'box', 'cat', 'cup', 'dog', 'fish', 'hat', 'mat', 'moon', 'pen', 'sat', 'sun']
const CUES = ['blend', 'challenge', 'choose', 'parts', 'picture', 'spell']
const UNITS = ['a', 'aw', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'l', 'm', 'n', 'o', 'oo-long', 'oo-short', 'p', 's', 'sh', 't', 'u', 'x']

const BACKGROUND_ASSETS = [
 // Remaining pet stage images
 'pet/child.jpg',
 'pet/teen.jpg',
 'pet/adult.jpg',
 'pet/final.jpg',
 'pet/dragon/child.webp',
 'pet/dragon/child-thumb.webp',
 'pet/dragon/teen.webp',
 'pet/dragon/teen-thumb.webp',
 'pet/dragon/adult.webp',
 'pet/dragon/adult-thumb.webp',
 'pet/dragon/final.webp',
 'pet/dragon/final-thumb.webp',
 // Local acoustic model & worker files
 'ai/worker.mjs',
 'ai/recognize.mjs',
 'ai/features.mjs',
 'ai/speech.mjs',
 'ai/templates.json',
 'ai/contrasts.json',
 'ai/exemplars.json',
 'ai/en-us/dict.txt',
 'ai/en-us/feat_params.json',
 'ai/en-us/noisedict.txt',
 'ai/en-us/mdef.bin',
 'ai/en-us/means.bin',
 'ai/en-us/variances.bin',
 'ai/en-us/transition_matrices.bin',
 'ai/en-us/sendump.bin',
 // 73 WAV audio files (6 cues + 22 units + 45 word clips)
 ...CUES.map(c => `voice/sample-cue-${c}.wav`),
 ...UNITS.map(u => `voice/sample-unit-${u}.wav`),
 ...WORDS.flatMap(w => ['normal', 'slow', 'example'].map(k => `voice/sample-word-${w}-${k}.wav`))
]

function scopeBase() {
 return (self.registration && self.registration.scope) || new URL('./', self.location.href).href
}

function assetUrl(relPath) {
 return new URL(relPath, scopeBase()).href
}

function cleanUrl(rawUrl) {
 const u = new URL(rawUrl)
 u.search = ''
 u.hash = ''
 return u.href
}

async function cacheBatch(cache, paths, batchSize = 4) {
 for (let i = 0; i < paths.length; i += batchSize) {
  const slice = paths.slice(i, i + batchSize)
  await Promise.allSettled(slice.map(async relPath => {
   const url = assetUrl(relPath)
   const hit = await cache.match(url)
   if (hit) return
   const resp = await fetch(url, {cache: 'no-cache'})
   if (resp && resp.ok && resp.type === 'basic') {
    await cache.put(url, resp)
   }
  }))
 }
}

let warming = null
function warmBackground() {
 if (warming) return warming
 warming = caches.open(CACHE_NAME)
  .then(cache => cacheBatch(cache, BACKGROUND_ASSETS, 4))
  .catch(() => {})
  .finally(() => { warming = null })
 return warming
}

self.addEventListener('install', event => {
 event.waitUntil(
  caches.open(CACHE_NAME)
   .then(cache => cacheBatch(cache, CORE_ASSETS, 6))
   .then(() => self.skipWaiting())
 )
})

self.addEventListener('activate', event => {
 event.waitUntil(
  caches.keys()
   .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
   .then(() => self.clients.claim())
   .then(() => warmBackground())
 )
})

self.addEventListener('message', event => {
 if (event.data && event.data.type === 'WARM_CACHE') {
  event.waitUntil(warmBackground())
 }
})

self.addEventListener('fetch', event => {
 const {request} = event
 if (request.method !== 'GET') return
 const url = new URL(request.url)
 if (url.origin !== self.location.origin) return
 if (url.protocol !== 'http:' && url.protocol !== 'https:') return
 const base = scopeBase()
 if (!url.href.startsWith(base)) return

 const key = cleanUrl(request.url)
 event.respondWith((async () => {
  const cache = await caches.open(CACHE_NAME)
  const cached = (await cache.match(key)) || (await cache.match(request, {ignoreSearch: true}))
  if (cached) return cached

  try {
   const response = await fetch(request)
   if (response && response.ok && response.type === 'basic') {
    cache.put(key, response.clone()).catch(() => {})
   }
   return response
  } catch (err) {
   if (request.mode === 'navigate') {
    const fallback = (await cache.match(assetUrl('index.html'))) || (await cache.match(assetUrl('./')))
    if (fallback) return fallback
   }
   throw err
  }
 })())
})
