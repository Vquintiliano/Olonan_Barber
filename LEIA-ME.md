# Site da Olonan Barbearia (com agendamento)

## O que tem aqui

- `index.html`, `style.css`, `app.js`: o site (serviços, horários, agendamento).
- `logo.png`: a logo da Olonan.
- `functions/api/agendamentos.js`: a parte do servidor que guarda os agendamentos.
- `schema.sql`: cria a tabela do banco.

## 1. Ajustar dados

Tudo fica no bloco `CONFIG` no topo do `app.js`: WhatsApp, horário de cada dia da semana (`expediente`),
serviços, preços e duração. A duração (`min`) é o tempo que o serviço bloqueia na agenda.
Os valores atuais de duração são estimativas: confira com a barbearia.

Se mudar serviços, duração ou horário, mude também as constantes no começo de
`functions/api/agendamentos.js`.

## 2. Testar sem servidor (modo demonstração)

Abra o `index.html` no navegador, ou arraste a pasta no Netlify Drop. Sem servidor,
os agendamentos ficam salvos só no navegador de quem testou. Serve para mostrar o
funcionamento, mas **não** impede que dois clientes reservem o mesmo horário.

## 3. Publicar de verdade no Cloudflare Pages (grátis)

1. Crie uma conta grátis em cloudflare.com e suba esta pasta para um repositório
   no GitHub (privado serve).
2. No painel: Workers & Pages > Create > Pages > Connect to Git. Escolha o repositório.
   Deixe o comando de build vazio e a pasta de saída como `/`.
3. Crie o banco: Storage & Databases > D1 > Create database (nome sugerido: `olonan`).
   Na aba Console do banco, cole o conteúdo de `schema.sql` e execute.
4. No projeto Pages: Settings > Bindings > Add > D1 database.
   Nome da variável: `DB`. Escolha o banco criado. Salve e faça um novo deploy.
5. Em Custom domains, ligue o domínio da barbearia (ex.: .com.br do Registro.br).

## 4. Ver os agendamentos

No painel da Cloudflare, abra o banco D1 > Console e rode:

    SELECT data, hora, nome, telefone, servico FROM agendamentos
    WHERE data >= date('now') ORDER BY data, hora;

O cliente também manda uma mensagem no WhatsApp da barbearia ao final do agendamento.

## Próximos passos possíveis

- Página de administração protegida por senha para ver e cancelar horários.
- Lembrete automático por WhatsApp.
- Mais de um barbeiro, cada um com sua agenda.
- Bloquear dias específicos (feriados, folgas).
