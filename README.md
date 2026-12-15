# Visitas Domiciliares · CadÚnico

Aplicação web (React + TypeScript + Vite) para gerenciar a fila de visitas domiciliares do Cadastro Único e
montar roteiros de campo por região. Feita para rodar na **intranet** do CRAS, sem depender de internet.

## Funcionalidades

- Cadastro de solicitações começando pelo CPF, com máscara/validação (dígitos verificadores). Se o CPF já existir, o
  formulário sugere **Editar solicitação** (pendente ou em rota, que não podem ser duplicadas) ou **Voltar para a fila**
  (visita já realizada).
- Pontuação automática e classificação **ALTA (≥ 80) / MÉDIA (45–79) / BAIXA (< 45)**, com a lista ordenada por prioridade.
  Cada situação tem a sua aba no menu lateral (com contador): **Fila de Visitas** (Pendentes), **Em Rota** e **Visitados**.
  Passe o mouse sobre o selo de prioridade para ver o detalhamento dos pontos.
- Configuração de regiões (agrupamento de bairros) com atalho para vincular bairros ainda sem região.
- **Sugerir na Região**: lista as pendências da mesma região (mesmo bairro primeiro) para montar o roteiro.
- Exportação `.xlsx` pronta para impressão (A4 paisagem, cabeçalho repetido, numeração de páginas):
  - **Lista Geral**, respeitando os filtros da tela;
  - **Roteiro Selecionado**, ordenado por bairro/rua/número.
- **PDF do roteiro para impressão** (na janela *Sugerir na Região*): A4 paisagem, agrupado por bairro, com campos
  para entrevistador/data/veículo e coluna em branco para anotações. O PDF abre em nova aba (ou é baixado, se o
  navegador bloquear).
- Ao gerar o roteiro (planilha ou PDF), o sistema pergunta se as visitas selecionadas devem ir para *Em Rota*.
- Aba **Em Rota**: visitas que estão em campo, com **Regularizar**, **Sem sucesso** e **Tirar da rota**, e com
  planilha e PDF da lista (respeitando os filtros) para reimprimir o roteiro.
- **Regularizar**: registra a visita com os campos do Formulário de Campo (Anexo II) — data da entrevista,
  item 4 (informações coletadas) e item 5 (conclusões), obrigatórios e com limite de 350 caracteres — e move a
  solicitação para **Visitados**. Visitas *Em Rota* podem voltar para *Pendente* com **Tirar da rota**.
- **Sem sucesso**: registra a tentativa com os motivos do item 3.2 do Formulário de Campo (endereço inexistente,
  domicílio não localizado, RUF não localizado, recusa do RUF, ameaça/risco ou outro motivo, com "qual"), data e
  observações, e mostra a orientação do Anexo I para cada motivo. A solicitação continua (ou volta) como *Pendente*
  e a fila mostra o número de tentativas; a partir da 3ª, o aviso **Comunicar o RUF** fica em destaque. O
  histórico (tentativas e visitas anteriores) abre clicando no aviso.
- Aba **Visitados** com **Ver registro** e exportação `.xlsx` incluindo data da visita e itens 4 e 5.
  **Voltar para a fila** abre o formulário para revisar os dados; ao confirmar, a solicitação volta como
  *Pendente* e o registro anterior fica guardado no histórico (o bloqueio de CPF duplicado continua valendo).
- Filtros por texto (nome, CPF, bairro, rua), prioridade e região.
- Botão **Restaurar dados de exemplo** (menu lateral) para testes.

## Desenvolvimento

```bash
npm install
npm run dev        # http://localhost:5173 (também acessível pela rede local)
npm test           # testes das regras (CPF, datas, pontuação, roteiro, planilha)
npm run typecheck
```

## Publicação na intranet

```bash
npm run build      # gera a pasta dist/
```

Copie o conteúdo de `dist/` para qualquer servidor web da rede (IIS, Apache, Nginx etc.). Os caminhos são
relativos, então funciona também em subpastas (ex.: `http://servidor/visitas/`).
Para um teste rápido: `npm run preview` (porta 8080, aberto para a rede).

> A página precisa ser aberta por um endereço `http://`. Abrir o `index.html` direto do disco (`file://`) não funciona.

## Importante sobre os dados

Nesta versão os dados ficam no **`localStorage` do navegador**: cada computador/navegador tem a sua própria fila,
e limpar os dados de navegação apaga as solicitações. Para uso compartilhado entre técnicos, o próximo passo é
um back-end com banco de dados (o acesso a dados está concentrado em `src/hooks/useDados.ts`).

## Estrutura

```
src/
  types.ts, constants.ts      tipos e tabelas de pontuação/rótulos
  utils/                      CPF, datas, pontuação, regiões, roteiro, exportação Excel, armazenamento
  data/mocks.ts               dados de exemplo (datas relativas ao dia atual)
  hooks/useDados.ts           estado persistido no localStorage
  components/                 telas (fila, formulário, sugestão por região, regiões)
```
