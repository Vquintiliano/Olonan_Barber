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
Já está preenchido com Rua Goiás 1395, Vila Santa Maria - Galeria Dom Center - Sala 03. Com isso aparece a seção "Onde estamos" com botão para abrir no mapa.

## Cursos

Página `cursos.html` (link "Cursos" no topo, no início e no rodapé do site). O cliente preenche nome e WhatsApp
(cidade e experiência são opcionais) e o WhatsApp da barbearia abre com a mensagem pronta falando do curso.
O texto da mensagem fica no final do próprio `cursos.html`.

## Perguntas frequentes

Os textos estão na função `montarExtras()` em `app.js`. Revise com a barbearia
(principalmente remarcação e cancelamento) e ajuste ao que ela realmente pratica.

## Área do barbeiro (login)

Endereço: `seusite/admin.html` (não aparece no site nem no Google). Login com um único usuário.

- **Vários serviços:** no formulário (site e painel) dá para somar até 3 serviços; o tempo e o preço são somados e o horário bloqueia o total.
- **Cursos na agenda:** em "Fechar agenda / marcar curso", escolha o dia (ou vários dias), o horário e toque em "🎓 Curso" (pode completar o nome, ex.: "Curso de barbeiro"). O horário fica reservado e aparece como 🎓 na agenda.
- **Fechar agenda:** botão no topo do painel. Fecha um dia, vários dias (férias) ou só um intervalo (almoço, folga). O site para de mostrar esses horários. Se já houver cliente no período, o painel avisa e não fecha. Para reabrir, toque no bloco 🔒 na agenda do dia. (Não precisa mexer no banco.)
- **Marcar (aba):** atalho para abrir o formulário de marcar para um cliente.
- **Calendário:** visão do mês inteiro; cada dia mostra quantos agendamentos tem. Toque em um dia para abrir a agenda dele.
- **Por dia:** agenda visual (blocos por horário, com nome, serviço e telefone).
- **Lista:** todos os agendamentos de hoje em diante, com nome, telefone e serviço.
- **Marcar para um cliente:** o barbeiro escolhe nome, WhatsApp, serviço, dia e horário (só aparecem
  horários livres). Ao marcar, o WhatsApp abre com a mensagem de confirmação pronta para o cliente;
  basta tocar em enviar. (Enviar sem nenhum toque exigiria a API oficial do WhatsApp Business, paga.)
- **Cancelar:** libera o horário no site e oferece avisar o cliente pelo WhatsApp.

Acesso (guardado na Cloudflare, nunca no código ou no GitHub):
1. Workers & Pages > olonan-barber > Settings > Variables and Secrets > Add.
2. Tipo **Secret**, nome `ADMIN_SENHA`, valor = a senha. (Obrigatório.)
3. Opcional: outro Secret `ADMIN_USUARIO` com o nome de usuário. Sem ele, o usuário é `olonan`
   (maiúsculas e minúsculas não importam).

O horário de funcionamento e a lista de serviços do painel vêm do servidor (`worker.js`),
então ficam sempre iguais aos do site.

## Duração dos serviços

Cabelo 30 min · Barba 30 min · Cabelo + barba 50 min · Cabelo + barba + sobrancelha 60 min ·
Selagem 60 min · Sobrancelha 10 min · Depilação (nasal e auricular) 20 min ·
Acabamento 30 min · Cabelo + selagem 90 min · Cabelo + barba + selagem 110 min ·
Pigmentação (cabelo e barba) 30 min.
Os horários continuam de 30 em 30 min; o serviço bloqueia o tempo que dura (um de 50 min às 08:00
ocupa 08:00 e 08:30). Mude em `app.js` e `worker.js` (os dois devem ficar iguais).

## Ver no computador (modo demonstração)

Abra `index.html` no navegador. Os agendamentos ficam salvos só nesse navegador.

## Publicar (Cloudflare Worker + GitHub)

1. **Banco:** na Cloudflare, D1 > olonan_db > Console. Execute o conteúdo de `schema.sql`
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
