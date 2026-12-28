# RNM Valve Manager

Gestão de Masters ASi, válvulas e histórico de localização, com duas linhas por Master e 62 endereços por linha (1A–31A e 1B–31B).

## Aplicação

https://ezequielplay13.github.io/RNM-Valve-Manager/

- Consulta pública, sem conta nem token.
- Edição com uma conta GitHub autorizada e o seu token pessoal. A área Administrador exige a permissão GitHub de administrador.
- Dados sincronizados com `data/state.json` no mesmo repositório, em vez de localStorage. Não há migração automática de dados de demonstração de navegadores.
- Bloqueio cooperativo por Master durante a edição, com renovação e expiração automática. Transferir uma válvula valida a origem e o destino numa única transação.
- Histórico de válvulas e Masters, incluindo observações anteriores, guardado com a alteração dos dados.

## Acesso e produção

O proprietário gere os colaboradores em Settings → Collaborators. Em repositórios pessoais GitHub o proprietário tem administração; os colaboradores têm escrita. Para o proprietário, criar um token fine-grained limitado a este repositório, com Contents: Read and write. Confirmar a disponibilidade de tokens com colaboradores antes de produção; o GitHub tem limitações para fine-grained PATs de colaboradores externos. Não usar um token partilhado nem inserir tokens no código, dados, chat ou commits. O token da sessão fica apenas em memória.

Todos os dados, incluindo IPs, localizações, observações, histórico, nomes de utilizador e metadados dos bloqueios, são públicos e permanecem no histórico Git. Publicar apenas informação aprovada para divulgação.

A aplicação usa GitHub Pages, GitHub Actions e a API GitHub, sem base de dados externa. O diretório backend é scaffolding antigo e não é utilizado.

**Limites:** as permissões de escrita são verificadas pelo GitHub; os papéis da interface, os bloqueios e o histórico append-only são aplicados por clientes cooperativos, não por um backend. Um colaborador com acesso direto de escrita pode contornar essas regras. A leitura é por polling, não em tempo real. O JSON tem limites de tamanho e a API de frequência. Não fazer force-push nem editar o JSON diretamente em utilização concorrente.

## Desenvolvimento

```bash
cd frontend
npm install
npm test
npm run build
npm run dev
```

Os testes automatizados simulam a API e as concorrências sem tocar nos dados públicos. Antes de carregar dados reais, validar com dois utilizadores reais: tokens, edição de Masters distintos, exclusão mútua no mesmo Master, expiração, transferência, revogação de acesso e atualização da consulta pública. Ver [arquitetura](docs/architecture.md), [modelo](docs/data-model.md) e [concorrência](docs/concurrency-and-presence.md).
