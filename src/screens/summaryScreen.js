// End of shift: what happened, money, reputation, rank. Story ending on day 5.
import { rankFor, dayEnd } from '../core/career.js';
import { CASES } from '../surgery/cases.js';

export class SummaryScreen {
  constructor(game) { this.game = game; }
  mount(root) {
    const g = this.game, c = g.career, sh = g.shift;
    const end = sh.day === 5 && c.ending;
    const de = sh.ended ||= dayEnd(c, sh); g.save();
    root.innerHTML = `<div class="summary"><div class="card">
      <h2>${end ? (c.ending === 'saved' ? 'Sbitar 36 stays open' : 'Sbitar 36: six-month review') : `End of ${sh.title.split('·')[0].trim()}`}</h2>
      ${end ? `<p class="tag">${c.ending === 'saved' ? 'The ministry’s report recommends keeping Sbitar 36 open and funding new wiring. Clinique Atlas will have to find another plot of land.' : 'The hospital survives for now. Six months to prove the ministry wrong. The story continues in free play.'}</p>` : ''}
      <ul class="facts">${de.missed ? '<li><b>You never showed up for your shift.</b> Reputation −8.</li>' : ''}${sh.missions.map(m => `<li><b>${m.patient.name}</b>, ${CASES[m.caseId].name}: ${!m.result ? 'not treated' : m.result.win ? '★'.repeat(m.result.stars) + ' stable' : 'lost'}${m.result?.money ? ` · +${m.result.money} MAD` : ''}</li>`).join('')}
      ${sh.errands.map(e => `<li>${e.done ? '✓' : '✗'} ${e.title}</li>`).join('')}${sh.bought.length ? `<li>Bought: ${sh.bought.join(', ')}</li>` : ''}</ul>
      <div class="stats"><div><small>Savings</small><b>${c.money} MAD</b></div><div><small>Reputation</small><b>${c.rep}</b></div><div><small>Rank</small><b>${rankFor(c.rep)}</b></div></div>
      <div class="row"><button class="pri">Sleep · start day ${c.day + 1}</button></div></div></div>`;
    root.querySelector('button').onclick = () => { c.day++; g.save(); g.startDay(); };
  }
  update() {} render() {} destroy() {}
}
