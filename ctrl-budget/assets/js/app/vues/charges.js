/* Écran Charges. */
import { ech } from '../../ui.js';
import { t } from '../../i18n.js';
import {
  chargesDuMois, NATURES_CLES, libelleNature, somme, euroArrondi, euro, mensualitesRestantes,
  categorie, libelleMoisCourt, dateFr, classeNature
} from '../../helpers.js';
import { etat } from '../etat.js';
import { titrePage, selecteurMois, videHtml } from '../gabarits.js';

/* ---------------------- Charges ---------------------- */

export function vueCharges() {
  const duMois = chargesDuMois(etat.charges, etat.mois);
  const filtrees = etat.filtreNature === 'tout' ? duMois : duMois.filter((c) => c.nature === etat.filtreNature);

  const puces = ['tout', ...NATURES_CLES].map((cle) => {
    const libelle = cle === 'tout' ? t('charges.all') : libelleNature(cle);
    const montant = cle === 'tout' ? somme(duMois) : somme(duMois.filter((c) => c.nature === cle));
    return `<button class="puce" data-filtre="${cle}" aria-pressed="${etat.filtreNature === cle}">${ech(libelle)} · ${ech(euroArrondi(montant))}</button>`;
  }).join('');

  return `
  ${titrePage(t('nav.charges'), t('charges.subtitle'), `
    ${selecteurMois()}
    <button class="btn btn-secondaire btn-sm" data-export="charges">${ech(t('common.export'))}</button>
    <button class="btn btn-principal btn-sm" data-nouvelle-charge>${ech(t('charges.new'))}</button>`)}

  <div class="filtres">${puces}</div>

  <div class="carte">
    <div class="carte-titre">
      <h3>${ech(t('charges.count', { n: filtrees.length }))}</h3>
      <span class="montant" style="font-weight:700;font-size:1.15rem">${ech(euro(somme(filtrees)))}</span>
    </div>
    ${filtrees.length ? `<ul class="liste">${filtrees.map(ligneCharge).join('')}</ul>` : videHtml(t('charges.empty'), t('charges.emptyHelp'))}
  </div>`;
}

function ligneCharge(c) {
  const restantes = mensualitesRestantes(etat.mois, c.date_fin);
  const meta = [
    categorie(c.categorie).libelle,
    c.jour_prelevement ? t('dash.onDay', { d: c.jour_prelevement, m: libelleMoisCourt(etat.mois) }) : null,
    c.date_debut ? t('charges.from', { d: dateFr(c.date_debut) }) : null,
    c.date_fin ? `${t('charges.endedOn', { d: dateFr(c.date_fin) })} · ${t('charges.monthsLeft', { n: restantes })}` : null
  ].filter(Boolean).join(' · ');

  return `<li class="ligne-item">
    <span class="ligne-nom">${ech(c.libelle)}
      <span class="tag ${classeNature(c.nature)}">${ech(libelleNature(c.nature))}</span>
      <span class="ligne-meta">${ech(meta)}</span></span>
    <span class="ligne-montant">${ech(euro(c.montant))}</span>
    <span class="actions-ligne">
      <button class="icone-btn" data-modifier-charge="${ech(c.id)}" aria-label="${ech(t('common.edit'))}">✎</button>
      <button class="icone-btn" data-supprimer-charge="${ech(c.id)}" aria-label="${ech(t('common.delete'))}">🗑</button>
    </span></li>`;
}
