# Site da Olonan Barbearia (com agendamento)

## Arquivos (todos soltos, sem pastas)

- `index.html`, `style.css`, `app.js`, `logo.png`: o site.
- `worker.js`: o servidor que guarda os agendamentos no banco D1.
- `wrangler.jsonc`: configuração do Worker da Cloudflare (nome, banco).
- `.assetsignore`: lista de arquivos que não ficam públicos (worker.js, wrangler.jsonc etc.).
- `schema.sql`: cria a tabela do banco.

## Personalizar

Tudo fica no bloco `CONFIG` no topo de `app.js`: WhatsApp, horário de cada dia
(`expediente`), serviços, preços e duração. Se mudar serviços, duração ou horários,
mude também as constantes no começo de `worker.js`.

## Endereço (opcional)

No topo de `app.js`, preencha `endereco: ""` (ex.: `"Rua X, 123 - Bairro, Cidade"`).
Com isso aparece a seção "Onde estamos" com botão para abrir no mapa.

## Perguntas frequentes

Os textos estão na função `montarExtras()` em `app.js`. Revise com a barbearia
(principalmente remarcação e cancelamento) e ajuste ao que ela realmente pratica.

## Painel da dona (cancelar agendamentos)

Endereço: `seusite/admin.html` (não aparece no site nem no Google). Ele mostra a agenda
e permite cancelar um horário, que volta a ficar livre para novos clientes.

Duas telas: **Por dia** (agenda visual com os horários ocupados em blocos, tira de 14 dias
com a quantidade de agendamentos, toque no bloco para ver detalhes e cancelar) e **Lista**
(todos os agendamentos futuros). Se mudar o horário de funcionamento no `app.js`, mude também
o `EXPEDIENTE` no começo do `admin.js`.

Para ativar, defina a senha na Cloudflare (a senha NÃO fica no código nem no GitHub):
1. Workers & Pages > olonan-barber > Settings > Variables and Secrets > Add.
2. Tipo: **Secret** (não use "Text"). Nome: `ADMIN_SENHA`. Valor: uma senha longa.
3. Salve/Deploy. Pronto: entre em `/admin.html` com essa senha.

Para trocar a senha, repita o passo 2 com o novo valor.

## Ver no computador (modo demonstração)

Abra `index.html` no navegador. Os agendamentos ficam salvos só nesse navegador.

## Publicar (Cloudflare Worker + GitHub)

1. **Banco:** na Cloudflare, D1 > olonan_baber > Console. Execute o conteúdo de `schema.sql`
   (uma instrução por vez). Digite `/tables` para conferir.
2. **Database ID:** na página do banco (aba Overview) copie o "Database ID".
3. **GitHub:** no repositório, Add file > Upload files. Envie `worker.js`, `wrangler.jsonc`
   e `.assetsignore` (e `app.js` se mudou). Faça Commit.
4. **wrangler.jsonc:** no GitHub, abra o arquivo, clique no lápis, troque
   `COLE_AQUI_O_DATABASE_ID` pelo ID copiado e faça Commit.
5. A Cloudflare publica sozinha a cada commit. Acompanhe em Workers & Pages > olonan-barber > Deployments.
6. Abra o endereço `.workers.dev`, faça um agendamento de teste e confira no console do D1:

       SELECT data, hora, nome, telefone, servico FROM agendamentos
       WHERE data >= date('now') ORDER BY data, hora;

7. Domínio próprio: no Worker, Settings > Domains & Routes > Add > Custom domain.

## Observações

- O nome em `wrangler.jsonc` (`olonan-barber`) precisa ser igual ao nome do Worker no painel.
- Se o servidor ou o banco falhar, o cliente vê um aviso e o agendamento não é aceito.
- Depois do agendamento, o site abre o WhatsApp da barbearia com a mensagem pronta.
  O cliente ainda precisa tocar em Enviar.

## Próximos passos possíveis

- Bloquear horários pelo painel (folgas, almoço, cliente que chegou sem marcar).
- Lembrete automático por WhatsApp (API oficial, paga).
- Mais de um barbeiro, cada um com sua agenda.
- Bloquear dias específicos (feriados, folgas).
