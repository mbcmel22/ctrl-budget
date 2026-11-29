/* Écran Crédits. */
import { ech } from '../../ui.js';
import { t } from '../../i18n.js';
import {
  synthese, mensualitesRestantes, euro, pourcent, dateFr, euroArrondi, libelleMois, somme
} from '../../helpers.js';
import { etat } from '../etat.js';
import { titrePage, selecteurMois, videHtml } from '../gabarits.js';

/* ---------------------- Crédits ---------------------- */

export function vueCredits() {
  const s = synthese({ charges: etat.charges, revenus: etat.revenus, depenses: etat.depenses, cle: etat.mois });
  const credits = s.chargesMois.filter((c) => c.nature === 'credit');
  const avecFin = credits.filter((c) => c.date_fin);
  const capitalRestant = avecFin.reduce((acc, c) => acc + c.montant * (mensualitesRestantes(etat.mois, c.date_fin) || 0), 0);
  const liberations = avecFin.map((c) => ({ ...c, fin: c.date_fin.slice(0, 7) })).sort((a, b) => (a.fin < b.fin ? -1 : 1));

  return `
  ${titrePage(t('nav.credits'), t('cred.subtitle'), selecteurMois())}

  <div class="grille grille-3" style="margin-bottom:18px">
    <div class="kpi"><p class="label">${ech(t('cred.monthly'))}</p><div class="kpi-valeur">${ech(euro(s.totalCredits))}</div><p class="kpi-detail">${ech(t('cred.inProgress', { n: credits.length }))}</p></div>
    <div class="kpi"><p class="label">${ech(t('cred.remainingDebt'))}</p><div class="kpi-valeur">${ech(euro(capitalRestant))}</div><p class="kpi-detail">${ech(avecFin.length < credits.length ? t('cred.excluded') : t('cred.basisEnd'))}</p></div>
    <div class="kpi ${s.tauxEndettement > 35 ? 'kpi-rouge' : ''}"><p class="label">${ech(t('cred.ratio'))}</p><div class="kpi-valeur">${ech(pourcent(s.tauxEndettement))}</div><p class="kpi-detail">${ech(t('cred.threshold'))}</p></div>
  </div>

  <div class="carte" style="margin-bottom:16px">
    <div class="carte-titre"><h3>${ech(t('cred.yours'))}</h3></div>
    ${credits.length ? `<ul class="liste">${credits.map((c) => {
      const n = mensualitesRestantes(etat.mois, c.date_fin);
      return `<li class="ligne-item">
        <span class="ligne-nom">${ech(c.libelle)}<span class="ligne-meta">${ech(c.date_fin ? t('cred.until', { n, d: dateFr(c.date_fin) }) : t('cred.unknown'))}</span></span>
        <span class="ligne-montant">${ech(euro(c.montant))}${c.date_fin ? `<span class="ligne-meta" style="display:block;text-align:right">${ech(t('cred.remains', { m: euroArrondi(c.montant * n) }))}</span>` : ''}</span>
        <span class="actions-ligne"><button class="icone-btn" data-modifier-charge="${ech(c.id)}" aria-label="${ech(t('common.edit'))}">✎</button></span></li>`;
    }).join('')}</ul>` : videHtml(t('cred.none'), t('cred.noneHelp'))}
  </div>

  ${liberations.length ? `
  <div class="carte">
    <div class="carte-titre"><h3>${ech(t('cred.freed'))}</h3></div>
    <ul class="liste">
      ${liberations.map((c) => `<li class="ligne-item">
        <span class="ligne-nom">${ech(libelleMois(c.fin))}<span class="ligne-meta">${ech(t('cred.endOf', { l: c.libelle }))}</span></span>
        <span class="ligne-montant" style="color:var(--menthe)">${ech(t('cred.perMonth', { m: euro(c.montant) }))}</span></li>`).join('')}
    </ul>
    <p class="aide" style="margin-top:14px">${ech(t('cred.afterAll', { m: euro(somme(liberations)) }))}</p>
  </div>` : ''}`;
}
