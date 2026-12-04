import { html, mount, money, omr, parseMoney, icon, openModal } from './lib.js';

// components/pos/payment-dialog.tsx: Cash (quick amounts + change), Card, Transfer, Split cash/card.
export function openPayDialog(total, title, submit) {
  let method = 'cash';
  const m = openModal(html`<div id="pd"></div>`, { size: 'sm', label: 'Pay now' });
  const box = m.el.querySelector('#pd');
  const ups = [...new Set([Math.ceil(total / 1000) * 1000, Math.ceil(total / 5000) * 5000, Math.ceil(total / 10000) * 10000, Math.ceil(total / 20000) * 20000])].filter((v) => v >= total).slice(0, 4);
  const draw = () => {
    mount(box, html`
      <div class="modal-head"><div><h3>${title}</h3><p class="pay-total">${omr(total)}</p></div><button class="icon-btn" data-close aria-label="Close">${icon('x', 18)}</button></div>
      <div class="pay-methods">
        ${[['cash', 'Cash', 'cash'], ['card', 'Card', 'card'], ['transfer', 'Transfer', 'transfer'], ['split', 'Split', 'split']].map(([k, l, ic]) => html`
          <button type="button" class="pm pm-${k} ${method === k ? 'on' : ''}" data-m="${k}">${icon(ic, 20)}<span>${l}</span></button>`)}
      </div>
      ${method === 'cash' ? html`
        <label class="field-label" for="rec">Amount Received</label>
        <input id="rec" class="input big-num" inputmode="decimal" placeholder="${money(total)}" autocomplete="off">
        <div class="quick-amts">${ups.map((v) => html`<button type="button" class="btn btn-outline sm" data-amt="${v}">${omr(v)}</button>`)}</div>
        <div class="change-box" id="chg" hidden></div>`
      : method === 'split' ? html`
        <div class="quick-amts">${[0.5, 0.6, 0.7].map((r) => html`<button type="button" class="btn btn-amber sm" data-split="${r}">${Math.round(r * 100)}/${Math.round((1 - r) * 100)}</button>`)}</div>
        <div class="split-box green"><label class="field-label" for="sc">${icon('cash', 16)} Cash Amount</label><input id="sc" class="input big-num" inputmode="decimal" placeholder="0.000"></div>
        <div class="split-box blue"><label class="field-label" for="sk">${icon('card', 16)} Card Amount</label><input id="sk" class="input big-num" inputmode="decimal" placeholder="0.000"></div>
        <div class="split-check" id="schk"></div>`
      : html`
        <label class="field-label" for="ref">Reference # (optional)</label>
        <input id="ref" class="input" placeholder="${method === 'transfer' ? 'Transfer reference' : 'Transaction reference'}" autocomplete="off">`}
      <p class="form-error" id="perr" role="alert"></p>
      <div class="modal-actions"><button class="btn btn-outline" data-close>Cancel</button><button class="btn btn-green" id="confirm">${icon('check', 18)} Confirm</button></div>`);
    wire();
  };
  const wire = () => {
    const conf = box.querySelector('#confirm');
    if (method === 'cash') {
      const rec = box.querySelector('#rec'), chg = box.querySelector('#chg');
      const upd = () => {
        const v = parseMoney(rec.value);
        conf.disabled = !(v >= total);
        chg.hidden = !(v >= total);
        if (v >= total) mount(chg, html`<p>Change</p><b>${omr(v - total)}</b>`);
      };
      rec.addEventListener('input', upd);
      box.querySelectorAll('[data-amt]').forEach((b) => b.addEventListener('click', () => { rec.value = money(+b.dataset.amt).replace(/,/g, ''); upd(); }));
      rec.focus(); upd();
    } else if (method === 'split') {
      const sc = box.querySelector('#sc'), sk = box.querySelector('#sk'), chk = box.querySelector('#schk');
      const upd = () => {
        const a = parseMoney(sc.value) || 0, b = parseMoney(sk.value) || 0;
        const ok = a > 0 && b > 0 && Math.abs(a + b - total) <= 1;
        chk.className = 'split-check ' + (ok ? 'ok' : 'bad');
        chk.textContent = `Total: ${omr(a + b)}${ok ? '' : ` (must equal ${omr(total)})`}`;
        conf.disabled = !ok;
      };
      sc.addEventListener('input', () => { const a = parseMoney(sc.value); if (a > 0 && a < total) sk.value = money(total - a).replace(/,/g, ''); upd(); });
      sk.addEventListener('input', () => { const b = parseMoney(sk.value); if (b > 0 && b < total) sc.value = money(total - b).replace(/,/g, ''); upd(); });
      box.querySelectorAll('[data-split]').forEach((x) => x.addEventListener('click', () => {
        const a = Math.round(total * +x.dataset.split);
        sc.value = money(a).replace(/,/g, ''); sk.value = money(total - a).replace(/,/g, ''); upd();
      }));
      sc.focus(); upd();
    } else { conf.disabled = false; box.querySelector('#ref').focus(); }
    conf.addEventListener('click', async () => {
      let pay = { method };
      if (method === 'cash') pay.received = parseMoney(box.querySelector('#rec').value);
      else if (method === 'split') pay = { method, cash: parseMoney(box.querySelector('#sc').value), card: parseMoney(box.querySelector('#sk').value) };
      else pay.reference = box.querySelector('#ref').value;
      conf.disabled = true;
      if (await submit(pay)) m.close(); else conf.disabled = false;
    });
  };
  box.addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (b) { method = b.dataset.m; draw(); } });
  draw();
}

