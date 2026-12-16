# Equipa em obra (site no Vercel)

Projeto Vercel: `equipa-obra` · endereço: https://equipa-obra.vercel.app

| Página | Ficheiro | Para quem |
|---|---|---|
| `/` | `index.html` | Responsável: tudo, com base de dados |
| `/almir`, `/enus`, `/ibrahima` | `almir.html` … | Cada trabalhador: só calendário e registo |
| `/registo?w=<id>` | `registo.html` | Trabalhadores juntados mais tarde |

- Os registos e as fotos ficam no armazenamento Blob privado `equipa-obra-dados`.
- Cada link leva uma chave no fim (`#k=…`). As chaves dos trabalhadores são calculadas
  a partir da variável `SEGREDO`; a do responsável é a variável `CHAVE_ADMIN`.
  Mudar `SEGREDO` invalida todos os links dos trabalhadores.
- `api/` corre no servidor; o resto são ficheiros estáticos.
- O código das páginas usado em produção foi buscado ao commit indicado no `build.sh`
  da implementação; ao alterar páginas, é preciso publicar de novo apontando para o commit novo.
