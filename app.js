/*
 * Controle financeiro pessoal — PWA sem build e sem servidor.
 * Todos os dados ficam no localStorage do aparelho; nada é enviado a lugar nenhum.
 *
 * Modelo de dados (chave "cf_v1"):
 *   renda:   [{ de: 'AAAA-MM', valor }]            salário líquido, vale do mês "de" em diante
 *   fixas:   [{ id, nome, valor, de, ate|null }]   despesa recorrente mensal
 *   ajustes: [{ fid, mes, valor|null }]            exceção de uma fixa em um mês (null = pular)
 *   lanc:    [{ id, mes, nome, valor, grupo|null, pago? }] lançamento avulso; parcelas partilham "grupo"
 *   pagos:   ['fid|AAAA-MM', ...]                  fixas marcadas como pagas em cada mês
 */
(() => {
  'use strict';

  const CHAVE = 'cf_v1';
  const $ = (s) => document.querySelector(s);
  const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const NOMES_MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

  // ---------- Estado ----------
  let estado = carregar();
  let mesVisto = hoje();
  let precisaRecarregar = false; // true quando uma versão nova do app foi instalada
  const VERSAO_APP = '11'; // manter igual à VERSAO do sw.js

  function vazio() { return { renda: [], fixas: [], ajustes: [], lanc: [], pagos: [] }; }
  function carregar() {
    try { return Object.assign(vazio(), JSON.parse(localStorage.getItem(CHAVE)) || {}); }
    catch { return vazio(); }
  }
  function salvar() {
    try { localStorage.setItem(CHAVE, JSON.stringify(estado)); } catch { /* armazenamento cheio/bloqueado */ }
    render();
  }
  const novoId = () => Math.random().toString(36).slice(2, 10);

  // ---------- Meses ('AAAA-MM') ----------
  function hoje() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
  function somaMes(ym, n) {
    const [a, m] = ym.split('-').map(Number);
    const t = a * 12 + (m - 1) + n;
    return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
  }
  const rotuloMes = (ym) => `${NOMES_MES[+ym.slice(5) - 1]} ${ym.slice(0, 4)}`;
  const rotuloCurto = (ym) => `${NOMES_MES[+ym.slice(5) - 1].slice(0, 3)}/${ym.slice(2, 4)}`;

  // ---------- Cálculo ----------
  function rendaDo(ym) {
    const vig = estado.renda.filter((r) => r.de <= ym).sort((a, b) => (a.de < b.de ? 1 : -1))[0];
    return vig ? vig.valor : 0;
  }
  function fixasDo(ym) {
    return estado.fixas
      .filter((f) => f.de <= ym && (!f.ate || ym <= f.ate))
      .map((f) => {
        const aj = estado.ajustes.find((a) => a.fid === f.id && a.mes === ym);
        return {
          ...f,
          efetivo: aj ? (aj.valor === null ? 0 : aj.valor) : f.valor,
          ajustada: !!aj,
          pulada: !!aj && aj.valor === null,
          pago: estado.pagos.includes(`${f.id}|${ym}`),
        };
      });
  }
  const lancDo = (ym) => estado.lanc.filter((l) => l.mes === ym);
  function resumo(ym) {
    const fixas = fixasDo(ym), lanc = lancDo(ym);
    const tf = fixas.reduce((s, f) => s + f.efetivo, 0);
    const tl = lanc.reduce((s, l) => s + l.valor, 0);
    const renda = rendaDo(ym);
    // Quanto já foi pago (fixas marcadas + lançamentos marcados) e quanto falta
    const pago = fixas.filter((f) => f.pago).reduce((s, f) => s + f.efetivo, 0)
      + lanc.filter((l) => l.pago).reduce((s, l) => s + l.valor, 0);
    return { fixas, lanc, tf, tl, renda, gasto: tf + tl, saldo: renda - tf - tl, pago, falta: tf + tl - pago };
  }

  // Alterna "pago" de uma fixa (neste mês) ou de um lançamento; chave: 'f:ID' ou 'l:ID'
  function alternarPago(chave) {
    const [tipo, id] = chave.split(':');
    setTimeout(() => { // pequeno "pop" no círculo recém-marcado
      const el = document.querySelector(`[data-pagar="${chave}"][aria-pressed="true"]`);
      if (el) el.classList.add('pop');
    }, 0);
    if (tipo === 'l') {
      const l = estado.lanc.find((x) => x.id === id);
      if (l) l.pago = !l.pago;
    } else {
      const k = `${id}|${mesVisto}`;
      estado.pagos = estado.pagos.includes(k) ? estado.pagos.filter((x) => x !== k) : [...estado.pagos, k];
    }
    salvar();
  }

  // ---------- Render ----------
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const reduzMovimento = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Anima um valor em R$ do número anterior até o novo (primeira vez: parte de zero)
  function animarValor(el, para) {
    const de = el._v === undefined ? 0 : el._v;
    el._v = para;
    cancelAnimationFrame(el._raf);
    if (reduzMovimento || de === para) { el.textContent = brl.format(para); return; }
    const t0 = performance.now(), dur = 520;
    const passo = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      el.textContent = brl.format(de + (para - de) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) el._raf = requestAnimationFrame(passo);
    };
    el._raf = requestAnimationFrame(passo);
  }

  // animar: 'abre' (1ª vez), 'prox'/'ant' (troca de mês, com deslize) ou nada (marcar pago, editar)
  function render(animar) {
    const r = resumo(mesVisto);
    const main = $('#conteudo');
    main.classList.remove('anima', 'prox', 'ant');
    if (animar && !reduzMovimento) {
      void main.offsetWidth; // reinicia as animações CSS
      main.classList.add('anima');
      if (animar === 'prox' || animar === 'ant') main.classList.add(animar);
    }
    $('#mesAtual').textContent = rotuloMes(mesVisto);
    $('#hero').classList.toggle('neg', r.saldo < 0);
    animarValor($('#saldo'), r.saldo);
    animarValor($('#renda'), r.renda);
    animarValor($('#gasto'), r.gasto);
    const pct = r.renda > 0 ? Math.min(100, (r.gasto / r.renda) * 100) : (r.gasto > 0 ? 100 : 0);
    const b = $('#barraGasto');
    b.style.width = pct + '%';
    b.classList.toggle('alto', r.renda > 0 && r.gasto > r.renda);

    // Aviso de backup: só aparece se já existem dados e o último backup está velho
    const dias = diasSemBackup();
    const temDados = estado.fixas.length || estado.lanc.length;
    const av = $('#avisoBackup');
    av.hidden = !(temDados && (dias === null || dias >= DIAS_AVISO));
    av.textContent = dias === null ? 'Você ainda não salvou um backup. Toque aqui.' : `Último backup há ${dias} dias. Toque para salvar.`;

    $('#totalLanc').textContent = brl.format(r.tl);
    $('#totalFixas').textContent = brl.format(r.tf);

    animarValor($('#falta'), r.falta);
    $('#pagoTotal').textContent = r.pago > 0 ? `pago ${brl.format(r.pago)}` : '';

    // O círculo à esquerda marca como pago com 1 toque; o resto da linha abre a edição
    $('#listaLanc').innerHTML = r.lanc.map((l, i) => `
      <li class="${l.pago ? 'paga' : ''}" style="--i:${i}">
        <button class="check" data-pagar="l:${l.id}" aria-pressed="${!!l.pago}" aria-label="Marcar ${esc(l.nome)} como pago"></button>
        <button class="item" data-lanc="${l.id}">
          <span class="nome">${esc(l.nome)}</span><span class="val">${brl.format(l.valor)}</span>
        </button></li>`).join('');

    $('#listaFixas').innerHTML = r.fixas.map((f, i) => `
      <li class="${f.pago ? 'paga' : ''}" style="--i:${i + r.lanc.length}">
        <button class="check" data-pagar="f:${f.id}" aria-pressed="${f.pago}" aria-label="Marcar ${esc(f.nome)} como pago"></button>
        <button class="item ${f.pulada ? 'pulada' : ''}" data-fixa="${f.id}">
          <span class="nome">${esc(f.nome)}</span>
          <span class="val ${f.ajustada && !f.pulada ? 'ajustado' : ''}">${brl.format(f.efetivo)}</span>
        </button></li>`).join('');

    // visão dos 12 meses a partir do mês atual do calendário
    const ini = hoje();
    const linhas = Array.from({ length: 12 }, (_, i) => { const ym = somaMes(ini, i); return { ym, ...resumo(ym) }; });
    const maxGasto = Math.max(1, ...linhas.map((x) => Math.max(x.gasto, x.renda)));
    // Cada mês mostra o total de despesas e a sobra; o rodapé soma os 12 meses
    const totalGasto = linhas.reduce((s, x) => s + x.gasto, 0);
    const totalSobra = linhas.reduce((s, x) => s + x.saldo, 0);
    $('#listaMeses').innerHTML = linhas.map((x, i) => `
      <li style="--i:${i}"><button class="item ${x.ym === mesVisto ? 'ativo' : ''}" data-mes="${x.ym}">
        <span class="m">${rotuloCurto(x.ym).slice(0, 3)}</span>
        <span class="trilho"><i class="${x.gasto > x.renda ? 'alto' : ''}" style="width:${(x.gasto / maxGasto) * 100}%"></i></span>
        <span class="val">
          <span class="linha-val"><em>Despesas</em><span>${brl.format(x.gasto)}</span></span>
          <span class="linha-val sobra ${x.saldo < 0 ? 'neg' : ''}"><em>Sobra</em><span>${brl.format(x.saldo)}</span></span>
        </span>
      </button></li>`).join('') + `
      <li class="total" style="--i:12">
        <div><span class="rotulo">Despesas em 12 meses</span><b>${brl.format(totalGasto)}</b></div>
        <div><span class="rotulo">Sobra em 12 meses</span><b class="${totalSobra < 0 ? 'neg' : ''}">${brl.format(totalSobra)}</b></div>
      </li>`;
  }

  // ---------- Folha inferior (formulários) ----------
  let timerFechar = null;
  function abrirFolha(html) {
    clearTimeout(timerFechar); // reabrir durante o fechamento cancela o fechamento
    fechando = false;
    $('#folha').classList.remove('saindo');
    $('#fundo').classList.remove('saindo');
    $('#folha').innerHTML = html;
    $('#folha').hidden = false;
    $('#fundo').hidden = false;
  }
  let fechando = false;
  function fecharFolha() {
    if ($('#folha').hidden || fechando) return;
    const fim = () => {
      fechando = false;
      $('#folha').hidden = true;
      $('#fundo').hidden = true;
      $('#folha').innerHTML = '';
      $('#folha').classList.remove('saindo');
      $('#fundo').classList.remove('saindo');
      if (precisaRecarregar) location.reload(); // atualização chegou com a folha aberta
    };
    if (reduzMovimento) return fim();
    fechando = true;
    $('#folha').classList.add('saindo');
    $('#fundo').classList.add('saindo');
    timerFechar = setTimeout(fim, 210);
  }
  $('#fundo').addEventListener('click', fecharFolha);

  // Aceita "1.234,56", "1234,56" ou "1234.56"
  function lerNumero(txt) {
    let t = String(txt).replace(/[^\d,.-]/g, '');
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    const n = parseFloat(t);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
  }

  // Lista de meses (12 atrás até 24 à frente): evita o input type=month, que no iOS corta o texto
  function seletorMes(id, selecionado) {
    const ini = somaMes(hoje(), -12);
    const ops = Array.from({ length: 37 }, (_, i) => somaMes(ini, i));
    if (!ops.includes(selecionado)) ops.push(selecionado);
    return `<select id="${id}">${ops.sort().map((ym) =>
      `<option value="${ym}" ${ym === selecionado ? 'selected' : ''}>${rotuloMes(ym)}</option>`).join('')}</select>`;
  }

  function folhaNovo() {
    abrirFolha(`
      <div class="abas"><button class="on" data-aba="lanc">Lançamento</button><button data-aba="fixa">Fixa mensal</button></div>
      <label class="campo"><span>Valor</span><input id="fValor" inputmode="decimal" placeholder="0,00" autofocus></label>
      <label class="campo"><span>Descrição</span><input id="fNome" placeholder="Ex.: Farmácia" autocomplete="off"></label>
      <div class="linha">
        <label class="campo"><span id="rotMes">Mês</span>${seletorMes('fMes', mesVisto)}</label>
        <label class="campo" id="campoParc"><span>Parcelas</span><input id="fParc" inputmode="numeric" value="1"></label>
      </div>
      <button class="btn" id="salvarNovo">Salvar</button>`);
    let aba = 'lanc';
    document.querySelectorAll('[data-aba]').forEach((b) => b.addEventListener('click', () => {
      aba = b.dataset.aba;
      document.querySelectorAll('[data-aba]').forEach((x) => x.classList.toggle('on', x === b));
      $('#campoParc').hidden = aba === 'fixa';
      $('#rotMes').textContent = aba === 'fixa' ? 'A partir de' : 'Mês';
    }));
    $('#salvarNovo').addEventListener('click', () => {
      const valor = lerNumero($('#fValor').value);
      const nome = $('#fNome').value.trim();
      const mes = $('#fMes').value || mesVisto;
      if (!(valor > 0) || !nome) { $('#fValor').focus(); return; }
      if (aba === 'fixa') {
        estado.fixas.push({ id: novoId(), nome, valor, de: mes, ate: null });
      } else {
        const n = Math.min(60, Math.max(1, parseInt($('#fParc').value, 10) || 1));
        const grupo = n > 1 ? novoId() : null;
        // Valor informado é o da parcela (como aparece na fatura do cartão)
        for (let i = 0; i < n; i++) {
          estado.lanc.push({ id: novoId(), mes: somaMes(mes, i), nome: n > 1 ? `${nome} ${i + 1}/${n}` : nome, valor, grupo });
        }
      }
      fecharFolha();
      salvar();
    });
  }

  function folhaLanc(id) {
    const l = estado.lanc.find((x) => x.id === id);
    if (!l) return;
    const parcelado = !!l.grupo && estado.lanc.filter((x) => x.grupo === l.grupo).length > 1;
    abrirFolha(`
      <label class="campo"><span>Descrição</span><input id="eNome" value="${esc(l.nome)}"></label>
      <label class="campo"><span>Valor</span><input id="eValor" inputmode="decimal" value="${String(l.valor).replace('.', ',')}"></label>
      <button class="btn" id="eSalvar">Salvar</button>
      <button class="btn perigo" id="eExcluir">Excluir${parcelado ? ' esta parcela' : ''}</button>
      ${parcelado ? '<button class="btn perigo" id="eExcluirTodas">Excluir todas as parcelas</button>' : ''}`);
    $('#eSalvar').addEventListener('click', () => {
      const v = lerNumero($('#eValor').value);
      if (!(v > 0)) return;
      l.valor = v; l.nome = $('#eNome').value.trim() || l.nome;
      fecharFolha(); salvar();
    });
    $('#eExcluir').addEventListener('click', () => { estado.lanc = estado.lanc.filter((x) => x.id !== id); fecharFolha(); salvar(); });
    if (parcelado) $('#eExcluirTodas').addEventListener('click', () => { estado.lanc = estado.lanc.filter((x) => x.grupo !== l.grupo); fecharFolha(); salvar(); });
  }

  function folhaFixa(id) {
    const f = estado.fixas.find((x) => x.id === id);
    if (!f) return;
    const atual = fixasDo(mesVisto).find((x) => x.id === id);
    abrirFolha(`
      <h3>${esc(f.nome)} <small style="color:var(--suave);font-weight:500">· ${rotuloMes(mesVisto)}</small></h3>
      <label class="campo"><span>Novo valor</span><input id="xValor" inputmode="decimal" value="${String(atual.efetivo || f.valor).replace('.', ',')}"></label>
      <button class="btn" id="xSoMes">Só neste mês</button>
      <button class="btn sec" id="xDaqui">Deste mês em diante</button>
      <button class="btn sec" id="xPular">${atual.pulada ? 'Voltar a cobrar neste mês' : 'Pular este mês'}</button>
      <button class="btn perigo" id="xExcluir">Encerrar a fixa a partir deste mês</button>`);
    const ajuste = (valor) => {
      estado.ajustes = estado.ajustes.filter((a) => !(a.fid === id && a.mes === mesVisto));
      if (valor !== undefined) estado.ajustes.push({ fid: id, mes: mesVisto, valor });
    };
    $('#xSoMes').addEventListener('click', () => {
      const v = lerNumero($('#xValor').value); if (!(v >= 0)) return;
      ajuste(v === f.valor ? undefined : v); fecharFolha(); salvar();
    });
    $('#xDaqui').addEventListener('click', () => {
      const v = lerNumero($('#xValor').value); if (!(v >= 0)) return;
      if (f.de >= mesVisto) { f.valor = v; } else {
        // encerra a versão antiga no mês anterior e abre uma nova daqui em diante
        const nova = { id: novoId(), nome: f.nome, valor: v, de: mesVisto, ate: f.ate };
        f.ate = somaMes(mesVisto, -1);
        estado.fixas.push(nova);
      }
      ajuste(undefined); fecharFolha(); salvar();
    });
    $('#xPular').addEventListener('click', () => { ajuste(atual.pulada ? undefined : null); fecharFolha(); salvar(); });
    $('#xExcluir').addEventListener('click', () => {
      if (f.de >= mesVisto) estado.fixas = estado.fixas.filter((x) => x.id !== id);
      else f.ate = somaMes(mesVisto, -1);
      fecharFolha(); salvar();
    });
  }

  function folhaMenu() {
    abrirFolha(`
      <h3>Menu</h3>
      <button class="btn sec" id="mSalario">Salário líquido</button>
      <button class="btn sec" id="mNubank">Colar despesas do Nubank</button>
      <button class="btn sec" id="mExportar">Salvar backup (WhatsApp / Arquivos)</button>
      <button class="btn sec" id="mImportar">Restaurar backup</button>
      <input type="file" id="arquivo" accept="application/json,.json" hidden>
      <p class="dica">Os dados ficam só neste aparelho. Salve um backup de vez em quando. Versão ${VERSAO_APP}.</p>`);
    $('#mSalario').addEventListener('click', folhaSalario);
    $('#mNubank').addEventListener('click', folhaNubank);
    $('#mExportar').addEventListener('click', exportar);
    $('#mImportar').addEventListener('click', () => $('#arquivo').click());
    $('#arquivo').addEventListener('change', importar);
  }

  function folhaSalario() {
    abrirFolha(`
      <h3>Salário líquido</h3>
      <p class="dica">Vale de um mês em diante, até você alterar de novo. Valor atual em ${rotuloMes(mesVisto)}: ${brl.format(rendaDo(mesVisto))}.</p>
      <div class="linha">
        <label class="campo"><span>Valor</span><input id="sValor" inputmode="decimal" value="${String(rendaDo(mesVisto) || '').replace('.', ',')}"></label>
        <label class="campo"><span>A partir de</span>${seletorMes('sMes', mesVisto)}</label>
      </div>
      <button class="btn" id="sSalvar">Salvar</button>`);
    $('#sSalvar').addEventListener('click', () => {
      const v = lerNumero($('#sValor').value), de = $('#sMes').value || mesVisto;
      if (!(v >= 0)) return;
      estado.renda = estado.renda.filter((r) => r.de !== de);
      estado.renda.push({ de, valor: v });
      fecharFolha(); salvar();
    });
  }

  // Cola de texto (ex.: lista lida de um print da fatura): uma despesa por linha, valor no fim
  function interpretarLinhas(texto) {
    return texto.split('\n').map((ln) => {
      const m = ln.replace(/R\$\s*/gi, '').match(/(.*?)[\s;:-]*(-?\d{1,3}(?:\.\d{3})*,\d{2}|-?\d+[.,]\d{2}|\d+)\s*$/);
      if (!m) return null;
      const valor = Math.abs(lerNumero(m[2]));
      const nome = m[1].replace(/^\d{1,2}\s*(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\w*\s*/i, '').trim();
      return valor > 0 && nome ? { nome, valor } : null;
    }).filter(Boolean);
  }
  function folhaNubank() {
    abrirFolha(`
      <h3>Despesas do Nubank</h3>
      <p class="dica">Uma por linha, com o valor no fim. Ex.: <b>Mercado Livre 155,49</b>. Entram em ${rotuloMes(mesVisto)}.</p>
      <label class="campo"><textarea id="nTexto" placeholder="Shopee 343,60&#10;Farmácia 134,39"></textarea></label>
      <div class="aviso" id="nPrev">0 despesas reconhecidas</div>
      <button class="btn" id="nSalvar">Adicionar</button>`);
    $('#nTexto').addEventListener('input', () => {
      const itens = interpretarLinhas($('#nTexto').value);
      $('#nPrev').textContent = `${itens.length} despesa(s) · ${brl.format(itens.reduce((s, i) => s + i.valor, 0))}`;
    });
    $('#nSalvar').addEventListener('click', () => {
      const itens = interpretarLinhas($('#nTexto').value);
      if (!itens.length) return;
      itens.forEach((i) => estado.lanc.push({ id: novoId(), mes: mesVisto, nome: i.nome, valor: i.valor, grupo: null }));
      fecharFolha(); salvar();
    });
  }

  // ---------- Backup ----------
  const CHAVE_BACKUP = 'cf_ultimo_backup';
  const DIAS_AVISO = 15;

  function marcarBackup() {
    try { localStorage.setItem(CHAVE_BACKUP, String(Date.now())); } catch { /* ignora */ }
    render();
  }
  // Dias desde o último backup (null = nunca fez)
  function diasSemBackup() {
    try {
      const t = Number(localStorage.getItem(CHAVE_BACKUP));
      return t ? Math.floor((Date.now() - t) / 86400000) : null;
    } catch { return null; }
  }

  // Abre o menu de compartilhar do iOS (WhatsApp, Arquivos, iCloud...); sem suporte, baixa o arquivo
  async function exportar() {
    const nome = `financas-backup-${hoje()}.json`;
    const arquivo = new File([JSON.stringify(estado, null, 2)], nome, { type: 'application/json' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [arquivo] })) {
        await navigator.share({ files: [arquivo], title: 'Backup Finanças' });
        marcarBackup();
        return;
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return; // usuário fechou o menu sem enviar
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(arquivo);
    a.download = nome;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    marcarBackup();
  }
  function importar(ev) {
    const arq = ev.target.files[0];
    if (!arq) return;
    const leitor = new FileReader();
    leitor.onload = () => {
      try {
        const d = JSON.parse(leitor.result);
        if (!d || !Array.isArray(d.fixas) || !Array.isArray(d.renda)) throw new Error('formato');
        estado = Object.assign(vazio(), d);
        fecharFolha(); salvar();
      } catch { abrirFolha('<h3>Arquivo inválido</h3><p class="dica">Use um backup exportado por este app.</p><button class="btn" id="ok">Ok</button>'); $('#ok').addEventListener('click', fecharFolha); }
    };
    leitor.readAsText(arq);
  }

  // ---------- Eventos ----------
  // Troca de mês com deslize na direção certa
  function irParaMes(ym) {
    if (ym === mesVisto) return;
    const dir = ym > mesVisto ? 'prox' : 'ant';
    mesVisto = ym;
    render(dir);
  }
  $('#mesAnterior').addEventListener('click', () => irParaMes(somaMes(mesVisto, -1)));
  $('#mesProximo').addEventListener('click', () => irParaMes(somaMes(mesVisto, 1)));
  $('#mesAtual').addEventListener('click', () => irParaMes(hoje()));

  // Deslizar o dedo na horizontal troca de mês (ignora rolagem vertical e folhas abertas)
  let toque = null;
  document.addEventListener('touchstart', (e) => {
    toque = $('#folha').hidden && e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
  }, { passive: true });
  document.addEventListener('touchend', (e) => {
    if (!toque) return;
    const dx = e.changedTouches[0].clientX - toque.x, dy = e.changedTouches[0].clientY - toque.y;
    toque = null;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.8) irParaMes(somaMes(mesVisto, dx < 0 ? 1 : -1));
  }, { passive: true });
  $('#novo').addEventListener('click', folhaNovo);
  $('#avisoBackup').addEventListener('click', exportar);
  $('#abrirMenu').addEventListener('click', folhaMenu);
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-pagar],[data-lanc],[data-fixa],[data-mes]');
    if (!t) return;
    if (t.dataset.pagar) alternarPago(t.dataset.pagar);
    else if (t.dataset.lanc) folhaLanc(t.dataset.lanc);
    else if (t.dataset.fixa) folhaFixa(t.dataset.fixa);
    else { irParaMes(t.dataset.mes); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  });

  render('abre');

  // Atualização automática: confere versão nova ao abrir/voltar ao app e recarrega quando ela assume
  if ('serviceWorker' in navigator) {
    const tinhaControle = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
      const conferir = () => reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => { if (!document.hidden) conferir(); });
      conferir();
    }).catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!tinhaControle) return; // primeira instalação: nada a recarregar
      precisaRecarregar = true;
      if ($('#folha').hidden) location.reload(); // com folha aberta, espera fechar para não perder o que está digitando
    });
  }
})();
