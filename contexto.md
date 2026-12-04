# Controle Financeiro (PWA pessoal)

App web instalável no iPhone para controlar despesas mensais 12 meses à frente: salário líquido fixo − despesas = sobra do mês.

## Estado (04/12/2026)
- Implementado: PWA em JS puro, sem build (`index.html`, `app.js`, `estilo.css`, `sw.js`, `manifest.webmanifest`, ícones).
- Dados 100% locais (localStorage). Backup via exportar/importar JSON no menu.
- `dados_privados/seed.json` (ignorado no git) é a carga inicial gerada do Excel `Desktop/Controle Financeiro.xlsx` (senha não é gravada em lugar nenhum). Importar pelo menu → Importar backup.
- Modelo: renda (vigência por mês), fixas (recorrentes, com ajuste/pulo por mês), lançamentos (avulsos e parcelados).
- Nubank: sem extrato; colar lista "descrição valor" (uma por linha) no menu, ou enviar print ao Claude para transcrever.

## Atualizações (04/12/2026)
- Publicado em https://douglassistemas2010.github.io/financas/ (repo público `douglassistemas2010/financas`, conta pessoal; nunca GHE). Dados nunca vão ao repo.
- Marcar como pago (círculo por item; `pagos` por mês nas fixas), "Falta pagar" no card.
- Backup: compartilhar (WhatsApp/Arquivos) + aviso após 15 dias. Salvamento automático em arquivo do iOS não é possível; opção pendente de decisão: sync automático para repo privado de dados via token.
- Visual v8: Instrument Serif + Plus Jakarta Sans, card esmeralda, dock "Novo lançamento", animações (respeitam reduced-motion), deslizar troca de mês, sem rolagem horizontal.
- Atualização: ao abrir o app ele confere versão nova e recarrega sozinho. Ao publicar, mudar `VERSAO` no sw.js e `VERSAO_APP` no app.js.

## Pendente
- Publicar no GitHub Pages (repo próprio; app não contém dados pessoais).
- Validar visualmente no iPhone.
- Parcelas do cartão da planilha (Top Jeans, Texas Bill, Netshoes, Árvore de Natal) não entraram no seed: numeração ambígua.
