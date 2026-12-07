/* Morceaux d'écran réutilisés : listes de choix, titres, sélecteur de mois. */
import { ech } from '../ui.js';
import { t } from '../i18n.js';
import {
  NATURES_CLES, libelleNature, CATEGORIES_CLES, categorie, TYPES_REVENU_CLES, libelleTypeRevenu,
  moisCourant, libelleMois
} from '../helpers.js';
import { etat } from './etat.js';

export const optionsNature = (sel) => NATURES_CLES.map((k) => `<option value="${k}" ${sel === k ? 'selected' : ''}>${ech(libelleNature(k))}</option>`).join('');
export const optionsCategorie = (sel) => CATEGORIES_CLES.map((k) => { const c = categorie(k); return `<option value="${k}" ${sel === k ? 'selected' : ''}>${ech(c.emoji + ' ' + c.libelle)}</option>`; }).join('');
export const optionsTypeRevenu = (sel) => TYPES_REVENU_CLES.map((k) => `<option value="${k}" ${sel === k ? 'selected' : ''}>${ech(libelleTypeRevenu(k))}</option>`).join('');

export function selecteurMois() {
  const courant = etat.mois === moisCourant();
  return `
  <div class="bloc-mois">
    <div class="selecteur-mois">
      <button data-mois="-1" aria-label="${ech(t('common.prevMonth'))}">‹</button>
      <button class="selecteur-label" data-choisir-mois aria-label="${ech(libelleMois(etat.mois))}, ${ech(t('common.chooseMonth').toLowerCase())}">${ech(libelleMois(etat.mois))}</button>
      <button data-mois="1" aria-label="${ech(t('common.nextMonth'))}">›</button>
    </div>
    ${courant ? '' : `<button class="btn btn-fantome btn-sm" data-mois-courant>↺ ${ech(t('common.thisMonth'))}</button>`}
  </div>`;
}

export const titrePage = (titre, sousTitre, droite = '') => `
  <div class="app-titre">
    <div><h1>${ech(titre)}</h1><p>${ech(sousTitre)}</p></div>
    <div class="app-actions">${droite}</div>
  </div>`;

export const videHtml = (titre, texte) => `<div class="vide"><strong>${ech(titre)}</strong>${ech(texte)}</div>`;
