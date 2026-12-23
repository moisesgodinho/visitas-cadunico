# Visitas Domiciliares · CadÚnico

Aplicação web (React + TypeScript + Vite) para gerenciar a fila de visitas domiciliares do Cadastro Único e
montar roteiros de campo por região. Roda num computador servidor do Cadastro Único e a equipe usa pelo navegador, na rede
local, sem depender de internet. Cada pessoa entra com o próprio usuário e senha; o administrador dá e tira acessos.

## Funcionalidades

- Cadastro de solicitações começando pelo CPF, com máscara/validação (dígitos verificadores). Se o CPF já existir, o
  formulário sugere **Editar solicitação** (pendente ou em rota, que não podem ser duplicadas) ou **Voltar para a fila**
  (visita já realizada). Para quem **não tem CPF**, marque "Não tem CPF": a solicitação é gravada sem ele e aparece
  como "Sem CPF"; nesse caso a base do CECAD não é consultada e não há conferência de solicitação repetida.
- Os campos de texto aceitam só **maiúsculas sem acentos**, no padrão do Cadastro Único: o que é digitado (ou vem
  da base do CECAD) é convertido na hora ("Conceição" → "CONCEICAO"); uma solicitação antiga fica convertida quando é
  aberta e salva. Ficam de fora usuário, senha, e-mail e as buscas.
- Todos os campos de data têm **calendário** (clique no campo ou no ícone; também dá para digitar). A data da
  solicitação, a da entrevista (Regularizar) e a da tentativa (visita sem sucesso) vêm em branco e não podem ser
  futuras; as duas últimas também não podem ser anteriores à solicitação.
- O nome da rua tem **sugestões** com as ruas já usadas nas solicitações e as da base do CECAD; escolher uma preenche
  tipo, bairro e **CEP**. Digitando a rua por inteiro, o CEP entra sozinho quando não há dúvida (ruas de mesmo nome são
  distinguidas pelo tipo e pelo bairro; com CEPs diferentes na mesma rua e bairro, vale o mais usado). O CEP digitado à
  mão não é trocado. Do CECAD, o navegador recebe só rua, bairro e CEP, sem número nem dados das famílias.
- O endereço tem o **tipo de logradouro** (RUA, AVENIDA, TRAVESSA... com sugestões, ou digitado) separado do nome.
  Nas solicitações antigas o tipo estava junto com o nome; ao abrir para editar, ele vai para o campo próprio.
