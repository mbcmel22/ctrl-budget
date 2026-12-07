import { sessionRequise } from './supabase.js';
import { toast, ech } from './ui.js';
import { t } from './i18n.js';
import { charger, vue, etat, brancherEcran, envoyerDepensesEnAttente } from './app/etat.js';
import { vueTableau } from './app/vues/tableau.js';
import { vueCharges } from './app/vues/charges.js';
import { vueDepenses } from './app/vues/depenses.js';
import { vueCredits } from './app/vues/credits.js';
import { vueEpargne } from './app/vues/epargne.js';
import { vueProfil } from './app/vues/profil.js';
import { ouvrirDepense } from './app/formulaires/saisies.js';
import { brancher } from './app/branchement.js';
import { bandeau } from './hors-ligne.js';

async function rafraichir() {
  try {
    await charger();
  } catch (erreur) {
    console.error('Erreur de chargement', erreur);
    toast(`${t('common.loadError')} ${erreur.message || ''}`.trim(), 'ko');
  }
  rendre();
}

/* ====================== Rendu ====================== */

function rendre() {
  try {
    rendreVues();
  } catch (erreur) {
    console.error('Erreur de rendu', erreur);
    vue.innerHTML = `<div class="conteneur"><div class="alerte alerte-danger" style="margin-top:20px">
      ${ech(t('common.renderError'))}<br><code style="font-size:.82rem">${ech(erreur.message || erreur)}</code>
    </div></div>`;
  }
}

/* Après un nouveau rendu, le bouton qui avait le focus est remplacé par une
   copie : on rend le focus à cette copie pour que le clavier et les lecteurs
   d'écran ne repartent pas du haut de la page. */
function reperer(el) {
  if (!el || el === vue || !vue.contains(el)) return null;
  const attr = [...el.attributes].find((a) => a.name.startsWith('data-')) || (el.id && { name: 'id', value: el.id });
  if (!attr) return null;
  const selecteur = attr.name === 'id' ? `#${CSS.escape(attr.value)}` : `[${attr.name}${attr.value ? `="${CSS.escape(attr.value)}"` : ''}]`;
  return { selecteur, rang: [...vue.querySelectorAll(selecteur)].indexOf(el) };
}

function rendreVues() {
  const repere = reperer(document.activeElement);
  traduireCoquille();
  document.title = `${t(LIBELLES[etat.onglet])} · CTRL Budget`;
  document.querySelectorAll('.onglet').forEach((b) => {
    if (b.dataset.vue === etat.onglet) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });

  const vues = { tableau: vueTableau, charges: vueCharges, depenses: vueDepenses, credits: vueCredits, epargne: vueEpargne, reglages: vueProfil };
  vue.innerHTML = `<div class="conteneur">${vues[etat.onglet]()}</div>`;
  brancher();
  if (repere && !document.querySelector('.modale-fond')) {
    const cible = vue.querySelectorAll(repere.selecteur)[repere.rang] || vue.querySelector(repere.selecteur);
    if (cible) cible.focus({ preventScroll: true });
  }
}

const LIBELLES = {
  tableau: 'nav.dashboard', charges: 'nav.charges', depenses: 'nav.expenses',
  credits: 'nav.credits', epargne: 'nav.savings', reglages: 'nav.profile'
};

function traduireCoquille() {
  document.querySelectorAll('.onglet').forEach((b) => { b.textContent = t(LIBELLES[b.dataset.vue]); });
  const ajout = document.getElementById('btnAjoutRapide');
  if (ajout) ajout.textContent = t('nav.addExpense');
  const profil = document.querySelector('.etiquette-profil');
  if (profil) profil.textContent = t('nav.profile');
}


brancherEcran({ rafraichir, rendre });

/* ====================== Démarrage ====================== */

document.querySelectorAll('.onglet').forEach((b) => {
  b.onclick = () => { etat.onglet = b.dataset.vue; etat.filtreNature = 'tout'; rendre(); window.scrollTo({ top: 0 }); };
});

document.getElementById('btnProfil').onclick = () => {
  etat.onglet = 'reglages';
  rendre();
  window.scrollTo({ top: 0 });
};
document.getElementById('btnAjoutRapide').onclick = () => ouvrirDepense(null);

document.addEventListener('keydown', (e) => {
  const saisie = ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName);
  if (!saisie && e.key.toLowerCase() === 'd' && !e.metaKey && !e.ctrlKey && !document.querySelector('.modale-fond')) {
    e.preventDefault();
    ouvrirDepense(null);
  }
});

(async () => {
  etat.session = await sessionRequise();
  if (!etat.session) return;

  document.getElementById('avatar').textContent = (etat.session.user.email || '?')[0].toUpperCase();

  if (!await charger()) return;
  if (!etat.profil.onboarding_done) return location.replace('/onboarding.html');

  if (etat.profil.prenom) document.getElementById('avatar').textContent = etat.profil.prenom[0].toUpperCase();
  rendre();

  /* Raccourci « Ajouter une dépense » de l'icône de l'appli. */
  if (new URLSearchParams(location.search).get('ajout') === 'depense') {
    history.replaceState(null, '', location.pathname);
    ouvrirDepense(null);
  }

  /* Dépenses saisies sans réseau : envoyées dès que possible. */
  const synchroniser = async () => { if (await envoyerDepensesEnAttente()) await rafraichir(); else if (etat.horsLigne) await rafraichir(); };
  window.addEventListener('online', synchroniser);
  window.addEventListener('offline', () => { etat.horsLigne = true; bandeau(true); });
  if (navigator.onLine) synchroniser();
})();
