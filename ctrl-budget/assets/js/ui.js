/* Utilitaires d'interface partagés par toutes les pages. */

/* ---------- Sécurité d'affichage : jamais d'injection HTML ---------- */
export function ech(valeur) {
  return String(valeur ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/* ---------- Messages courts ----------
   La zone d'annonce existe dès le chargement : un lecteur d'écran n'annonce
   que ce qui arrive dans une zone qu'il connaît déjà. Les erreurs restent
   plus longtemps et le message ne disparaît pas tant que la souris ou le
   clavier est dessus. */
function zoneToasts() {
  let zone = document.querySelector('.toast-zone');
  if (!zone) {
    zone = document.createElement('div');
    zone.className = 'toast-zone';
    zone.setAttribute('role', 'status');
    zone.setAttribute('aria-live', 'polite');
    document.body.appendChild(zone);
  }
  return zone;
}

export function toast(message, ton = 'ok') {
  const zone = zoneToasts();
  const el = document.createElement('div');
  el.className = 'toast ' + (ton === 'ko' ? 'ko' : ton === 'neutre' ? '' : 'ok');
  el.textContent = message;
  zone.appendChild(el);
  const duree = ton === 'ko' ? 10000 : 5000;
  let minuteur = setTimeout(() => el.remove(), duree);
  const pause = () => clearTimeout(minuteur);
  const reprise = () => { minuteur = setTimeout(() => el.remove(), 2000); };
  el.addEventListener('mouseenter', pause);
  el.addEventListener('mouseleave', reprise);
}

/* ---------- Modale accessible ----------
   Le clavier reste dans la fenêtre (Tab et Maj+Tab tournent en boucle) et,
   à la fermeture, revient sur le bouton qui l'avait ouverte. */
const FOCUSABLES = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
let retourFocus = null;

export function ouvrirModale(titre, contenuHtml, surOuverture) {
  const declencheur = document.activeElement;
  fermerModale();
  retourFocus = declencheur && declencheur !== document.body ? declencheur : null;
  const fond = document.createElement('div');
  fond.className = 'modale-fond';
  fond.innerHTML = `
    <div class="modale" role="dialog" aria-modal="true" aria-labelledby="modaleTitre">
      <div class="modale-entete">
        <h2 id="modaleTitre">${ech(titre)}</h2>
        <button class="icone-btn" data-fermer aria-label="Fermer">✕</button>
      </div>
      <div class="modale-corps"></div>
    </div>`;
  fond.querySelector('.modale-corps').innerHTML = contenuHtml;
  document.body.appendChild(fond);
  document.body.style.overflow = 'hidden';

  fond.addEventListener('click', (e) => {
    if (e.target === fond || e.target.hasAttribute('data-fermer')) fermerModale();
  });
  document.addEventListener('keydown', clavierModale);
  const premier = fond.querySelector('input, select, textarea, button:not([data-fermer])');
  if (premier) premier.focus();
  if (surOuverture) surOuverture(fond);
  return fond;
}

function clavierModale(e) {
  if (e.key === 'Escape') { fermerModale(); return; }
  if (e.key !== 'Tab') return;
  const fond = document.querySelector('.modale-fond');
  if (!fond) return;
  const liste = [...fond.querySelectorAll(FOCUSABLES)].filter((el) => el.offsetParent !== null);
  if (!liste.length) return;
  const premier = liste[0], dernier = liste[liste.length - 1];
  if (!fond.contains(document.activeElement)) { e.preventDefault(); premier.focus(); }
  else if (e.shiftKey && document.activeElement === premier) { e.preventDefault(); dernier.focus(); }
  else if (!e.shiftKey && document.activeElement === dernier) { e.preventDefault(); premier.focus(); }
}

export function fermerModale() {
  const fond = document.querySelector('.modale-fond');
  if (fond) fond.remove();
  document.body.style.overflow = '';
  document.removeEventListener('keydown', clavierModale);
  const cible = retourFocus;
  retourFocus = null;
  if (fond && cible && cible.isConnected) cible.focus();
}

/* ---------- Erreur sur un champ ----------
   Signale le champ fautif lui-même (pas seulement un message qui passe) :
   bordure rouge, texte d'erreur sous le champ lu par les lecteurs d'écran,
   et le curseur placé dedans. Renvoie undefined pour pouvoir écrire
   « return erreurChamp(...) » dans les validations. */
export function erreurChamp(champ, message) {
  if (!champ) { toast(message, 'ko'); return; }
  const id = `${champ.id}-erreur`;
  let note = document.getElementById(id);
  if (!note) {
    note = document.createElement('p');
    note.id = id;
    note.className = 'erreur-champ';
    champ.insertAdjacentElement('afterend', note);
  }
  note.textContent = message;
  champ.setAttribute('aria-invalid', 'true');
  const decrit = (champ.getAttribute('aria-describedby') || '').split(' ').filter((x) => x && x !== id);
  champ.setAttribute('aria-describedby', [id, ...decrit].join(' '));
  champ.addEventListener('input', () => {
    champ.removeAttribute('aria-invalid');
    note.remove();
    const reste = (champ.getAttribute('aria-describedby') || '').split(' ').filter((x) => x && x !== id);
    if (reste.length) champ.setAttribute('aria-describedby', reste.join(' ')); else champ.removeAttribute('aria-describedby');
  }, { once: true });
  champ.focus();
  toast(message, 'ko');
}

/* ---------- Confirmation ---------- */
export function confirmer(titre, texte, libelleAction = 'Confirmer') {
  return new Promise((resoudre) => {
    const fond = ouvrirModale(titre, `
      <p>${ech(texte)}</p>
      <div class="onb-actions">
        <button class="btn btn-secondaire" data-non>Annuler</button>
        <button class="btn btn-danger" data-oui>${ech(libelleAction)}</button>
      </div>`);
    fond.querySelector('[data-non]').onclick = () => { fermerModale(); resoudre(false); };
    fond.querySelector('[data-oui]').onclick = () => { fermerModale(); resoudre(true); };
  });
}

/* ---------- Retour en haut ---------- */
function brancherRetourHaut() {
  const bouton = document.getElementById('retourHaut');
  if (!bouton) return;
  const cible = document.querySelector('main.app') ? window : window;
  const basculer = () => bouton.classList.toggle('visible', window.scrollY > 320);
  window.addEventListener('scroll', basculer, { passive: true });
  basculer();
  bouton.addEventListener('click', () => {
    const doux = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    cible.scrollTo({ top: 0, behavior: doux ? 'smooth' : 'auto' });
    const ancre = document.querySelector('h1, .marque');
    if (ancre) ancre.setAttribute('tabindex', '-1'), ancre.focus({ preventScroll: true });
  });
}

/* ---------- Année du pied de page ---------- */
function majAnnee() {
  const el = document.getElementById('annee');
  if (el) el.textContent = String(new Date().getFullYear());
}

brancherRetourHaut();
majAnnee();
if (document.body) zoneToasts();

/* ---------- Appli installable et utilisable sans réseau ----------
   Le service worker ne change rien en ligne : il garde seulement une copie
   des pages pour quand le réseau manque. */
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('Mode hors ligne indisponible', e));
  });
}