- Campos opcionais de **tipo de cadastro** (cadastro novo, atualização ou transferência; aparece na fila, nas
  planilhas e no PDF do roteiro), **código familiar**, **CEP**, até **2 telefones** (com marcação "de
  recado", só para contato durante a visita), **última atualização cadastral** e **situação de dispensa da entrevista
  em domicílio** (IN SAGICAD nº 20/2026). O formulário avisa quando a situação dispensa a visita, quando o motivo é
  BPC (Portaria MDS nº 1.199/2026: entrevista em domicílio não exigida até 01/07/2027) e quando a condição Zona Rural /
  Difícil Acesso pode ser hipótese de dispensa. No fim do formulário, **Observações** opcionais (ex.: "Vai solicitar
  BPC"), que aparecem na fila, nas planilhas e no PDF do roteiro.
- Pontuação automática e classificação **ALTA (≥ 80) / MÉDIA (45–79) / BAIXA (< 45)**, com a lista ordenada por prioridade.
  A pontuação soma benefício, motivo, condições, **1 ponto por dia de espera** e **1 ponto por mês sem atualização
  cadastral** (até 48), seguindo a priorização de cadastros desatualizados do Anexo I. Cada **tentativa sem sucesso
  tira 15 pontos** (contam até 3; o valor é ajustável em Configurações e 0 desliga): a família desce um pouco na fila e
  volta a subir com os dias de espera.
  Cada situação tem a sua aba no menu lateral (com contador): **Fila de Visitas** (Pendentes), **Em Rota** e **Visitados**.
  Passe o mouse sobre o selo de prioridade para ver o detalhamento dos pontos.
- **Base do CECAD** (aba Administração): o administrador carrega as planilhas extraídas do CECAD (`TUDO.xlsx`, ou
  `PESSOA.xlsx` com `FAMILIA.xlsx`, escolhidas juntas). Numa solicitação nova, ao digitar um CPF que está na base, o
  formulário preenche os campos ainda vazios: nome da pessoa (do RF ou de outro membro), código familiar, telefones
  (o tipo "recado" vem marcado), endereço com tipo de logradouro (RUA, AVENIDA...), CEP e ponto de referência, última
  atualização cadastral, Bolsa Família e
  as condições Pessoa Idosa (alguém da família com 60 anos ou mais), PcD (alguém da família com deficiência) e Zona
  Rural. Se o CPF for trocado, o que veio da base e não foi alterado é desfeito. Ao editar uma solicitação, o botão
  **Completar com a base do CECAD** faz o mesmo nos campos vazios e troca a data da última atualização cadastral
  quando a do CECAD é mais recente. Ao carregar a base, as solicitações pendentes e em rota recebem a data da última
  atualização cadastral do CECAD (quando mais recente) e o código familiar e o CEP que estiverem em branco; a fila
  passa a marcar **Cadastro atualizado em...** (atualização posterior ao pedido: confira se a visita ainda é
  necessária) e **Fora da base do CECAD** (CPF que não está na base, fora os pedidos de inclusão e as pessoas sem CPF), com filtro próprio
  (**CECAD**). As planilhas são lidas no navegador:
  para o servidor vão só nome, CPF e código familiar das pessoas com CPF e, das famílias delas, os dados usados no
  preenchimento. Carregar de novo substitui a base inteira (faça a cada nova extração). A base não entra no backup
  `.json`, mas fica nas cópias diárias do banco. Na aba **Regiões** aparecem os bairros das famílias da base, com o
  número de famílias de cada um (grafias que só diferem em acento ou maiúsculas contam como um bairro), para vincular
  cada bairro, ou vários marcados de uma vez, a uma região.
- Configuração de regiões (agrupamento de bairros) com atalho para vincular bairros ainda sem região (os das
  solicitações e os da base do CECAD).
- **Sugerir na Região**: lista as pendências da mesma região (mesmo bairro primeiro) para montar o roteiro.
- Exportação `.xlsx` pronta para impressão (A4 paisagem, cabeçalho repetido, numeração de páginas):
  - **Lista Geral**, respeitando os filtros da tela;
  - **Roteiro Selecionado**, ordenado por bairro/rua/número.
- **PDF do roteiro para impressão** (na janela *Sugerir na Região*): A4 paisagem, agrupado por bairro, com campos
  para entrevistador, acompanhante (a dupla prevista no art. 4º, IV, da IN SAGICAD nº 21/2026), data e veículo, e
  coluna em branco para anotações. O PDF abre em nova aba (ou é baixado, se o
  navegador bloquear).
- **Formulário de Campo impresso**: o próprio modelo oficial do Anexo II (páginas 15 e 16 do PDF de anexos da
  IN SAGICAD/MDS nº 23/2026, guardadas em `src/assets/anexo-ii-formulario-campo.pdf`), uma folha frente e verso por
  família, com o item 1 (família, código familiar, endereço, CEP e telefones), o item 2 marcado pelo motivo da
  solicitação, o item 1.7 com o município/UF das Configurações e o item 7 com o entrevistador padrão escritos por cima;
  os itens 3 a 6 ficam para preencher à mão. Os espaçamentos irregulares do modelo foram igualados (todas as linhas do item 1 com a mesma altura e a mesma
  distância entre os itens do 3); o resto do desenho é o do MDS. Se o MDS publicar outra versão, troque o arquivo e
  confira as medidas em `src/utils/formularioCampoPdf.ts`. Pode ser impresso pelo ícone de impressora de cada
  família, pelo botão **Formulários de Campo (PDF)** da aba *Em Rota* ou junto com o PDF do roteiro
  (opção "Incluir no PDF o Formulário de Campo de cada família" em *Sugerir na Região*).
- Ao gerar o roteiro (planilha ou PDF), o sistema pergunta se as visitas selecionadas devem ir para *Em Rota*.
- Aba **Em Rota**: visitas que estão em campo, com **Regularizar**, **Sem sucesso** e **Tirar da rota**, e com
  planilha e PDF da lista (respeitando os filtros) para reimprimir o roteiro.
- **Regularizar**: registra a visita com os campos do Formulário de Campo (Anexo II): data da entrevista,
  item 2 (motivo do cadastro em domicílio, sugerido pelo motivo da solicitação), itens 4 e 5 (informações coletadas e
  conclusões, até 350 caracteres), **indício de irregularidade** (base para o Relatório Circunstanciado da IN SAGICAD/MDS
  nº 18/2026), item 6 (encaminhamentos; "Nenhum" é exclusivo) e item 7 (entrevistador: nome, CPF, unidade, telefone e
  e-mail institucionais, que podem ficar lembrados neste computador). Depois, a solicitação vai para **Visitados**. Visitas *Em Rota* podem voltar para *Pendente* com **Tirar da rota**.
- **Sem sucesso**: registra a tentativa com os motivos do item 3.2 do Formulário de Campo (endereço inexistente,
  domicílio não localizado, RUF não localizado, recusa do RUF, ameaça/risco ou outro motivo, com "qual"), data e
  observações, e mostra a orientação do Anexo I (IN SAGICAD/MDS nº 23/2026) para cada motivo. Também registra os
  itens 2, 6 e 7. Quando o RUF não é localizado, é possível marcar e **imprimir a Comunicação Oficial (Anexo III)**
  em PDF, com o órgão e o endereço do posto definidos em Configurações. A solicitação continua (ou volta) como
  *Pendente* e a fila mostra o número de tentativas; a partir do número definido em Configurações (padrão 3), o aviso
  **Comunicar o RUF** fica em destaque. O histórico (tentativas e visitas anteriores, com todos os itens) abre
  clicando no aviso; nele, cada tentativa tem **Editar** e **Excluir** (com confirmação), para corrigir um registro
  errado. A situação da solicitação não muda, a prioridade é recalculada e a alteração fica no registro de atividades.
- Aba **Visitados** com o **Resultado do mês** (entrevistas realizadas, não realizadas por motivo, Comunicações Oficiais
  e indícios), **Ver registro** e exportação `.xlsx` com data da visita, itens 2, 4, 5, 6 e 7, indício e tentativas.
  **Voltar para a fila** abre o formulário para revisar os dados; ao confirmar, a solicitação volta como
  *Pendente* e o registro anterior fica guardado no histórico (o bloqueio de CPF duplicado continua valendo).
- Filtros por texto (nome, CPF, bairro, rua, telefone, prontuário), prioridade e região.
- Aba **Normas e Anexos**: para que serve cada norma usada (IN SAGICAD nº 21/2026 e Anexos I, II e III na versão da
  IN nº 23/2026, IN nº 20/2026 com a IN nº 22/2026, IN nº 18/2026, Portaria MDS nº 1.199/2026, Portaria MC nº 810/2022,
  Informe nº 93) e onde aparece no sistema, com links para os documentos oficiais no site do MDS. As citações das
  normas nas telas também são links. *Os links precisam de acesso à internet.*
- Aba **Configurações**: número de tentativas para "Comunicar o RUF", pontos descontados por tentativa, município/UF (item 1.7 do Formulário de Campo)
  e dados da Comunicação Oficial (órgão e endereço do posto) valem para toda a equipe e só o administrador altera; o entrevistador padrão (item 7) é pessoal.

### Uso por mais de uma pessoa

- **Entrada com usuário e senha.** Contas novas recebem uma senha provisória, trocada no primeiro acesso (mínimo de 8
  caracteres, com letras e números). Após 5 senhas erradas seguidas, a entrada fica bloqueada por 5 minutos. A sessão
  termina após 12 horas sem uso.
- **Perfis.** *Técnico(a)*: cadastra, edita, roteiriza e registra visitas, inclui bairros em regiões e ajusta o
  próprio entrevistador padrão. *Administrador(a)*: tudo isso e também contas, regiões, configurações gerais e backups.
- **Aba Administração** (só administrador): criar contas, gerar nova senha provisória, mudar o perfil,
  desativar/reativar (quem é desativado sai na hora); endereço do sistema na rede e atalho `.url` para a área de
  trabalho; base do CECAD; backups; registro de atividades (quem entrou, cadastrou, regularizou, excluiu etc.).
- **Trabalho simultâneo.** Cada tela busca as alterações dos colegas a cada 15 segundos e sempre que a janela volta ao
  foco. Se duas pessoas alteram a mesma solicitação, a segunda recebe o aviso "foi alterada por Fulano", a tela é
  atualizada e nada é sobrescrito sem ela ver.
- **Backup.** O servidor faz uma cópia do banco por dia em `dados/backups` (guarda 30). Na Administração há **Baixar
  backup agora** (`.json`) e **Importar backup** (substitui tudo, depois de baixar um backup de segurança).
- **Dados da versão antiga.** Se o navegador ainda guarda a fila da versão 1 (que ficava no `localStorage`), aparece
  um aviso com **Baixar backup deles** (o administrador pode importar no servidor) e **Apagar deste navegador**.

## Instalação no computador servidor (Windows)

```bash
npm install
npm run pacote     # testa os tipos, compila o site e o servidor e monta pacote/visitas-cadunico/
```

Copie a pasta `pacote/visitas-cadunico` para o computador servidor (ex.: `C:\VisitasCadUnico`) e siga o
`LEIA-ME.txt` que vai junto. Resumo:

1. Instale o **Node.js LTS** (22.13 ou mais novo) no servidor. O sistema não tem outras dependências: o banco de
   dados é o SQLite que já vem no Node.
2. `criar-admin.bat`: cria o primeiro administrador e mostra a senha provisória.
3. `instalar-inicio-automatico.bat` (executar como administrador): libera a porta 8080 no Firewall só para a rede
   local e cria a tarefa que liga o servidor junto com o computador. Alternativa: `iniciar-servidor.bat`, com a janela
   aberta.
4. Abra `http://NOME-DO-PC:8080`, entre, crie a sua senha e cadastre a equipe na aba **Administração**. Lá também
   está o atalho para distribuir aos computadores da equipe.

Outros arquivos: `redefinir-senha.bat` (administrador esqueceu a senha), `parar-servidor.bat` (para atualizar) e
`remover-inicio-automatico.bat`. Os dados ficam em `dados/` (`visitas.db`, `backups/` e `servidor.log`, que vai até
5 MB e guarda os 3 anteriores como `.1`, `.2` e `.3`): ao atualizar, troque `dist/`, `dist-server/` e os `.bat`, nunca
`dados/`. Copie `dados/` para fora do servidor regularmente.

Comandos do servidor (`node dist-server/servidor.mjs ajuda`): `criar-admin LOGIN "NOME"`, `redefinir-senha LOGIN`,
`carregar-exemplos` (dados de teste) e a opção `--porta N` (ou as variáveis `PORTA` e `PASTA_DADOS`).

### Por que não publicar na internet (Vercel etc.)

O sistema guarda CPF, endereço e telefone de famílias. Deixá-lo acessível só dentro da rede do Cadastro Único reduz muito o
risco de vazamento (LGPD). Uma página hospedada na internet também não consegue falar com um servidor da rede local:
o navegador bloqueia (página `https` chamando endereço `http` da rede privada). O "link fácil" é o próprio endereço
da rede, `http://NOME-DO-PC:8080`, com o atalho da área de trabalho. Se a TI da prefeitura puder, peça um nome
interno (ex.: `http://visitas`) e IP fixo para o servidor.

## Desenvolvimento

```bash
npm install
npm run servidor:dev   # compila e sobe a API na porta 3001 (dados em ./dados)
npm run dev            # site em http://localhost:5173; o Vite repassa /api para a porta 3001
npm test               # testes das regras, do servidor (API real com banco em memória) e das telas (jsdom)
npm run typecheck
npm run lint           # oxlint: regras do ESLint, React e Vitest (o typescript-eslint ainda não roda no TypeScript 7)
```

Na primeira vez, crie um usuário: `node dist-server/servidor.mjs criar-admin admin "Administrador"` e, se quiser,
`node dist-server/servidor.mjs carregar-exemplos`.

## Estrutura

```
src/
  types.ts, constants.ts      tipos e tabelas de pontuação/rótulos
  utils/                      CPF, datas, pontuação, regiões, roteiro, Formulário de Campo, resumo mensal,
                              exportação Excel/PDF, Comunicação Oficial, armazenamento
  data/mocks.ts               dados de exemplo (datas relativas ao dia atual)
  data/normas.ts              normas, anexos e links oficiais
  hooks/useDados.ts           dados vindos do servidor, sincronização e conflitos
  api/                        cliente HTTP, tipos e regras de senha comuns ao site e ao servidor
  components/                 telas (entrada, fila, formulário, sugestão por região, regiões, administração)
server/
  index.ts                    início do servidor e comandos (criar-admin, redefinir-senha, carregar-exemplos)
  app.ts                      rotas da API, sessão, permissões e proteção contra CSRF
  banco.ts                    SQLite (node:sqlite) e migrações
  dados.ts, usuarios.ts       solicitações, regiões, configurações, contas e registro de atividades
  seguranca.ts, http.ts       senhas (scrypt), limite de tentativas, cabeçalhos de segurança, arquivos do site
  backupAutomatico.ts         cópia diária do banco
scripts/
  pacote.mjs, windows/        montagem do pacote e arquivos .bat para o Windows
```
