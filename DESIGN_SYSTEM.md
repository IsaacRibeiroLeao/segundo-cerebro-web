# Second Brain · Sistema visual 1.0

A interface prioriza a leitura. A paisagem animada identifica a entrada e a retomada da Bíblia. Newsreader dá destaque ao texto estudado. Inter organiza tarefas, navegação e dados.

## Como manter

- Em `app/tokens.css`, ajuste os valores dos temas e a escala comum. A escolha manual prevalece sobre o tema do sistema.
- Em `app/components.css`, defina os estados compartilhados. Em `app/globals.css`, mantenha a composição das telas, os ajustes de leitura e as animações.
- Em `components/Controls.tsx`, reutilize ChoiceGroup para trocar uma visão e Progress para indicar avanço. Em links de navegação use aria-current, como em ModoNotas.
- Ao adicionar um texto, inclua o equivalente português em `lib/pt-BR.json` e use `tr`. Preserve o texto escrito pela pessoa.

## Fundamentos

| Papel | Regra |
| --- | --- |
| Superfícies | paper para o fundo, card para painéis e line para divisórias |
| Conteúdo | ink para texto, muted para apoio e danger para erros e ações destrutivas |
| Ação | accent na ação predominante e accent-soft na seleção e em ações de apoio |
| Hierarquia | Newsreader 36–46 px em títulos de página no desktop e 28–36 px no celular. Seções de 26 ou 23 px. Leitura de 19–21 px. Inter para controles de 14 px e metadados de 13 px |
| Espaço | Base de 4 px. Intervalos de 8 e 12 px para controles, 16 a 24 px para grupos e 32 px para separar blocos |
| Forma | Raios de 8 px nas opções, 12 px nos campos e botões, 18 px nos painéis. Cápsulas para filtros |
| Movimento | Transições de 160 ms nos controles. Respeitar movimento reduzido e a pausa manual da paisagem |

## Componentes e estados

| Elemento | Aplicação e comportamento |
| --- | --- |
| Botão | Combine action com action-primary, action-outline ou action-soft. Use disabled durante o envio e um rótulo que informe o estado. Altura mínima de 44 px nas ações principais |
| Campo | Use field no input, select ou no invólucro com ícone. Identifique o campo com label. Associe erros com aria-describedby e marque aria-invalid |
| Alternância | ChoiceGroup recebe label, options, value e onChange. Cada botão expõe aria-pressed. Tab navega, Enter e Espaço selecionam |
| Filtro | filter-chip usa aria-pressed para seleção. A lista pode quebrar linha e acomodar tags longas |
| Painel | panel fornece fundo, borda e preenchimento. Evite painéis aninhados apenas para separar texto |
| Progresso | Progress recebe label, value e max. A cota zero fica sem preenchimento. Apresente os valores também como texto |
| Feedback | notice com role=alert para erro. Use role=status para confirmação e Pensando para processamento |
| Ícone | Icon usa grade de 24 unidades e traço de 1,6. O botão ou link precisa de nome acessível quando não há texto |
| Navegação | Shell compartilha rotas e seleção entre barra lateral e navegação inferior. Abaixo de 768 px, o atalho para a tela de início usa a versão compacta. Login e perfil mantêm o rótulo completo |

## Revisão por fluxo

| Área | Ajustes e verificações |
| --- | --- |
| Login, cadastro e recuperação | Campos de senha, requisitos, feedback, foco e ação principal compartilham estilos. Conferir a recuperação com link de teste antes de alterar autenticação |
| Hoje | Grade, editor, leitura, atividade e revisão semanal usam espaçamento comum. Preservar a pausa da paisagem e o rascunho |
| Notas e linha do tempo | Alternância de visão, busca, tags, exportação, edição, exclusão e erros usam padrões identificáveis |
| Bíblia | Testamentos, seletores, navegação, grifos, ações de versículo e progresso usam os mesmos controles do restante do site |
| Conversa | Escolha de modo, sugestões, composição, ditado e envio. A coluna de leitura tem largura limitada e o título acompanha o alinhamento das páginas |
| Mapa | Filtros, zoom, legenda e painel de seleção. Preservar os tipos de linha para distinguir conexões além da cor |
| Perfil e assinatura | Identidade e dados alinhados. Preço explicitamente associado ao Pro, consumo por recurso e ações de gestão separadas |
| Página ausente | Marca, paisagem, hierarquia e botão de retorno |

## Verificação

Execute npm run lint, npm run typecheck, npm test e npm run build. O teste de contraste verifica as combinações principais de texto e fundo e a equivalência dos dois modos escuros. Não cobre texto sobre imagens ou todos os estados de interação.

Antes de publicar, confira larguras de 320, 390, 768, 1024, 1280 e 1440 px. Verifique temas claro e escuro, textos em português e inglês, foco de teclado, conteúdo longo, estado vazio, carregamento e erro. Para testar a assinatura, use um ambiente de testes separado.
