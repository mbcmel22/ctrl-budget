/* Mode sans réseau et installation sur l'écran d'accueil.

   Sans réseau, l'appli affiche la dernière copie des données gardée sur
   l'appareil, et les nouvelles dépenses attendent ici d'être envoyées au
   retour du réseau. La copie est effacée à la déconnexion. */
import { t } from './i18n.js';

const COPIE = 'ctrl-copie:';
const ATTENTE = 'ctrl-attente:';

const lire = (cle, defaut) => {
  try { return JSON.parse(localStorage.getItem(cle)) ?? defaut; } catch { return defaut; }
};
const ecrireLocal = (cle, valeur) => {
  try { localStorage.setItem(cle, JSON.stringify(valeur)); } catch { /* stockage plein ou interdit */ }
};

/* Une erreur Supabase due au réseau (et non à un refus de la base). */
export function erreurReseau(erreur) {
  if (!navigator.onLine) return true;
  return !!erreur && /fetch|network|load failed|réseau/i.test(String(erreur.message || erreur));
}

/* ---------- Copie des données ---------- */
export const garderCopie = (uid, donnees) => ecrireLocal(COPIE + uid, { ...donnees, le: new Date().toISOString() });
export const lireCopie = (uid) => lire(COPIE + uid, null);

export function effacerCopies() {
  Object.keys(localStorage).filter((k) => k.startsWith(COPIE)).forEach((k) => localStorage.removeItem(k));
}

/* ---------- Dépenses en attente d'envoi ---------- */
export const enAttente = (uid) => lire(ATTENTE + uid, []);

export function mettreEnAttente(uid, ligne) {
  const liste = enAttente(uid);
  liste.push(ligne);
  ecrireLocal(ATTENTE + uid, liste);
}

/* Envoie les dépenses en attente une par une ; celles qui échouent restent.
   Renvoie le nombre de dépenses envoyées. */
export async function envoyerAttente(uid, envoyer) {
  const liste = enAttente(uid);
  if (!liste.length || !navigator.onLine) return 0;
  const reste = [];
  let envoyees = 0;
  for (const ligne of liste) {
    const { id, ...contenu } = ligne; // l'identifiant provisoire reste ici
    void id;
    const erreur = await envoyer(contenu).catch((e) => e);
    if (erreur) reste.push(ligne); else envoyees++;
  }
  if (reste.length) ecrireLocal(ATTENTE + uid, reste); else localStorage.removeItem(ATTENTE + uid);
  return envoyees;
}

/* ---------- Bandeau « hors ligne » ---------- */
export function bandeau(horsLigne, date) {
  const el = document.getElementById('horsLigne');
  if (!el) return;
  el.hidden = !horsLigne;
  if (horsLigne) {
    const quand = date ? new Date(date).toLocaleString(document.documentElement.lang || 'fr', { dateStyle: 'short', timeStyle: 'short' }) : '';
    el.textContent = t('off.banner') + (quand ? ' ' + t('off.since', { d: quand }) : '');
  }
}

/* ---------- Installation sur l'écran d'accueil ---------- */
let invite = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); invite = e; });
window.addEventListener('appinstalled', () => { invite = null; });

export const estInstallee = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const peutInstaller = () => !!invite;
export const surIphone = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

export async function installer() {
  if (!invite) return false;
  invite.prompt();
  const { outcome } = await invite.userChoice;
  invite = null;
  return outcome === 'accepted';
}
