/* Écran Tableau de bord. */
import { ech } from '../../ui.js';
import { t } from '../../i18n.js';
import {
  synthese, moisPrecedent, repartition, libelleMoisCourt, euro, pourcent, euroArrondi,
  cumulParJour, joursDuMois, libelleMois, mensualitesRestantes, somme
} from '../../helpers.js';
import { courbeComparaison, donut, barres } from '../../charts.js';
import { etat } from '../etat.js';
import { titrePage, selecteurMois, videHtml } from '../gabarits.js';

/* ---------------------- Tableau de bord ---------------------- */

export function vueTableau() {
  const s = synthese({ charges: etat.charges, revenus: etat.revenus, depenses: etat.depenses, cle: etat.mois });
  const moisM1 = moisPrecedent(etat.mois);
  const sM1 = synthese({ charges: etat.charges, revenus: etat.revenus, depenses: etat.depenses, cle: moisM1 });

  const base = Math.max(s.totalRevenus, s.totalCharges + s.totalDepenses, 1);
  const pcCharges = (s.totalCharges / base) * 100;
  const pcDepenses = (s.totalDepenses / base) * 100;
  const pcReste = Math.max(0, 100 - pcCharges - pcDepenses);
  const evolution = sM1.totalDepenses > 0 ? ((s.totalDepenses - sM1.totalDepenses) / sM1.totalDepenses) * 100 : null;

  const parts = repartition([...s.chargesMois, ...s.depensesMois]);
  const historique = [];
  for (let i = 5; i >= 0; i--) {
    const cle = moisPrecedent(etat.mois, i);
    historique.push({
      libelle: libelleMoisCourt(cle),
      valeur: synthese({ charges: etat.charges, revenus: etat.revenus, depenses: etat.depenses, cle }).totalDepenses,
      actif: i === 0
    });
  }

  return `
  ${titrePage(etat.profil.prenom ? t('dash.hello', { n: etat.profil.prenom }) : t('dash.yourMonth'), t('dash.subtitle'), selecteurMois())}
  ${alertes(s, sM1)}

  <div class="carte" style="margin-bottom:16px">
    <div class="regle-entete">
      <div>
        <p class="label">${ech(t('dash.realRest'))}</p>
        <div class="regle-total" style="color:${s.resteReel >= 0 ? 'var(--menthe)' : 'var(--corail)'}">${ech(euro(s.resteReel))}</div>
      </div>
      ${evolution === null ? '' : `<span class="evolution ${evolution > 3 ? 'hausse' : evolution < -3 ? 'baisse' : 'neutre'}">${evolution > 0 ? '▲' : '▼'} ${ech(t('dash.evolution', { p: pourcent(Math.abs(evolution)), m: libelleMoisCourt(moisM1) }))}</span>`}
    </div>
    <div class="barre">
      <div class="barre-seg seg-charges" style="width:${pcCharges.toFixed(1)}%"></div>
      <div class="barre-seg seg-depenses" style="width:${pcDepenses.toFixed(1)}%"></div>
      <div class="barre-seg seg-reste" style="width:${pcReste.toFixed(1)}%"></div>
      ${s.moisEnCours ? `<div class="barre-curseur" style="left:${((s.jour / s.nbJours) * 100).toFixed(1)}%" data-jour="${ech(t('dash.dayMarker', { d: s.jour }))}"></div>` : ''}
    </div>
    <div class="legende">
      <span><i class="pastille" style="background:var(--encre)"></i> ${ech(t('dash.fixed'))} ${ech(euroArrondi(s.totalCharges))}</span>
      <span><i class="pastille" style="background:#6f86b8"></i> ${ech(t('dash.spent'))} ${ech(euroArrondi(s.totalDepenses))}</span>
      <span><i class="pastille" style="background:var(--menthe-fond);border:1px solid var(--ligne)"></i> ${ech(t('dash.left'))} ${ech(euroArrondi(Math.max(0, s.resteReel)))}</span>
    </div>
  </div>

  <div class="grille grille-4" style="margin-bottom:16px">
    <div class="kpi"><p class="label">${ech(t('dash.income'))}</p><div class="kpi-valeur">${ech(euro(s.totalRevenus))}</div><p class="kpi-detail">${ech(t('common.lines', { n: s.revenusMois.length }))}</p></div>
    <div class="kpi"><p class="label">${ech(t('dash.fixed'))}</p><div class="kpi-valeur">${ech(euro(s.totalCharges))}</div><p class="kpi-detail">${ech(t('dash.ofWhichCredits', { m: euroArrondi(s.totalCredits) }))}</p></div>
    <div class="kpi"><p class="label">${ech(t('dash.dailyExpenses'))}</p><div class="kpi-valeur">${ech(euro(s.totalDepenses))}</div><p class="kpi-detail">${ech(t('dash.entries', { n: s.depensesMois.length }))}</p></div>
    <div class="kpi ${s.resteAVivre >= 0 ? 'kpi-vert' : 'kpi-rouge'}"><p class="label">${ech(t('dash.disposable'))}</p><div class="kpi-valeur">${ech(euro(s.resteAVivre))}</div><p class="kpi-detail">${ech(t('dash.beforeExpenses'))}</p></div>
  </div>

  ${s.moisEnCours ? `
  <div class="grille grille-2" style="margin-bottom:16px">
    <div class="carte">
      <p class="label">${ech(t('dash.dailyBudget'))}</p>
      <div class="kpi-valeur" style="color:${s.budgetJournalier >= 0 ? 'var(--encre)' : 'var(--corail)'}">${ech(euro(s.budgetJournalier))}</div>
      <p class="kpi-detail">${ech(t('dash.daysLeft', { n: s.nbJours - s.jour + 1 }))}</p>
    </div>
    <div class="carte">
      <p class="label">${ech(t('dash.projection'))}</p>
      <div class="kpi-valeur" style="color:${s.projection <= s.resteAVivre ? 'var(--menthe)' : 'var(--corail)'}">${ech(euro(s.projection))}</div>
      <p class="kpi-detail">${ech(t('dash.pace', { m: euro(s.rythme) }))}</p>
    </div>
  </div>` : ''}

  <div class="carte" style="margin-bottom:16px">
    <div class="carte-titre"><h3>${ech(t('dash.cumulative', { a: libelleMoisCourt(etat.mois), b: libelleMoisCourt(moisM1) }))}</h3></div>
    ${courbeComparaison(
      cumulParJour(etat.depenses, etat.mois).slice(0, s.moisEnCours ? s.jour : joursDuMois(etat.mois)),
      cumulParJour(etat.depenses, moisM1),
      { labelActuel: libelleMois(etat.mois), labelPrecedent: libelleMois(moisM1) }
    )}
  </div>

  <div class="grille grille-2" style="margin-bottom:16px">
    <div class="carte">
      <div class="carte-titre"><h3>${ech(t('dash.whereMoney'))}</h3></div>
      ${parts.length ? donut(parts, parts.reduce((acc, p) => acc + p.montant, 0)) : videHtml(t('dash.nothingToSplit'), t('dash.nothingToSplitHelp'))}
    </div>
    <div class="carte">
      <div class="carte-titre"><h3>${ech(t('dash.nextDebits'))}</h3></div>
      ${prochainsPrelevements(s)}
    </div>
  </div>

  <div class="carte">
    <div class="carte-titre"><h3>${ech(t('dash.last6'))}</h3></div>
    ${barres(historique, { description: t('dash.last6') })}
  </div>`;
}

