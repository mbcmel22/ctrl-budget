/* Service worker de CTRL Budget.

   Principe : en ligne, le site se comporte exactement comme un site normal,
   toujours à jour (on demande d'abord au réseau). Ce qui arrive est gardé
   en copie, et cette copie ne sert que quand il n'y a pas de réseau.

   Ne passent jamais par ici : les données (Supabase), les taux de change et
   toute requête autre que GET. */

const VERSION = 'ctrl-budget-v1';

/* Le minimum pour ouvrir l'appli sans réseau. Le reste (bibliothèque
   Supabase, polices…) est gardé au fil de l'utilisation. */
const SOCLE = [
  '/', '/index.html', '/app.html', '/connexion.html', '/onboarding.html',
  '/mentions-legales.html', '/confidentialite.html', '/manifest.webmanifest',
  '/assets/css/styles.css',
  '/assets/js/app.js', '/assets/js/ui.js', '/assets/js/i18n.js', '/assets/js/helpers.js',
  '/assets/js/charts.js', '/assets/js/config.js', '/assets/js/supabase.js', '/assets/js/devises.js',
  '/assets/js/hors-ligne.js', '/assets/js/connexion.js', '/assets/js/onboarding.js', '/assets/js/import-fichier.js',
  '/assets/js/app/etat.js', '/assets/js/app/gabarits.js', '/assets/js/app/branchement.js',
  '/assets/js/app/reglages.js', '/assets/js/app/exports.js',
  '/assets/js/app/formulaires/saisies.js', '/assets/js/app/formulaires/compte.js',
  '/assets/js/app/vues/tableau.js', '/assets/js/app/vues/charges.js', '/assets/js/app/vues/depenses.js',
  '/assets/js/app/vues/credits.js', '/assets/js/app/vues/epargne.js', '/assets/js/app/vues/profil.js',
  '/assets/img/favicon.png', '/assets/img/icon-blanc.png', '/assets/img/icon.png',
  '/assets/img/appli-192.png', '/assets/img/appli-512.png'
];

/* Sites extérieurs dont on garde une copie : la bibliothèque Supabase et les polices. */
const EXTERIEURS = ['https://esm.sh', 'https://fonts.googleapis.com', 'https://fonts.gstatic.com'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    /* Un fichier manquant ne doit pas bloquer l'installation. */
    await Promise.all(SOCLE.map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const nom of await caches.keys()) if (nom !== VERSION) await caches.delete(nom);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const memeSite = url.origin === self.location.origin;
  if (!memeSite && !EXTERIEURS.includes(url.origin)) return;

  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    try {
      const reponse = await fetch(req);
      if (reponse.ok || reponse.type === 'opaque') cache.put(req, reponse.clone()).catch(() => {});
      return reponse;
    } catch (erreur) {
      /* Pas de réseau : la dernière copie, même si elle a été prise avec un
         autre numéro de version dans l'adresse (?v=…). */
      const copie = await cache.match(req) || await cache.match(req, { ignoreSearch: true });
      if (copie) return copie;
      if (req.mode === 'navigate') {
        const page = url.pathname.replace(/\/$/, '/index.html');
        const repli = await cache.match(page.endsWith('.html') ? page : page + '.html', { ignoreSearch: true })
          || await cache.match('/app.html');
        if (repli) return repli;
      }
      throw erreur;
    }
  })());
});
