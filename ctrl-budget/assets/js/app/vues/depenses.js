/* Écran Dépenses. */
import { ech } from '../../ui.js';
import { t } from '../../i18n.js';
import { synthese, euro, dateFr, somme, categorie } from '../../helpers.js';
import { etat } from '../etat.js';
import { titrePage, selecteurMois, videHtml } from '../gabarits.js';

/* ---------------------- Dépenses ---------------------- */

export function vueDepenses() {
  const s = synthese({ charges: etat.charges, revenus: etat.revenus, depenses: etat.depenses, cle: etat.mois });
  const parJour = new Map();
  s.depensesMois.forEach((d) => {
    if (!parJour.has(d.date)) parJour.set(d.date, []);
    parJour.get(d.date).push(d);
  });
  const jours = [...parJour.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));

  return `
  ${titrePage(t('nav.expenses'), t('exp.subtitle'), `
    ${selecteurMois()}
    <button class="btn btn-secondaire btn-sm" data-export="depenses">${ech(t('common.export'))}</button>
    <button class="btn btn-principal btn-sm" data-nouvelle-depense>${ech(t('exp.new'))}</button>`)}

  <div class="grille grille-3" style="margin-bottom:18px">
    <div class="kpi"><p class="label">${ech(t('exp.spentMonth'))}</p><div class="kpi-valeur">${ech(euro(s.totalDepenses))}</div></div>
    <div class="kpi ${s.resteReel >= 0 ? 'kpi-vert' : 'kpi-rouge'}"><p class="label">${ech(t('dash.realRest'))}</p><div class="kpi-valeur">${ech(euro(s.resteReel))}</div></div>
    <div class="kpi"><p class="label">${ech(t('exp.avgDay'))}</p><div class="kpi-valeur">${ech(euro(s.rythme))}</div></div>
  </div>

  ${jours.length ? jours.map(([date, lignes]) => `
    <div class="carte" style="margin-bottom:12px">
      <div class="carte-titre">
        <h3 style="font-size:.95rem;color:var(--ardoise)">${ech(dateFr(date))}</h3>
        <span class="montant" style="font-weight:700">${ech(euro(somme(lignes)))}</span>
      </div>
      <ul class="liste">
        ${lignes.map((d) => `<li class="ligne-item">
          <span class="ligne-nom">${ech(categorie(d.categorie).emoji)} ${ech(d.libelle)}<span class="ligne-meta">${ech(categorie(d.categorie).libelle)}</span></span>
          <span class="ligne-montant">${ech(euro(d.montant))}</span>
          <span class="actions-ligne">
            <button class="icone-btn" data-modifier-depense="${ech(d.id)}" aria-label="${ech(t('common.edit'))}">✎</button>
            <button class="icone-btn" data-supprimer-depense="${ech(d.id)}" aria-label="${ech(t('common.delete'))}">🗑</button>
          </span></li>`).join('')}
      </ul>
    </div>`).join('') : `<div class="carte">${videHtml(t('exp.empty'), t('exp.emptyHelp'))}</div>`}`;
}
