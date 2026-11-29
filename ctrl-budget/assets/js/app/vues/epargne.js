/* Écran Épargne. */
import { ech } from '../../ui.js';
import { t } from '../../i18n.js';
import {
  soldeEpargne, libelleMoisCourt, moisPrecedent, euro, libelleMois, dateFr
} from '../../helpers.js';
import { barres } from '../../charts.js';
import { etat } from '../etat.js';
import { titrePage, selecteurMois, videHtml } from '../gabarits.js';

/* ---------------------- Épargne ---------------------- */

export function etatEpargne() {
  return soldeEpargne({
    charges: etat.charges,
    mouvements: etat.epargne,
    initial: etat.profil.epargne_initiale || 0,
    jusquA: etat.mois
  });
}

export function vueEpargne() {
  const { total, serie } = etatEpargne();
  const moisSerie = serie.find((x) => x.cle === etat.mois) || { auto: 0, manuels: 0 };
  const objectif = Number(etat.profil.objectif_epargne) || 0;
  const verse = moisSerie.auto + Math.max(0, moisSerie.manuels);
  const progression = objectif > 0 ? Math.min(100, (verse / objectif) * 100) : 0;

  const douzeMois = serie.slice(-12).map((x, i, tab) => ({
    libelle: libelleMoisCourt(x.cle), valeur: Math.max(0, x.cumul), actif: i === tab.length - 1
  }));

  const rythme = serie.slice(-3).reduce((acc, x) => acc + x.auto + x.manuels, 0) / Math.min(3, serie.length || 1);

  const mouvementsMois = [...etat.epargne]
    .filter((m) => (m.date || '') >= moisPrecedent(etat.mois, 5) + '-01')
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 12);

  return `
  ${titrePage(t('nav.savings'), t('sav.subtitle'), `
    ${selecteurMois()}
    <button class="btn btn-secondaire btn-sm" data-corriger-solde>${ech(t('sav.adjust'))}</button>
    <button class="btn btn-principal btn-sm" data-nouveau-mouvement>${ech(t('sav.newMovement'))}</button>`)}

  <div class="grille grille-3" style="margin-bottom:16px">
    <div class="kpi kpi-vert">
      <p class="label">${ech(t('sav.balance'))}</p>
      <div class="kpi-valeur">${ech(euro(total))}</div>
      <p class="kpi-detail">${ech(t('sav.balanceHelp'))}</p>
    </div>
    <div class="kpi">
      <p class="label">${ech(t('sav.monthlyAuto'))}</p>
      <div class="kpi-valeur">${ech(euro(moisSerie.auto))}</div>
      <p class="kpi-detail">${ech(t('sav.monthlyAutoHelp'))}</p>
    </div>
    <div class="kpi">
      <p class="label">${ech(t('sav.goal'))}</p>
      <div class="kpi-valeur">${ech(objectif ? euro(objectif) : '—')}</div>
      <p class="kpi-detail">${ech(objectif ? (verse >= objectif ? t('sav.goalReached') : t('sav.goalMissing', { m: euro(objectif - verse) })) : t('sav.noGoal'))}</p>
    </div>
  </div>

  ${objectif > 0 ? `
  <div class="carte" style="margin-bottom:16px">
    <div class="carte-titre"><h3>${ech(t('sav.goal'))} · ${ech(libelleMois(etat.mois))}</h3><span class="montant" style="font-weight:700">${ech(euro(verse))} / ${ech(euro(objectif))}</span></div>
    <div class="jauge"><i style="width:${progression.toFixed(1)}%;background:${verse >= objectif ? 'var(--menthe)' : 'var(--encre)'}"></i></div>
  </div>` : ''}

  <div class="carte" style="margin-bottom:16px">
    <div class="carte-titre"><h3>${ech(t('sav.evolution'))}</h3></div>
    ${barres(douzeMois, { description: t('sav.evolution') })}
    ${rythme > 0 ? `<p class="aide" style="margin-top:12px">${ech(t('sav.projection', { m: euro(total + rythme * 12) }))}</p>` : ''}
  </div>

  <div class="carte">
    <div class="carte-titre">
      <h3>${ech(t('sav.history'))}</h3>
      <button class="btn btn-fantome btn-sm" data-solde-initial>${ech(t('sav.editInitial'))} · ${ech(euro(etat.profil.epargne_initiale || 0))}</button>
    </div>
    ${mouvementsMois.length ? `<ul class="liste">
      ${mouvementsMois.map((m) => `<li class="ligne-item">
        <span class="ligne-nom">${ech(m.libelle || (m.sens === 'retrait' ? t('sav.withdrawal') : t('sav.deposit')))}<span class="ligne-meta">${ech(dateFr(m.date))} · ${ech(m.sens === 'retrait' ? t('sav.withdrawal') : t('sav.deposit'))}</span></span>
        <span class="ligne-montant" style="color:${m.sens === 'retrait' ? 'var(--corail)' : 'var(--menthe)'}">${m.sens === 'retrait' ? '-' : '+'} ${ech(euro(m.montant))}</span>
        <span class="actions-ligne">
          <button class="icone-btn" data-modifier-mouvement="${ech(m.id)}" aria-label="${ech(t('common.edit'))}">✎</button>
          <button class="icone-btn" data-supprimer-mouvement="${ech(m.id)}" aria-label="${ech(t('common.delete'))}">🗑</button>
        </span></li>`).join('')}
    </ul>` : videHtml(t('sav.empty'), t('sav.emptyHelp'))}
  </div>`;
}
