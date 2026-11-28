# Explorador Musical (Spotify Tracks + Neo4j)

Aplicação web e pipeline em Node.js que importa o catálogo de músicas do [`Spotify Tracks Dataset`](https://www.kaggle.com/datasets/maharshipandya/-spotify-tracks-dataset) para o **Neo4j** e permite explorar conexões musicais de forma visual e interativa.

## O que a aplicação faz

- **Maiores Parcerias**: lista os artistas com mais músicas gravadas em parceria (`feats`).
- **Vários Estilos**: encontra artistas que transitam por 3 ou mais estilos musicais diferentes.
- **Descobrir Artistas**: sugere novos artistas que já gravaram com parceiros do seu artista favorito, mas ainda não trabalharam diretamente com ele (com mapa visual de conexões).
- **Playlist Animada**: filtra músicas populares e cheias de energia por estilo, ordenadas pelas mais dançantes.

## Como executar com Docker

**Pré-requisito**: ter o **Docker** (Docker Desktop ou Docker Engine com Compose) em execução.

1. Na raiz do projeto, execute:
   ```bash
   docker compose up -d --build
   ```
   Esse comando sobe o banco **Neo4j**, baixa e importa os dados automaticamente na primeira execução e inicia a interface web.

2. Acesse no navegador:
   - **Aplicação Web**: `http://localhost:3000`
   - **Neo4j Browser** (opcional): `http://localhost:7474` (usuário `neo4j`, senha `spotify123`)

## Comandos úteis

- Acompanhar logs da importação e do servidor:
  ```bash
  docker compose logs -f importer web
  ```
- Executar as consultas Cypher direto no terminal:
  ```bash
  docker compose exec web npm run queries
  ```
- Parar os containers:
  ```bash
  docker compose down
  ```

As consultas Cypher utilizadas no projeto também podem ser visualizadas em [`cypher/queries.cypher`](cypher/queries.cypher).