function alertes(s, sM1) {
  const blocs = [];

  if (s.resteReel < 0) {
    blocs.push(`<div class="alerte alerte-danger">${ech(t('alert.over', { m: euro(Math.abs(s.resteReel)) }))}</div>`);
  } else if (s.moisEnCours && s.projection > s.resteAVivre && s.resteAVivre > 0) {
    blocs.push(`<div class="alerte alerte-attention">${ech(t('alert.pace', { m: euro(s.projection - s.resteAVivre), d: euro(s.budgetJournalier) }))}</div>`);
  } else if (s.moisEnCours && sM1.totalDepenses > 0 && s.totalDepenses < sM1.totalDepenses * 0.85) {
    blocs.push(`<div class="alerte alerte-ok">${ech(t('alert.better'))}</div>`);
  }

  if (s.tauxEndettement > 35) {
    blocs.push(`<div class="alerte alerte-attention">${ech(t('alert.debt', { p: pourcent(s.tauxEndettement) }))}</div>`);
  }

  const bientot = s.chargesMois.filter((c) => {
    const n = mensualitesRestantes(etat.mois, c.date_fin);
    return n !== null && n <= 3;
  });
  if (bientot.length) {
    blocs.push(`<div class="alerte alerte-info">${ech(t('alert.ending', { n: bientot.length, l: bientot.map((c) => c.libelle).join(', '), m: euro(somme(bientot)) }))}</div>`);
  }

  return blocs.join('');
}

function prochainsPrelevements(s) {
  const jourActuel = s.moisEnCours ? s.jour : 1;
  const liste = s.chargesMois
    .filter((c) => c.jour_prelevement && c.jour_prelevement >= jourActuel)
    .sort((a, b) => a.jour_prelevement - b.jour_prelevement)
    .slice(0, 6);

  if (!liste.length) return videHtml(t('dash.noDebits'), t('dash.noDebitsHelp'));

  return `<ul class="liste">
    ${liste.map((c) => `<li class="ligne-item">
      <span class="ligne-nom">${ech(c.libelle)}<span class="ligne-meta">${ech(t('dash.onDay', { d: c.jour_prelevement, m: libelleMoisCourt(etat.mois) }))}</span></span>
      <span class="ligne-montant">${ech(euro(c.montant))}</span></li>`).join('')}
  </ul>
  <p class="aide" style="margin-top:14px">${ech(t('dash.totalUpcoming', { m: euro(somme(liste)) }))}</p>`;
}
