# Controle Financeiro (PWA pessoal)

App web instalável no iPhone para controlar despesas mensais 12 meses à frente: salário líquido fixo − despesas = sobra do mês.

## Estado (04/12/2026)
- Implementado: PWA em JS puro, sem build (`index.html`, `app.js`, `estilo.css`, `sw.js`, `manifest.webmanifest`, ícones).
- Dados 100% locais (localStorage). Backup via exportar/importar JSON no menu.
- `dados_privados/seed.json` (ignorado no git) é a carga inicial gerada do Excel `Desktop/Controle Financeiro.xlsx` (senha não é gravada em lugar nenhum). Importar pelo menu → Importar backup.
- Modelo: renda (vigência por mês), fixas (recorrentes, com ajuste/pulo por mês), lançamentos (avulsos e parcelados).
- Nubank: sem extrato; colar lista "descrição valor" (uma por linha) no menu, ou enviar print ao Claude para transcrever.

## Pendente
- Publicar no GitHub Pages (repo próprio; app não contém dados pessoais).
- Validar visualmente no iPhone.
- Parcelas do cartão da planilha (Top Jeans, Texas Bill, Netshoes, Árvore de Natal) não entraram no seed: numeração ambígua.
